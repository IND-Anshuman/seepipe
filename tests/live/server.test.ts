import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { LiveCommand, Message } from "../../src/live/messages.ts";
import { cleanUp, Live } from "../../src/live/server.ts";
import { folderFor } from "../../src/live/follow.ts";
import { loadExamples } from "../../scripts/examples.ts";
import { parser } from "../helpers.ts";
import { bash, run, startLine, unix } from "./bash.ts";

const wrapper = readFileSync(new URL("../../src/live/wrapper.sh", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const page = new Map([["/index.html", { type: "text/html", body: Buffer.from("<p>page</p>") }]]);
let home: string, project: string, log: string, live: Live, address: string, key: string, base: string;
const options = () => ({ home, project, environment: {}, parser, wrapper, page, letGo: 20 });
const settings = () => join(project, ".claude/settings.local.json");
const own = (...path: string[]) => join(home, ".seepipe", ...path);

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "seepipe-home~1-")); // Windows writes long names like this, such as RUNNER~1
  project = mkdtempSync(join(tmpdir(), "seepipe-project-"));
  log = join(folderFor(home, project, {}), "s.jsonl");
  mkdirSync(dirname(log), { recursive: true });
  live = new Live(options());
  address = await live.start();
  [base, key] = address.split("/#") as [string, string];
});
afterEach(() => live.stop());

const get = (path: string, more: RequestInit = {}) => fetch(base + path, { headers: { authorization: `Bearer ${key}` }, ...more });
/** Reads the news like the page does. */
async function watch() {
  const reader = (await get("/events")).body!.pipeThrough(new TextDecoderStream()).getReader(), commands = new Map<string, LiveCommand>(), all: Message[] = [];
  void (async () => {
    for (let rest = ""; ; ) {
      const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done) return;
      const lines = (rest + value).split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        const message = JSON.parse(line) as Message;
        all.push(message);
        for (const c of message.commands) c.text ? commands.set(c.id, c) : commands.delete(c.id);
      }
    }
  })();
  await vi.waitFor(() => expect(all.length).toBeGreaterThan(0));
  return { commands, saving: () => all.at(-1)!.saving, list: () => [...commands.values()] };
}
const soon = <T>(check: () => T) => vi.waitFor(check, { timeout: 8000, interval: 50 });
const say = (id: string, command: string, more = {}) => appendFileSync(log, JSON.stringify({ type: "assistant", timestamp: new Date().toISOString(), message: { content: [{ type: "tool_use", id, name: "Bash", input: { command, description: `about ${id}`, ...more } }] } }) + "\n");
const result = (id: string, failed = false) => appendFileSync(log, JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, is_error: failed }] } }) + "\n");
const wrapped = (command: string, cwd = project) => run(cwd, [unix(own("wrapper.sh")), startLine(command)]);

describe("watching", () => {
  test("a command appears while it runs, and then how it ended", async () => {
    const { commands } = await watch();
    say("a", "ls | wc -l");
    await soon(() => expect(commands.get("a")).toMatchObject({ text: "ls | wc -l", description: "about a", state: "running" }));
    result("a");
    say("b", "sleep 9 | cat", { run_in_background: true });
    result("b");
    say("c", "false");
    result("c", true);
    await soon(() => expect([...commands.values()].map((c) => c.state)).toEqual(["ended", "background", "failed"]));
    expect(commands.get("a")!.saved).toBeUndefined();
    expect(existsSync(settings())).toBe(false);
    expect(existsSync(own())).toBe(false);
  });
});

describe("only the page of this seepipe may ask", () => {
  test("without the secret there are no commands, no lines and no saving", async () => {
    for (const headers of [{}, { authorization: "Bearer x" }, { authorization: `Bearer ${"x".repeat(key.length)}` }])
      for (const [path, method] of [["/events", "GET"], ["/lines/a/1", "GET"], ["/save/on", "POST"]] as const) expect((await fetch(base + path, { headers: headers as HeadersInit, method })).status).toBe(401);
    expect(existsSync(settings())).toBe(false);
  });
  test("another web page is refused, also under another name for this computer", async () => {
    expect((await get("/save/on", { method: "POST", headers: { authorization: `Bearer ${key}`, origin: "https://evil.example" } })).status).toBe(403);
    const status = await new Promise((done) => httpRequest(`${base}/`, { headers: { host: "evil.example" } }, (r) => (r.resume(), done(r.statusCode))).end());
    expect(status).toBe(403);
  });
  test("it only has the files of the page", async () => {
    expect(await (await fetch(`${base}/`)).text()).toBe("<p>page</p>");
    for (const path of ["/../package.json", "/%2e%2e/x", "/lines/../../x", "/lines/a/..", "/nothing"]) expect((await get(path)).status).toBe(404);
  });
});

describe.skipIf(!bash)("saving", { timeout: 30_000 }, () => {
  beforeEach(async () => void (await get("/save/on", { method: "POST" })));
  const lines = async (id: string, n: number) => (await get(`/lines/${id}/${n}`)).text();

  test("the real lines between the steps arrive, next to the agent's own label", async () => {
    const { commands } = await watch();
    say("a", "printf 'b\\na\\nb\\n' | sort | uniq -c");
    expect((await wrapped("printf 'b\\na\\nb\\n' | sort | uniq -c")).out).toMatch(/1 a\n +2 b/);
    result("a");
    await soon(() => expect(commands.get("a")).toMatchObject({ state: "ended", saved: { 1: 6, 2: 6 } }));
    expect(commands.size).toBe(1);
    expect(await lines("a", 1)).toBe("b\na\nb\n");
    expect(await lines("a", 2)).toBe("a\nb\nb\n");
  });
  test("lines arrive while the command still runs", async () => {
    const { commands } = await watch();
    say("slow", "(echo 1; sleep 2; echo 2) | cat | cat");
    const ran = wrapped("(echo 1; sleep 2; echo 2) | cat | cat");
    // On macOS the lines are saved when the step ends. docs/live.md says so.
    if (process.platform !== "darwin") await soon(() => expect(commands.get("slow")!.saved?.[1]).toBe(2));
    await soon(() => expect(commands.get("slow")!.state).toBe("running"));
    await ran;
    await soon(() => expect(commands.get("slow")!.saved?.[1]).toBe(4));
  });
  test("when the wrapper is faster than the log, both become one command", async () => {
    const { list } = await watch();
    await wrapped("echo x | cat");
    await soon(() => expect(list()).toMatchObject([{ state: "unknown", saved: { 1: 2 } }]));
    say("late", "echo x | cat");
    await soon(() => expect(list()).toMatchObject([{ id: "late", description: "about late", saved: { 1: 2 } }]));
    expect(await lines("late", 1)).toBe("x\n");
  });
  test("two equal commands each keep their own lines", async () => {
    const { commands } = await watch();
    for (const id of ["one", "two"]) {
      writeFileSync(join(project, "f"), `${id}\n`);
      say(id, "cat f | cat");
      await soon(() => expect(commands.has(id)).toBe(true));
      await wrapped("cat f | cat");
      result(id);
    }
    await soon(() => expect(commands.get("two")!.saved?.[1]).toBe(4));
    expect([await lines("one", 1), await lines("two", 1)]).toEqual(["one\n", "two\n"]);
  });
  test("a command that is left alone says so", async () => {
    const { list } = await watch();
    expect((await wrapped("false | true; echo ${PIPESTATUS[0]}")).out).toBe("1\n");
    await soon(() => expect(list()).toMatchObject([{ why: "left alone" }]));
    expect(list()[0]!.saved).toBeUndefined();
  });
  test("at most 1 MB of a step is saved, and the command still gets everything", async () => {
    const { list } = await watch();
    expect((await wrapped("seq 400000 | wc -l")).out.trim()).toBe("400000");
    await soon(() => expect(list()[0]!.saved).toEqual({ 1: 1_000_000 }));
  });
  test("a loop keeps the lines of all its rounds, but not without end", async () => {
    const { list } = await watch();
    await wrapped("for i in 1 2 3; do echo $i | cat; done");
    await soon(() => expect(list()[0]!.saved).toEqual({ 1: 6 }));
    expect(await lines(list()[0]!.id, 1)).toBe("1\n2\n3\n");
    await wrapped("for i in 1 2 3 4 5 6; do seq 200000 | tail -1; sleep 0.7; done");
    await soon(() => expect(list().at(-1)!.saved?.[1]).toBe(1_000_000));
    const { size } = statSync(own("data", readdirSync(own("data")).sort().at(-1)!, "1"));
    expect(size).toBeLessThan(4_000_000); // without the limit it would be 6 MB
  });
  test("a wrong secret gets no answer, and a damaged answer changes nothing", async () => {
    const [, port] = readFileSync(own("running"), "utf8").split(" ");
    const got = await new Promise((done) => {
      const s = connect(Number(port), "127.0.0.1", () => s.write("wrong 5\nhello"));
      let text = "";
      s.on("data", (d) => (text += d)).on("close", () => done(text)).on("error", () => {});
    });
    expect(got).toBe("");
    expect(readdirSync(own("data"))).toEqual([]);
  });
  test("turning it off removes the setting, and the lines go when seepipe closes", async () => {
    const { saving } = await watch();
    expect(saving()).toMatchObject({ state: "on" });
    expect(JSON.parse(readFileSync(settings(), "utf8"))).toEqual({ env: { CLAUDE_CODE_SHELL_PREFIX: unix(own("wrapper.sh")) } });
    await wrapped("echo a | cat");
    await get("/save/off", { method: "POST" });
    expect(existsSync(settings())).toBe(false);
    expect(readdirSync(own("data"))).toHaveLength(1);
    // A session that still uses the wrapper is not disturbed.
    expect((await wrapped("echo a | cat")).out).toBe("a\n");
    expect(readdirSync(own("data"))).toHaveLength(1);
    await live.stop();
    expect(existsSync(own("data"))).toBe(false);
  });
  test("closing while it is on cleans up too", async () => {
    await live.stop();
    expect([existsSync(settings()), existsSync(own("data")), existsSync(own("running"))]).toEqual([false, false, false]);
    expect((await wrapped("echo a | cat")).out).toBe("a\n");
  });
  test("a second seepipe does not save at the same time, and does not clean up under the first", async () => {
    expect(await cleanUp(options())).toBe("busy");
    const second = new Live({ ...options(), project: mkdtempSync(join(tmpdir(), "seepipe-other-")) });
    await second.start();
    await second.save(true);
    await second.stop();
    expect(existsSync(settings())).toBe(true);
    expect((await wrapped("echo a | cat")).out).toBe("a\n");
    expect(readdirSync(own("data"))).toHaveLength(1);
  });
  test("after a sudden stop, the next start cleans up, also from another project", async () => {
    writeFileSync(join(home, "beat"), readFileSync(own("running")));
    const before = readFileSync(settings(), "utf8"), note = readFileSync(own("settings-before.json"), "utf8");
    await live.stop();
    // What a crash leaves behind.
    mkdirSync(own("data/1"), { recursive: true });
    writeFileSync(settings(), before);
    writeFileSync(own("settings-before.json"), note);
    writeFileSync(own("running"), "1000 1 x\n");
    expect((await wrapped("echo a | cat")).out).toBe("a\n");
    expect(await cleanUp({ ...options(), project: home })).toBe("clean");
    expect([existsSync(settings()), existsSync(own("data")), existsSync(own("running"))]).toEqual([false, false, false]);
  });
});

/** Difficult commands. With and without saving, everything that a person or an agent can see has to be the same. */
const DIFFICULT = [
  "sort a.txt | uniq -c", "cat 'my file.txt' | tr x X", "cat a.txt|sort|uniq", "cat a.txt |\n  sort |\n  uniq -d", "cat a.txt | # note's | here\n sort", "printf '%s\\n' \"a|b\" 'c|d' | cut -d'|' -f1",
  "echo \"it's\" | sed 's/'\"'\"'/-/'", "echo a | 'sort'", "echo é日本 | cat; echo 'ü|ü' | tr '|' ' '", "sort a.txt | nosuchcmd | cat", "nosuchcmd | cat; echo $?", "false | true; echo $?; true | false; echo $?",
  "set -o pipefail; false | cat; echo $?; (exit 7) | cat", "set -e; false | cat; echo after; cat a.txt | grep zzz; echo never", "yes | head -3", "seq 100000 | head -2", "set -o pipefail; seq 100000 | head -1; echo $?", "set -o pipefail; seq 100000 | { sleep 0.5; head -1; }; echo $?", "seq 1 300000 | tail -1 | wc -c",
  "cat bin.dat | wc -c", "cat bin.dat | od -c", "cat win.txt | od -c", "printf 'no newline' | cat", "printf '' | wc -l", "echo a |& cat; ls /none |& wc -l", "ls /none 2>&1 | wc -l", "{ echo out; echo err >&2; } | tr a-z A-Z",
  "cat a.txt | while read -r a b; do echo \"$b-$a\"; done", "n=0; cat a.txt | while read -r x; do n=$((n+1)); done; echo $n", "for f in a.txt win.txt; do wc -l < $f | tr -d ' '; done", "f() { sort | uniq; }; cat a.txt | f", "if cat a.txt | grep -q b; then echo yes; fi",
  "x=$(cat a.txt | sort | head -1); echo \"[$x]\"", "echo `echo a | tr a b`", "diff <(sort a.txt | uniq) <(cat a.txt | uniq)", "cat <<E | sort\nb\na's | x\nE\necho end | cat", "cat <<'E' | grep -v \"it's\"\nit's $HOME\nno $HOME\nE",
  "echo a | cat > out.txt; cat out.txt", "echo a | tee out1.txt | cat; cat out1.txt", "echo a b | xargs -n1 echo | sort -r", "cat a.txt | awk '{ s += $2 } END { print s | \"cat\" }'", "(sleep 0.3; echo late) | cat & echo now; wait",
  "echo a | cat && echo b | cat || echo c | cat", "! echo a | grep b; echo $?", "echo $# $0 | wc -w", "export A=1; echo x | A=2 env | grep ^A=", "echo a | (cat; echo b) | { cat; echo c; }", "case x in x) echo m | cat;; esac", "exit 3 | cat; echo $?", "echo a | exit 4",
  "alias cat='echo no'; echo a | cat", "echo \\| x | cat", "cd /tmp | cat; pwd | wc -l", "env | grep -ci seepipe", "echo a | read v; echo \"[$v]\"", "printf 'a\\0b\\0' | xargs -0 -n1 echo | sort", "seq 5 | sed -n '2,3p;4q' | paste -sd,", "echo a | cat\n\n", "shopt -s expand_aliases\nalias tee=false head=false\necho a | cat",
];
describe.skipIf(!bash)("a command does the same with and without saving", () => {
  const text = { "a.txt": "b 2\na 1\nc 3\nb 2\n", "my file.txt": "x y\n", "win.txt": "a\r\nb\r\n", "bin.dat": "\0\x01é\n" };
  const cases: [string, Record<string, string>][] = [...DIFFICULT.map((c): [string, Record<string, string>] => [c, text]), ...loadExamples().map((e): [string, Record<string, string>] => [e.command, e.files])];
  test(`${cases.length} commands`, { timeout: 120_000 }, async () => {
    await get("/save/on", { method: "POST" });
    const different: unknown[] = [];
    const one = async ([command, files]: (typeof cases)[number], i: number) => {
      const results = [];
      for (const kind of ["plain", "saved"]) {
        const cwd = join(project, `${kind}-${i}`);
        for (const [name, content] of Object.entries(files)) mkdirSync(dirname(join(cwd, name)), { recursive: true }), writeFileSync(join(cwd, name), content);
        const r = await run(cwd, kind === "saved" ? [unix(own("wrapper.sh")), startLine(command)] : ["-c", `exec "$BASH" -c "$1"`, "x", startLine(command)]);
        results.push(JSON.stringify(r).replace(/line \d+/g, "").replaceAll(`${kind}-${i}`, ""));
      }
      if (results[0] !== results[1]) different.push({ command, plain: results[0], saved: results[1] });
    };
    const todo = [...cases.entries()];
    await Promise.all([1, 2, 3, 4].map(async () => { for (let c; (c = todo.pop()); ) await one(c[1], c[0]); }));
    expect(different).toEqual([]);
    // If the wrapper had passed everything on without saving, the comparison would prove nothing. On a slow computer it may do that a few times.
    expect(readdirSync(own("data")).length).toBeGreaterThan(cases.length * 0.7 > 50 ? 45 : 0);
  });
});
