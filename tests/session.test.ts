import { expect, test } from "vitest";
import { parsePipeline } from "../src/parser/parse.ts";
import { Session, toLines, type View } from "../src/ui/session.ts";
import { trace } from "../src/view/trace.ts";
import { bytes, parser, startEngine } from "./helpers.ts";

const engines = await Promise.all([startEngine(), startEngine(), startEngine()]);
const newSession = () => new Session(() => engines.shift() ?? engines[0]!);
const session = newSession();
async function run(source: string, files: Record<string, string> = {}, skip: number[] = [], stdin = "", using = session): Promise<View> {
  const parsed = parsePipeline(parser, source);
  if (!parsed.ok) throw new Error(parsed.problem.message);
  let last: View | undefined;
  await using.run({ source, steps: parsed.steps, skipped: new Set(skip), stdin: bytes(stdin), files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, bytes(v)])) }, (v) => (last = v));
  return last!;
}
const titles = (v: View) => v.columns.map((c) => c.title);
const follow = (v: View, column: number, line: number) => trace(v.columns.slice(1).map((c) => c.links), column, line);

test("cat shows the file, so the file has no column of its own", async () => {
  const v = await run("cat f | sort", { f: "b\na\n" });
  expect(titles(v)).toEqual(["cat f", "sort"]);
  expect(follow(v, 1, 0)).toEqual([[1], [0]]);
  expect(v).toMatchObject({ phase: "done", warning: false });
});
test("any other first step shows what it read, and can be followed back to it", async () => {
  const v = await run("grep a f | sort -r", { f: "x\na1\na2\n" });
  expect(titles(v)).toEqual(["f", "grep a f", "sort -r"]);
  expect(follow(v, 2, 0)).toEqual([[2], [1], [0]]);
  expect(v.columns[1]!.links!.dropped).toEqual([0]);
});
test("pasted text has a column", async () => expect(titles(await run("sort | uniq", {}, [], "a\n"))).toEqual(["Your text", "sort", "uniq"]));
test("a step that makes its own output has nothing before it", async () => expect(titles(await run("seq 2 | sort"))).toEqual(["seq 2", "sort"]));
test("a skipped step passes its input on", async () => {
  const v = await run("cat f | sort | uniq -c", { f: "b\na\nb\n" }, [1]);
  expect(titles(v)).toEqual(["cat f", "uniq -c"]);
  expect(v.columns[1]!.lines).toEqual(["      1 b", "      1 a", "      1 b"]);
  expect(v.warning).toBe(false);
});
test("skipping the first step starts with the text it would have read", async () => {
  const v = await run("grep a f | sort", { f: "b\na\n" }, [0]);
  expect(titles(v)).toEqual(["f", "sort"]);
  expect(v.columns[1]!.lines).toEqual(["a", "b"]);
  expect(follow(v, 1, 0)).toEqual([[1], [0]]);
});
test("skipping every step leaves the text", async () => expect(titles(await run("sort f", { f: "a\n" }, [0]))).toEqual(["f"]));
test("a new run stops an endless one, which then shows nothing more", async () => {
  const own = newSession(), started = performance.now();
  let old = 0;
  const parsed = parsePipeline(parser, "awk 'BEGIN { while (1) n++ }' | sort");
  const first = own.run({ source: "", steps: parsed.ok ? parsed.steps : [], skipped: new Set(), stdin: bytes(""), files: {} }, () => old++);
  await new Promise((r) => setTimeout(r, 200));
  const before = old;
  expect((await run("echo new", {}, [], "", own)).columns[0]!.lines).toEqual(["new"]);
  await first;
  expect(old).toBe(before);
  expect(performance.now() - started).toBeLessThan(2000);
});
test("invalid text and a missing final line break do not hide lines", () => {
  expect(toLines(new Uint8Array([97, 255, 10, 10, 98]))).toEqual(["a\ufffd", "", "b"]);
  expect(toLines(bytes(""))).toEqual([]);
});
