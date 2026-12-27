import { describe, expect, test } from "vitest";
import { MAX_LINE, readLog, type Log } from "../src/sessions/claude-code.ts";
import { openLog } from "../src/sessions/open.ts";
import { parser } from "./helpers.ts";

type Entry = Record<string, unknown>;
let next = 0;
const entry = (command: unknown, more: Entry = {}, name = "Bash", id = `id-${next++}`): Entry => ({
  type: "assistant", timestamp: "2026-12-24T10:00:00.000Z", message: { role: "assistant", content: [{ type: "text", text: "I look." }, { type: "tool_use", id, name, input: { command, description: "Look at the files" } }] }, ...more,
});
/** A log as the browser gives it: bytes, in pieces that can end anywhere, also inside a letter. */
const file = (text: string, size = 7) => {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new ReadableStream<Uint8Array>({ pull(c) { at < bytes.length ? c.enqueue(bytes.subarray(at, (at += size))) : c.close(); } });
};
const log = (...entries: (Entry | string)[]) => entries.map((e) => (typeof e === "string" ? e : JSON.stringify(e)) + "\n").join("");
async function read(text: string, size?: number): Promise<Log> {
  const result = await readLog(file(text, size));
  if (!result.ok) throw new Error(result.message);
  return result.log;
}
async function refused(text: string) {
  const result = await readLog(file(text, 1000));
  return result.ok ? undefined : result.message;
}

describe("reading a Claude Code log", () => {
  test("finds each shell command, with the AI's own label and the time", async () => {
    expect((await read(log({ type: "user", message: { role: "user", content: "hello" } }, entry("ls | wc -l", {}, "Bash", "a")))).commands).toEqual([
      { command: "ls | wc -l", description: "Look at the files", time: "2026-12-24T10:00:00.000Z" },
    ]);
  });
  test("the newest comes first, and equal times keep their order", async () => {
    const at = (time: string) => ({ timestamp: `2026-12-24T${time}:00.000Z` });
    expect((await read(log(entry("b", at("10:05")), entry("d", at("11:00")), entry("a", at("09:00")), entry("c", at("10:05"))))).commands.map((c) => c.command)).toEqual(["d", "c", "b", "a"]);
  });
  test("letters are not damaged when a piece ends inside one", async () => {
    for (const size of [1, 2, 3, 5]) expect((await read(log(entry("echo 'é 🙂 नमस्ते' | cat")), size)).commands[0]!.command).toBe("echo 'é 🙂 नमस्ते' | cat");
  });
  test("Claude Code writes some commands twice, and each counts once", async () => {
    const copy = { ...entry("sort f | uniq", {}, "Bash", "same"), type: "api-request-blob", timestamp: undefined };
    expect((await read(log(copy, entry("sort f | uniq", {}, "Bash", "same"), entry("sort f | uniq", {}, "Bash", "same"), copy))).commands).toHaveLength(1);
  });
  test("two equal commands at different moments both count", async () => expect((await read(log(entry("ls"), entry("ls")))).commands).toHaveLength(2));
  test("PowerShell commands are counted but not listed", async () => expect(await read(log(entry("ls"), entry("Get-Item x", {}, "PowerShell")))).toMatchObject({ commands: [{ command: "ls" }], powerShell: 1 }));
  test("other tools and other people's words are ignored", async () => {
    const other = { type: "user", message: { role: "user", content: [{ type: "tool_result", content: '{"type":"tool_use","name":"Bash","input":{"command":"rm x"}}' }] } };
    expect((await read(log(entry("x", {}, "Read"), other, entry("ls")))).commands.map((c) => c.command)).toEqual(["ls"]);
  });
  test("a label or time can be missing, and the last line can have no line break", async () => {
    const bare = { type: "assistant", message: { content: [{ type: "tool_use", id: "z", name: "Bash", input: { command: "ls" } }] } };
    expect((await read(JSON.stringify(bare))).commands).toEqual([{ command: "ls", description: undefined, time: undefined }]);
  });
  test("a wrong time counts as no time", async () => expect((await read(log(entry("ls", { timestamp: "soon" })))).commands[0]!.time).toBeUndefined());
  test("Windows line breaks are fine", async () => expect((await read(log(entry("ls"), entry("pwd")).replaceAll("\n", "\r\n"))).damaged).toBe(0));
});

describe("damaged and unknown files", () => {
  test("damaged lines are skipped and counted, and the rest is read", async () => {
    const whole = log(entry("one"), entry("two"));
    expect(await read(`${whole}{"type":"assi\n\u0000\u0001\n${whole.slice(0, -40)}`)).toMatchObject({ damaged: 3 });
  });
  test("a very long line is skipped without filling the memory", async () => {
    const long = JSON.stringify(entry(`echo ${"x".repeat(MAX_LINE)}`));
    expect(await readLog(file(`${long}\n${log(entry("ls"))}`, 1_000_000))).toMatchObject({ ok: true, log: { commands: [{ command: "ls" }], damaged: 1 } });
  });
  test.each([["", /empty/], ["\n\n", /empty/], ["hello\nthis is a text file\n", /not a Claude Code log/], ["%PDF-1.7\u0000\u0001", /not a Claude Code log/], ['{"a":1}\n{"b":2}\n', /does not know this format/], ["[1,2]\n3\nnull\n", /does not know this format/],
    [log({ type: "message", tool: "shell", command: "ls" }), /does not know this format/]])("%j gets a clear message", async (text, message) => expect(await refused(text)).toMatch(message));
  test("if Claude Code changes how it writes commands, seepipe says so", async () => expect(await refused(log(entry(["ls", "-la"]), entry(undefined)))).toMatch(/does not know this format/));
  test("a log without shell commands says that", async () => {
    expect(await refused(log({ type: "user", message: { role: "user", content: "hello" } }))).toMatch(/no shell commands/);
    expect(await refused(log(entry("Get-Item x", {}, "PowerShell")))).toMatch(/only PowerShell/);
  });
  test.each([["message", null], ["message", []], ["message", { content: [null, 1, {}, { type: "tool_use" }, { type: "tool_use", name: "Bash" }, { type: "tool_use", name: "Bash", input: null }] }]])("odd values do no harm: %s %j", async (key, value) =>
    expect((await read(log({ type: "assistant", [key]: value }, entry("ls")))).commands.map((c) => c.command)).toEqual(["ls"]));
  test("a file that cannot be read gives a message", async () => {
    expect(await readLog(new ReadableStream({ pull: (c) => c.error(new Error("gone")) }))).toMatchObject({ ok: false, message: expect.stringMatching(/could not be read/) });
  });
});

describe("opening a log for the page", () => {
  test("each command gets the number of its pipelines, by label", async () => {
    const text = log(entry("cd x; seq 3 | head -1; git log | head -2; sort f | uniq; cat f | tac"), entry("npm ci"));
    const result = await openLog(new Blob([text]), parser, () => {});
    expect(result.ok && result.log.commands.map((c) => c.counts)).toEqual([{ ready: 0, "needs-text": 0, "cannot-run": 0 }, { ready: 1, "needs-text": 2, "cannot-run": 1 }]);
    expect(result.ok && result.log.commands.map((c) => c.pipelines)).toEqual([[], ["seq 3 | head -1", "git log | head -2", "sort f | uniq", "cat f | tac"]]);
  });
  test("it reports its progress, and pauses so that the page stays usable", async () => {
    const many = log(...Array.from({ length: 300 }, () => entry("for f in a b; do cat $f | grep 'x|y' | sort -rn | head -5; done; sort f | uniq -c"))), steps: number[] = [];
    let longest = 0, last = performance.now();
    const clock = setInterval(() => { longest = Math.max(longest, performance.now() - last); last = performance.now(); }, 1);
    const result = await openLog(new Blob([many]), parser, (done) => steps.push(done));
    clearInterval(clock);
    expect(result.ok && result.log.commands).toHaveLength(300);
    expect(steps.length).toBeGreaterThan(3);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(steps.at(-1)).toBe(1);
    expect(longest).toBeLessThan(1000); // about 0.05 seconds on a quiet laptop
  });
});
