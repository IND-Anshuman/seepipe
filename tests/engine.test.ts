import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { spawnNodeWorker } from "../src/engine/node.ts";
import type { SpawnWorker } from "../src/engine/protocol.ts";
import { PshEngine } from "../src/engine/psh-engine.ts";
import { MAX_OUTPUT, STEP_TIME } from "../src/engine/types.ts";
import { bytes, startEngine, text } from "./helpers.ts";

const engine = await startEngine();
const impatient = await startEngine(500); // for tests that must reach the time limit
afterAll(() => [engine, impatient].forEach((e) => e.close()));
const run = (step: string, stdin = "", files = {}) => engine.run(step, bytes(stdin), files);

test("runs a step on the given input and files", async () => {
  expect(await run("sort", "b\na\n")).toMatchObject({ stdout: bytes("a\nb\n"), stderr: "", exitCode: 0, status: "ok" });
  expect(text((await run("cat f", "", { f: bytes("x\n") })).stdout)).toBe("x\n");
  expect(text((await run("cat /var/log/app.log", "", { "/var/log/app.log": bytes("y\n") })).stdout)).toBe("y\n");
});
test("steps do not see each other's files or variables", async () => {
  expect((await run("tee left-over", "x")).exitCode).toBe(0);
  expect((await run("cat left-over")).exitCode).toBe(1);
});
test("passes invalid UTF-8 and zero bytes through unchanged", async () => {
  const odd = new Uint8Array([97, 255, 254, 10, 0, 98, 13, 10]);
  expect((await engine.run("cat", odd, {})).stdout).toEqual(odd);
});
test("text tools treat a letter with an accent as one letter", async () =>
  expect(text((await run("awk '{print length($0), toupper($0)}'", "é\n")).stdout)).toBe("1 É\n"));
test("a normal error is a result, not a failure", async () =>
  expect(await run("grep x missing")).toMatchObject({ status: "ok", exitCode: 2, stderr: expect.stringContaining("No such file") }));
test("a command seepipe does not have is unsupported, by name", async () =>
  expect(await run("made-up-tool -x")).toMatchObject({ status: "unsupported", stderr: expect.stringContaining("made-up-tool") }));
test("an option seepipe does not have is unsupported, not the user's mistake", async () =>
  expect((await run("grep -P '(?=x)'", "x\n")).status).toBe("unsupported"));

test("endless output keeps its first megabyte, in whole lines", async () => {
  const r = await run("yes hello");
  expect(r.status).toBe("truncated");
  expect(r.stdout.length).toBeGreaterThan(MAX_OUTPUT - 10);
  expect(r.stdout.length).toBeLessThanOrEqual(MAX_OUTPUT);
  expect(text(r.stdout).endsWith("hello\n")).toBe(true);
});
test("one huge line is cut at the limit", async () => {
  const r = await run("awk 'BEGIN { while (n++ < 3e6) printf \"x\" }'");
  expect(r.status).toBe("truncated");
  expect(r.stdout.length).toBe(MAX_OUTPUT);
});
test("output of exactly the limit is complete", async () =>
  expect(await run("cat", "x".repeat(MAX_OUTPUT))).toMatchObject({ status: "ok", stdout: { length: MAX_OUTPUT } }));
test("a step that never ends is stopped, and keeps what it printed", async () => {
  const started = performance.now();
  const r = await run("awk 'BEGIN { print \"first\"; fflush(); while (1) n++ }'");
  expect(r).toMatchObject({ status: "timeout", stdout: bytes("first\n") });
  expect(performance.now() - started).toBeLessThan(STEP_TIME + 1000);
  expect(text((await run("echo ready")).stdout)).toBe("ready\n"); // the engine still works
});

test("the whole pipeline reports each step's exit code", async () => {
  expect(await engine.runWhole("yes | head -2", bytes(""), {})).toMatchObject({ stdout: bytes("y\ny\n"), exitCodes: [141, 0] });
  expect((await engine.runWhole("cat f | grep x # note", bytes(""), { f: bytes("a\n") })).exitCodes).toEqual([0, 1]);
});
test("runs a step on each line alone", async () => {
  const out = await engine.runLines("tr a-z A-Z", ["a\n", "\n", "b\r\n", "\0c"].map(bytes), {});
  expect(Array.isArray(out) && out.map(text)).toEqual(["A\n", "\n", "B\r\n", "\0C"]);
});
test("gives up on line-by-line runs that take too long", async () =>
  expect(await impatient.runLines("awk '{ while (1) n++ }'", [bytes("a\n")], {})).toBe("too-slow"));
test("a line that makes the step fail stops the line-by-line run", async () =>
  expect(await engine.runLines("jq .a", [bytes("{}\n"), bytes("{\n")], {})).toBe("failed"));
test("can give each line as a file instead", async () => {
  const out = await engine.runLines("grep -c a f", ["a\n", "b\n"].map(bytes), { f: bytes("a\na\n") }, "f");
  expect(Array.isArray(out) && out.map(text)).toEqual(["1\n", "0\n"]);
});
test("requests at the same time each get their own answer", async () => {
  const all = await Promise.all(["1", "2", "3"].map((n) => run(`echo ${n}`)));
  expect(all.map((r) => text(r.stdout))).toEqual(["1\n", "2\n", "3\n"]);
});
test("names the engine and its version", () => expect(`${engine.name} ${engine.version}`).toMatch(/^psh [0-9a-f]{7,}$/));
test("a closed engine gives up its work at once and takes no more", async () => {
  const other = await startEngine(), started = performance.now();
  const running = other.run("awk 'BEGIN { while (1) n++ }'", bytes(""), {}), waiting = other.run("echo a", bytes(""), {});
  setTimeout(() => other.close(), 100);
  await expect(running).rejects.toThrow("closed");
  await expect(waiting).rejects.toThrow("closed");
  expect(performance.now() - started).toBeLessThan(1500);
});

describe("on a slow computer", () => {
  /** A Worker that needs longer to start than a step may take. */
  const module = WebAssembly.compile(readFileSync(new URL("../engine/psh/psh.wasm", import.meta.url)));
  const slowStart: SpawnWorker = (onReply, onCrash) => {
    const worker = spawnNodeWorker(onReply, onCrash);
    return { ...worker, post: (request) => void setTimeout(() => worker.post(request), 900) };
  };
  test("starting the shell does not count as the step's time", async () => {
    const slow = new PshEngine(await module, slowStart, 500);
    expect(await slow.run("sort", bytes("b\na\n"), {})).toMatchObject({ status: "ok", stdout: bytes("a\nb\n") });
    expect(await slow.run("yes | awk '{ while (1) n++ }'", bytes(""), {})).toMatchObject({ status: "timeout" }); // the limit still works
    slow.close();
  });
  test("a shell that never starts is an error, not an empty result", async () => {
    const stuck = new PshEngine(await module, () => ({ post() {}, stop() {} }), 500, 300);
    await expect(stuck.run("sort", bytes("b\na\n"), {})).rejects.toThrow(/did not start/);
  });
});
