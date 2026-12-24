import { describe, expect, test } from "vitest";
import { describeStep } from "../src/view/describe.ts";
import { changedPart, lineStates, summary, whyNoLinks } from "../src/view/changes.ts";
import { inputsOf } from "../src/view/inputs.ts";
import { search } from "../src/view/search.ts";
import { trace } from "../src/view/trace.ts";
import { visible } from "../src/view/visible.ts";
import type { Links } from "../src/link/links.ts";
import { parsePipeline } from "../src/parser/parse.ts";
import coverage from "../src/data/coverage.json" with { type: "json" };
import differences from "../src/data/differences.json" with { type: "json" };
import { parser } from "./helpers.ts";

const parse = (source: string) => {
  const r = parsePipeline(parser, source);
  if (!r.ok) throw new Error(r.problem.message);
  return r.steps;
};
const links = (from: number[][], dropped: number[] = [], method: Links["method"] = "replayed", input: string | null = null): Links => ({ method, input, from, dropped });
const none: Links = { method: "none", input: null, from: [], dropped: [], reason: "not-confirmed" };

describe("one sentence per step", () => {
  test.each([
    ["cat f", "Reads `f`."], ["cat -n f", "Reads `f` and numbers the lines."], ["cat", "Passes every line on."], ["cat a b", "Reads `a` and `b`, one after the other."],
    ["cut -d' ' -f1", "Splits each line at every space and keeps part 1."], ["cut -d, -f1,3", "Splits each line at every comma and keeps parts 1,3."], ["cut -f2", "Splits each line at every tab and keeps part 2."],
    ["cut -c1-5", "Keeps characters 1-5 of each line."], ["cut --complement -d, -f1", "Splits each line at every comma and removes part 1."], ["cut -d' ' -f2-", "Splits each line at every space and keeps parts 2-."],
    ["sort", "Puts the lines in order."], ["sort -rn", "Puts the lines in order by number, largest first."], ["sort -u", "Puts the lines in order and removes repeated lines."], ["sort -r", "Puts the lines in order, last first."],
    ["sort -t, -k3,3nr", "Puts the lines in order by part 3 as a number, largest first."], ["sort -h", "Puts the lines in order by size, such as 4K or 2M."], ["sort -k2 -k1", "Puts the lines in order by several parts."],
    ["uniq", "Merges equal lines that are next to each other."], ["uniq -c", "Merges equal lines that are next to each other, and counts them."], ["uniq -d", "Keeps one copy of each line that is repeated right after itself."],
    ["head", "Keeps the first 10 lines."], ["head -5", "Keeps the first 5 lines."], ["head -n 1", "Keeps the first line."], ["head -n -2", "Drops the last 2 lines."], ["head -c 9", "Keeps the first 9 bytes."],
    ["tail -n 3", "Keeps the last 3 lines."], ["tail -n +2", "Skips the first line."], ["tail -n +4", "Skips the first 3 lines."],
    ["grep ERROR f", "Keeps lines that match `ERROR`."], ["grep -i error f", "Keeps lines that match `error`, in capital or small letters."], ["grep -v x", "Drops lines that match `x`."], ["grep -c x", "Counts the lines that match `x`."],
    ["grep -o '[0-9]*'", "Prints only the parts that match `[0-9]*`."], ["grep -vi x", "Drops lines that match `x`, in capital or small letters."], ["grep -B 2 -A 1 x", "Keeps lines that match `x`, and some lines around them."],
    ["grep -e a -e b", "Keeps lines that match `a` or `b`."], ["egrep 'a|b'", "Keeps lines that match `a|b`."],
    ["sed 's/a/b/'", "Replaces the first `a` in each line with `b`."], ["sed 's/a/b/g'", "Replaces every `a` with `b`."], ["sed 's/^x //'", "Removes `^x ` from each line."], ["sed 's|/a|/b|'", "Replaces the first `/a` in each line with `/b`."],
    ["sed '/^srv/s/a/b/' f", "On lines that match `^srv`, replaces the first `a` with `b`."], ["sed '/^$/d'", "Removes blank lines."], ["sed '/x/d'", "Removes lines that match `x`."], ["sed 2d", "Removes line 2."], ["sed -n 2,3p", "Keeps only lines 2,3."],
    ["sed -e 1d -e 's/a/b/'", "Edits the lines with a small sed program."], ["sed 'N;s/\\n/ /'", "Edits the lines with a small sed program."],
    ["awk '{print $1}'", "Keeps word 1 of each line."], ["awk '{print $3, $2}'", "Keeps words 3, 2 of each line."], ["awk -F, '{print $3}'", "Splits each line at every comma and keeps part 3."], ["awk '!seen[$0]++'", "Removes repeated lines and keeps the order."],
    ["awk -F, '$3 > 100 {print $1}' f", "Splits each line at every comma. Where part 3 is more than 100, keeps part 1."], ["awk -F, '$3 > 300' f", "Splits each line at every comma. Keeps lines where part 3 is more than 300."],
    ["awk '{ total += $1 } END { print total }'", "Adds up word 1 of every line."], ["awk '{print $NF}'", "Runs a small awk program on each line."], ["awk 'NR>1'", "Runs a small awk program on each line."],
    ["tr 'A-Z' 'a-z'", "Changes capital letters to small letters."], ["tr -d '\\r'", "Deletes Windows line endings."], ["tr -s ' '", "Squeezes repeated spaces into one."], ["tr , ';'", "Changes commas to `;`."],
    ["tr -cs 'A-Za-z' '\\n'", "Changes everything except letters to line breaks, and squeezes repeats into one."], ["tr -dc '0-9'", "Deletes everything except digits."],
    ["wc -l", "Counts lines."], ["wc", "Counts lines, words and bytes."], ["wc -w", "Counts words."], ["yes", "Prints `y` again and again, without end."], ["tee out", "Saves a copy in `out` and passes every line on."],
    ["jq -r '.a' f", "Reads JSON and picks out `.a`."], ["made-up x", undefined], ["constructor x", undefined], ["sort $flags", "Puts the lines in order."], ["grep $x f", "Keeps lines that match a pattern."],
  ])("%s: %s", (source, sentence) => expect(describeStep(parse(source)[0]!)).toBe(sentence));
});

test.each([...new Set([...Object.keys(coverage), ...differences.map((d) => d.command)])])("%s has a sentence", (command) =>
  expect(describeStep(parse(command)[0]!)).toMatch(/^[A-Z`].*\.$/));

describe("which sample texts a pipeline needs", () => {
  test.each([
    ["cat a | sort", ["a"], false], ["sort | uniq", [], true], ["grep -f p f | sort", ["p", "f"], false], ["cat - f", ["f"], true], ["seq 3 | sort", [], false], ["sort | join - b", ["b"], true],
    ["jq -r '.x' data.json | sort", ["data.json"], false], ["jq --arg n 1 '.x' data.json", ["data.json"], false], ["jq .x", [], true], ["cat a a | cat a", ["a"], false], ["cat *.log", [], false], ["rm -rf old.log", ["old.log"], false], ["sed -i s/a/b/ f", ["f"], false], ["sort f | tee copy", ["f"], false], ["tee copy", [], true], ["cp a b", ["a"], false], ["mkdir d", [], false], ["sort -o f f", ["f"], false], ["find . | sort", [], false], ["tr a b < f", ["f"], false],
  ])("%s", (source, files, stdin) => expect(inputsOf(parse(source))).toEqual({ files, stdin }));
});

describe("following a line", () => {
  // log -> cut -> sort -> uniq -c
  const chain = [links([[0], [1], [2]]), links([[1], [0], [2]]), links([[0], [1, 2]])];
  test("goes back to every line that made it", () => expect(trace(chain, 3, 1)).toEqual([[0, 2], [0, 2], [1, 2], [1]]));
  test("goes forward to every line it became part of", () => expect(trace(chain, 0, 0)).toEqual([[0], [0], [1], [1]]));
  test("goes both ways from the middle", () => expect(trace(chain, 1, 1)).toEqual([[1], [1], [0], [0]]));
  test("stops where the line is dropped", () => expect(trace([links([[1]], [0]), links([[0]])], 0, 0)).toEqual([[0], [], []]));
  test("stops at a step without links", () => expect(trace([chain[0]!, none, chain[2]!], 1, 0)).toEqual([[0], [0], null, null]));
  test("a step that reads its own file is not linked to the step before", () => expect(trace([links([[0]], [], "reorder", "f")], 1, 0)).toEqual([null, [0]]));
});

describe("what happened to each line", () => {
  test("changed, kept, moved and merged", () => {
    expect(lineStates(links([[0], [2]], [1]), ["a", "b", "c"], ["a", "C"])).toEqual(["kept", "changed"]);
    expect(lineStates(links([[1], [0], [2]], [], "reorder"), ["b", "a", "c"], ["a", "b", "c"])).toEqual(["moved", "moved", "kept"]);
    expect(lineStates(links([[0, 1], [2]], [], "group"), ["a", "a", "b"], ["      2 a", "      1 b"])).toEqual(["merged", "changed"]);
  });
  test("lines without links have no state", () => expect(lineStates(none, ["a"], ["1"])).toEqual([undefined]));
  test("the summary counts them in words", () => {
    expect(summary(["kept", "changed", "changed"], 2)).toEqual([["dropped", 2], ["changed", 2], ["kept", 1]]);
    expect(summary([undefined], 0)).toEqual([]);
  });
  test("finds the characters that are new", () => {
    expect(changedPart("server http://x", "server https://x")).toEqual([11, 12]);
    expect(changedPart("abc def", "abc")).toBeNull();
    expect(changedPart("abc", "xyz")).toBeNull();
    expect(changedPart("a🙂b", "a🙃b")).toEqual([1, 3]);
    expect(changedPart("pear", "      1 pear")).toEqual([6, 7]); // spaces around it are not worth marking
    expect(changedPart("a", "  a")).toBeNull();
  });
});

describe("where did it go?", () => {
  const columns = [["GET /a", "GET /b", "x"], ["/a", "/b"], ["/b"]];
  test("counts the text in every step and names the one that lost it", () => {
    expect(search(columns, "/A")).toEqual({ counts: [1, 1, 0], lostAt: 2 });
    expect(search(columns, "/b")).toEqual({ counts: [1, 1, 1], lostAt: null });
    expect(search(columns, "nope")).toEqual({ counts: [0, 0, 0], lostAt: null });
  });
  test("text that comes back later is not lost", () => expect(search([["a"], ["b"], ["a"]], "a").lostAt).toBeNull());
});

test.each([["not-confirmed", "Rewritten: lines cannot be followed through this step."], ["too-large", "More than 1,000 lines go in. That is too many to follow through this step."], ["too-slow", "This step is too slow to follow lines through."], ["changes-files", "Lines are not followed through a step that can change files."], ["failed", undefined], ["no-input", undefined], ["stopped", undefined]] as const)(
  "says why lines cannot be followed: %s", (reason, sentence) => expect(whyNoLinks(reason)).toBe(sentence));

test("shows characters that cannot be seen", () => {
  expect(visible("")).toBe("(empty line)");
  expect(visible("   ")).toBe("(3 spaces)");
  expect(visible("a\tb\r")).toBe("a\tb␍");
  expect(visible("\0\x1b[1m")).toBe("␀␛[1m");
});
