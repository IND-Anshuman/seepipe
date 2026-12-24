import { describe, expect, test } from "vitest";
import { parsePipeline } from "../src/parser/parse.ts";
import { parser } from "./helpers.ts";

const parse = (source: string) => parsePipeline(parser, source);
function sources(source: string) {
  const r = parse(source);
  if (!r.ok) throw new Error(r.problem.message);
  // Each span must point at exactly the text of its step.
  for (const s of r.steps) expect(source.slice(...s.span)).toBe(s.source);
  return r.steps.map((s) => s.source);
}
/** The characters the message points at. */
function refused(source: string) {
  const r = parse(source);
  if (r.ok) throw new Error(`not refused: ${source}`);
  return source.slice(...r.problem.span);
}

describe("splitting a pipeline into steps", () => {
  test("splits at each pipe and keeps the exact text", () => {
    expect(sources("cat access.log | cut -d' ' -f1 |sort|uniq -c")).toEqual(["cat access.log", "cut -d' ' -f1", "sort", "uniq -c"]);
  });
  test("a single command is one step", () => expect(sources("wc -l")).toEqual(["wc -l"]));
  test.each([["grep 'a|b' f"], ['grep "a|b" f'], ["grep a\\|b f"], ["awk '{print $1 || $2}'"]])("does not split inside %s", (s) =>
    expect(sources(s)).toEqual([s]));
  test("positions are right after emoji and Hindi", () =>
    expect(sources("echo '🙂 नमस्ते' | grep 'é|b' | wc -l")).toEqual(["echo '🙂 नमस्ते'", "grep 'é|b'", "wc -l"]));
  test("accepts variables before a command and input from a file", () =>
    expect(sources("LC_ALL=C sort < names.txt | uniq")).toEqual(["LC_ALL=C sort < names.txt", "uniq"]));
  test("accepts a pipeline over several lines, and a comment at the end", () =>
    expect(sources("sort f |\n  uniq \\\n  -c # count\n")).toEqual(["sort f", "uniq \\\n  -c"]));
  test.each([["echo $'a\\tb'"], ['echo $"hi"'], ['echo "a $x ${y} \\$ $((1 + x))"'], ["echo ${#x} ${x%.*} ${x/a/b} ${x:-none}"], ["ls *.txt a?b [ab]*"], ["echo ~/x a{1..3}b {c,d}"], ["echo a\\ b"], ["$tool x"], ["cat -"]])(
    "accepts %s", (s) => expect(sources(s)).toEqual([s]));
  test("knows the command name, not the variable before it", () => {
    const r = parse("LC_ALL=C sort f | 'uniq' -c");
    expect(r.ok && r.steps.map((s) => s.command)).toEqual(["sort", "uniq"]);
  });
});

describe("refusing what seepipe cannot show", () => {
  test.each([
    ["sort a && sort b", "&&"], ["sort a || sort b", "||"], ["sort a; sort b", ";"], ["sort a\nsort b", "\n"], ["sort a &", "&"],
    ["sort a |& uniq", "|&"], ["sort a > b", "> b"], ["sort a >> b | wc", ">> b"], ["grep x f 2>/dev/null | wc", "2>/dev/null"], ["sort a 2>&1 | wc", "2>&1"],
    ["cat <<< word", "<<< word"], ["cat << E\nx\nE", "<< E"],
    ["ls | while read x; do echo $x; done", "while read x; do echo $x; done"], ["for x in a; do echo $x; done", "for x in a; do echo $x; done"],
    ["if true; then ls; fi", "if true; then ls; fi"], ["f() { ls; }", "f() { ls; }"], ["(ls | wc)", "(ls | wc)"], ["{ ls; } | wc", "{ ls; }"],
    ["echo $(date) | cat", "$(date)"], ["echo `date`", "`date`"], ['echo "on $(date)"', "$(date)"], ["diff <(ls) f", "<(ls)"], ["[[ a == b ]]", "[[ a == b ]]"],
    ["echo ${x:-$(date)}", "$(date)"], ["case x in x) ls;; esac", "case x in x) ls;; esac"], ["((1 + 1))", "((1 + 1))"], ["a=(1 2) sort f", "(1 2)"], ["sort f 3< g", "3< g"],
    ["! grep x f", "!"], ["time sort f", "time"], ["A=1 | sort", "A=1"],
    ["echo '🙂' && ls", "&&"], ["echo 'a && b' && ls", "&&"],
  ])("refuses %j and points at %j", (source, at) => expect(refused(source)).toBe(at));

  test("says what to do instead", () => {
    const r = parse("sort a > b");
    expect(!r.ok && r.problem.message).toMatch(/file/i);
    expect(!r.ok && r.problem.hint).toMatch(/remove/i);
  });
  test.each([[""], ["   \n"], ["# only a comment"]])("asks for a command when given %j", (s) => {
    const r = parse(s);
    expect(!r.ok && r.problem.message).toMatch(/type or paste/i);
  });
  test.each([["echo 'abc | sort"], ['echo "abc'], ["sort |"]])("says %j is unfinished", (s) => {
    const r = parse(s);
    expect(!r.ok && r.problem.incomplete).toBe(true);
  });
  test("explains a stray pipe", () => expect(refused("sort | | uniq")).toBe("|"));
  test("refuses very long commands before parsing them", () => {
    const r = parse("a".repeat(10_001));
    expect(!r.ok && r.problem.message).toMatch(/10,000/);
  });
});

test.each([["sort f", ["f"]], ["sort < f", ["f"]], ["sort", []], ["cat - f", ["-", "f"]], ["grep log log", ["log"]], ["cat $x", [null]]])("%s reads the files %j", (source, reads) => {
  const r = parse(source);
  expect(r.ok && r.steps[0]!.reads).toEqual(reads);
});
test("each step has its own files", () => {
  const r = parse("sort f | cat - g");
  expect(r.ok && r.steps.map((s) => s.reads)).toEqual([["f"], ["-", "g"]]);
});

test.each([["rm f", ["f"]], ["tee a b", ["a", "b"]], ["sort f", []]])("%s writes the files %j", (source, writes) => {
  const r = parse(source);
  expect(r.ok && r.steps[0]!.writes).toEqual(writes);
});

describe("safety labels", () => {
  test.each([
    ["grep x f", "reads"], ["sort -o out f", "changes-files"], ["tee out", "changes-files"], ["sed -i s/a/b/ f", "changes-files"],
    ["find . -delete", "changes-files"], ["find . -exec rm {} ';'", "changes-files"], ["rm -rf build", "changes-files"], ["curl example.com", "network"],
    ["made-up-tool f", "unknown"], ["sh", "unknown"], ["awk '{print > \"f\"}'", "unknown"], ["sed s/a/b/ f", "reads"],
  ])("%s: %s", (source, label) => {
    const r = parse(source);
    expect(r.ok && r.steps[0]!.safety).toBe(label);
  });
  test("each step gets its own label", () => {
    const r = parse("cat 'नमस्ते' | tee out | wc -l");
    expect(r.ok && r.steps.map((s) => s.safety)).toEqual(["reads", "changes-files", "reads"]);
  });
});

test.each([["date", true], ["shuf f", true], ["echo $RANDOM", true], ['echo "$SECONDS s"', true], ["sort -R f", true], ["awk 'BEGIN{srand(); print rand()}'", true], ["echo RANDOM", false], ["sort f", false]])(
  "%s: different on every run: %s", (source, varies) => {
    const r = parse(source);
    expect(r.ok && r.steps[0]!.varies).toBe(varies);
  });
