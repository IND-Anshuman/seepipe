import { afterAll, expect, test } from "vitest";
import { runPipeline } from "../src/engine/run.ts";
import { parsePipeline } from "../src/parser/parse.ts";
import type { Engine } from "../src/engine/types.ts";
import { bytes, parser, startEngine, text } from "./helpers.ts";

const engine = await startEngine();
const impatient = await startEngine(500);
afterAll(() => [engine, impatient].forEach((e) => e.close()));
async function run(source: string, files: Record<string, string> = {}, stdin = "", using: Engine = engine) {
  const parsed = parsePipeline(parser, source);
  if (!parsed.ok) throw new Error(parsed.problem.message);
  const seen: number[] = [];
  const r = await runPipeline(using, source, parsed.steps, { stdin: bytes(stdin), files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, bytes(v)])) }, (i) => seen.push(i));
  expect(seen).toEqual(parsed.steps.map((s) => s.index)); // each step is reported once, in order
  return { ...r, out: r.results.map((x) => text(x.stdout)), statuses: r.results.map((x) => x.status) };
}

test("feeds each step the output of the one before", async () =>
  expect(await run("sort f | uniq -c | head -1", { f: "b\na\nb\n" })).toMatchObject({ out: ["a\nb\nb\n", "      1 a\n      2 b\n", "      1 a\n"], warning: undefined }));
test("gives pasted text to the first step", async () => expect((await run("tr a b | cat", {}, "a\n")).out).toEqual(["b\n", "b\n"]));
test("continues after an endless step, and knows the next step would stop it", async () => {
  const r = await run("yes | head -3");
  expect(r.statuses).toEqual(["truncated", "ok"]);
  expect(r.out[1]).toBe("y\ny\ny\n");
  expect(r.stoppedByNext).toEqual([true, false]);
  expect(r.warning).toBeUndefined();
});
test("does not claim that a step is stopped when nothing stops it", async () => expect((await run("yes | sort", {}, "", impatient)).stoppedByNext).toEqual([false, false]));
test("does not run steps after an unsupported one", async () => {
  const r = await run("echo a | made-up-tool | wc -l");
  expect(r.statuses).toEqual(["ok", "unsupported", "not-run"]);
  expect(r.warning).toBeUndefined();
});
test("runs the steps after a normal error", async () => expect((await run("grep x missing | wc -l")).out).toEqual(["", "0\n"]));
test("warns when running everything at once gives something else", async () => {
  // Each step gets fresh files, so step by step the file written by tee is not there for cat.
  expect((await run("echo a | tee f | cat - f")).warning).toBe("whole-run-differs");
});
test("does not warn about output that always changes", async () => expect((await run("echo $RANDOM | cat")).warning).toBeUndefined());
test.each([["exit 3", 3, ""], ["exec cat f", 0, "a\n"], ["echo ${x:?oops}", 127, ""]])("%s ends the shell early, and is still a normal result", async (source, exitCode, out) => {
  const r = await run(source, { f: "a\n" });
  expect(r).toMatchObject({ out: [out], statuses: ["ok"], warning: undefined });
  expect(r.results[0]!.exitCode).toBe(exitCode);
});
