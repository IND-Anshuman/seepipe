import { afterAll, describe, expect, test } from "vitest";
import { findLinks, splitLines } from "../src/link/links.ts";
import { parsePipeline } from "../src/parser/parse.ts";
import { bytes, parser, startEngine, text } from "./helpers.ts";

const engine = await startEngine();
afterAll(() => engine.close());
async function links(command: string, input: string | Uint8Array, files: Record<string, string> = {}) {
  const parsed = parsePipeline(parser, command);
  if (!parsed.ok) throw new Error(parsed.problem.message);
  const stdin = typeof input === "string" ? bytes(input) : input;
  const data = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, bytes(v)]));
  const result = await engine.run(command, stdin, data);
  return findLinks(engine, parsed.steps[0]!, stdin, result, data);
}

test("splits lines at line breaks only, and keeps every byte", () => {
  expect(splitLines(bytes("a\r\n\n\0b")).map(text)).toEqual(["a\r\n", "\n", "\0b"]);
  expect(splitLines(bytes(""))).toEqual([]);
});

describe("start and end of the input", () => {
  test("head", async () => expect(await links("head -n 2", "a\na\na\n")).toEqual({ method: "position", input: null, from: [[0], [1]], dropped: [2] }));
  test("tail takes the last copies of equal lines", async () => expect(await links("tail -n 2", "a\na\na\n")).toMatchObject({ from: [[1], [2]], dropped: [0] }));
  test("tail -n +2", async () => expect(await links("tail -n +2", "a\nb\nc")).toMatchObject({ from: [[1], [2]], dropped: [0] }));
  test("cat", async () => expect(await links("cat", "\n\nx")).toMatchObject({ method: "position", from: [[0], [1], [2]], dropped: [] }));
  test("head -c cuts inside a line", async () => expect(await links("head -c 4", "ab\ncd\nef\n")).toMatchObject({ from: [[0], [1]], dropped: [2] }));
  test("tail -c cuts inside a line", async () => expect(await links("tail -c 4", "ab\ncd\nef\n")).toMatchObject({ from: [[1], [2]], dropped: [0] }));
});
describe("kept lines", () => {
  test("grep keeps every copy of an equal line", async () => expect(await links("grep a", "a\nb\n\na\n")).toMatchObject({ method: "filter", from: [[0], [3]], dropped: [1, 2] }));
  test("grep -v with blank lines and no final line break", async () => expect(await links("grep -v b", "\nb\n\na")).toMatchObject({ from: [[0], [2], [3]], dropped: [1] }));
  test("grep -m stops early, so equal lines do not share one fate", async () => expect((await links("grep -m 1 a", "a\na\n")).method).toBe("none"));
  test("grep that finds nothing drops every line", async () => expect(await links("grep x", "a\nb\n")).toMatchObject({ method: "filter", from: [], dropped: [0, 1] }));
});
describe("moved lines", () => {
  test("sort pairs equal lines in order", async () => expect(await links("sort -r", "a\nb\na\n")).toMatchObject({ method: "reorder", from: [[1], [0], [2]], dropped: [] }));
  test("Windows line endings", async () => expect(await links("sort", "b\r\na\r\n")).toMatchObject({ from: [[1], [0]] }));
  test("a missing final line break", async () => expect(await links("sort", "b\na")).toMatchObject({ from: [[1], [0]] }));
  test("invalid UTF-8 and zero bytes", async () => expect(await links("LC_ALL=C sort", new Uint8Array([255, 10, 254, 0, 10]))).toMatchObject({ from: [[1], [0]] }));
});
describe("merged lines", () => {
  test("uniq -c", async () => expect(await links("uniq -c", "a\na\nb\na\n")).toMatchObject({ method: "group", from: [[0, 1], [2], [3]], dropped: [] }));
  test("uniq", async () => expect(await links("uniq", "\n\nb")).toMatchObject({ from: [[0, 1], [2]] }));
  test("uniq -d and -u drop the other groups", async () => {
    expect(await links("uniq -d", "a\na\nb\n")).toMatchObject({ from: [[0, 1]], dropped: [2] });
    expect(await links("uniq -u", "a\na\nb\n")).toMatchObject({ from: [[2]], dropped: [0, 1] });
  });
  test("sort -u", async () => expect(await links("sort -u", "b\na\nb\n")).toMatchObject({ method: "group", from: [[1], [0, 2]] }));
  test("sort -u with a key keeps one of several different lines, so it claims nothing", async () =>
    expect((await links("sort -u -k1,1", "a 1\na 2\n")).method).toBe("none"));
  test("uniq -i merges lines that are not equal, so it claims nothing", async () => expect((await links("uniq -i", "a\nA\n")).method).toBe("none"));
});
describe("replayed lines", () => {
  test("cut", async () => expect(await links("cut -d, -f1", "a,1\nb,2")).toEqual({ method: "replayed", input: null, from: [[0], [1]], dropped: [] }));
  test("one line can become many or none", async () => expect(await links("grep -o '[0-9]'", "12\nx\n3\n")).toMatchObject({ method: "replayed", from: [[0], [0], [2]], dropped: [1] }));
  test("many lines can become one", async () => expect(await links("tr -d '\\n'", "a\nb\n")).toMatchObject({ from: [[0, 1]] }));
  test("CR and zero bytes reach the step unchanged", async () => expect(await links("tr '\\0' z", "\0\r\n\r\n")).toMatchObject({ from: [[0], [1]] }));
  test("awk filter", async () => expect(await links("awk '$1 > 2'", "1\n3\n3\n")).toMatchObject({ from: [[1], [2]], dropped: [0] }));
});
describe("claims nothing without proof", () => {
  test.each([
    ["sed '2d'", "a\nb\nc\n"], ["sed '2d'", "a\na\na\n"], ["awk 'NR % 2'", "a\na\nb\n"], ["wc -l", "a\nb\n"], ["awk '{ s += $1; print s }'", "1\n2\n"], ["paste - -", "a\nb\n"],
    ["cat -n", "a\nb\n"], ["sed '1!G;h;$!d'", "a\nb\n"], ["sed '1i\\top'", "a\nb\n"],
  ])("%s", async (command, input) => expect(await links(command, input)).toMatchObject({ method: "none", reason: "not-confirmed", from: [], dropped: [] }));
  test("one line proves nothing when the step ignores its input", async () => {
    expect((await links("echo b", "a\n")).method).toBe("none");
    expect((await links("awk 'BEGIN { print \"x\" }'", "a\n")).method).toBe("none");
  });
  test.each([
    ["changes-files", "tee out", "a\n"], ["varies", "awk 'BEGIN { srand() } 1'", "a\n"], ["failed", "cut -c1 missing", "a\n"], ["stopped", "yes", "a\n"], ["no-input", "seq 3", ""],
    ["too-large", "cut -c1", "x\n".repeat(1001)],
  ])("%s: %s", async (reason, command, input) => expect(await links(command, input)).toMatchObject({ method: "none", reason }));
  test("grep on binary input prints only a message, which does not mean that the lines were dropped", async () =>
    expect(await links("grep a", "a\n\0\n")).toMatchObject({ method: "none", reason: "failed" }));
  test("a failed step has not dropped its lines", async () => expect(await links("grep x missing", "a\n")).toMatchObject({ method: "none", dropped: [] }));
});
describe("files", () => {
  test("a step that reads one file is linked to that file", async () => {
    expect(await links("sort f", "", { f: "b\na\n" })).toMatchObject({ method: "reorder", input: "f", from: [[1], [0]] });
    expect(await links("cut -c1 < f", "ignored\n", { f: "b1\na1\n" })).toMatchObject({ method: "replayed", input: "f", from: [[0], [1]] });
    expect(await links("awk '{print $1}' f", "", { f: "b 1\na 1\n" })).toMatchObject({ method: "replayed", input: "f", from: [[0], [1]] });
  });
  test("a file that the parser cannot see is not called missing input", async () =>
    expect(await links("jq .a f", "", { f: "{}\n" })).toMatchObject({ method: "none", reason: "not-confirmed" }));
  test("a step that reads several files is not linked", async () => {
    expect(await links("cat f g", "", { f: "a\n", g: "b\n" })).toMatchObject({ method: "none", reason: "several-inputs" });
    expect(await links("cat - f", "a\n", { f: "a\n" })).toMatchObject({ reason: "several-inputs" });
  });
});
