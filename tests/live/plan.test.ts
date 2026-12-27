import { describe, expect, test } from "vitest";
import { planOf, positionsIn } from "../../src/live/plan.ts";
import { parser } from "../helpers.ts";

/** The line that Claude Code starts, with the agent's command quoted inside it. */
export const startLine = (command: string, quote = `'\\''`) => `source /home/me/.claude/shell-snapshots/snapshot-bash-1.sh 2>/dev/null || true && { eval '${command.replaceAll("'", quote)}' < /dev/null; } && pwd -P`;
const steps = (command: string) => planOf(parser, command).pipelines.map((p) => p.inputs);

describe("where the lines are saved", () => {
  test("every step after the first one has a number, in the order of the text", () => {
    expect(steps("a | b | c; d | e")).toEqual([[undefined, 1, 2], [undefined, 3]]);
    expect(steps("echo hello")).toEqual([]);
  });
  test("a pipeline inside a step gets its own numbers", () => {
    const { pipelines, starts } = planOf(parser, "a | while read x; do b | c; done | d");
    expect(pipelines.map((p) => [p.source, p.inputs])).toEqual([["a | while read x; do b | c; done | d", [undefined, 1, 3]], ["b | c", [undefined, 2]]]);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });
  test("equal steps are told apart", () => expect(planOf(parser, "sort | sort | sort").starts).toEqual([7, 14]));
});

describe("positions for the wrapper", () => {
  const cut = (line: string) => {
    const found = positionsIn(parser, line);
    if (!("at" in found)) return found.why;
    const bytes = Buffer.from(line);
    return found.at.map((p) => bytes.subarray(p, p + 6).toString());
  };
  test("they are counted in bytes, in the whole line", () => {
    expect(cut(startLine("echo é日 | sort | uniq"))).toEqual(["sort |", "uniq' "]);
  });
  test.each([`'\\''`, `'"'"'`])("quotes in the command, written as %s", (quote) => {
    const found = positionsIn(parser, startLine("echo \"it's\" | tr 'a' 'b' | cat", quote));
    expect(found).toMatchObject({ command: "echo \"it's\" | tr 'a' 'b' | cat" });
    expect("at" in found && found.at).toHaveLength(2);
  });
  test("a step that starts with a quote is cut before that quote", () => {
    const line = startLine("echo a | 'sort'"), found = positionsIn(parser, line);
    expect("at" in found && line.slice(0, found.at[0])).toMatch(/echo a \| $/);
  });
  test.each([
    ["echo hello", "no pipeline"],
    ["a | b; echo ${PIPESTATUS[0]}", "left alone"],
    ["set -x; a | b", "left alone"],
    ["set -euxo pipefail; a | b", "left alone"],
    ["ps aux | grep node", "left alone"],
    ["echo $P | docker login --password-stdin", "left alone"],
    ["a | b; jobs", "left alone"],
    ["a | (b", "no pipeline"],
  ])("%s is not changed", (command, why) => expect(cut(startLine(command))).toBe(why));
  test("`docker ps` is not `ps`", () => expect(cut(startLine("docker ps | cat"))).toHaveLength(1));
  test("other programs of Claude Code are not changed", () => {
    expect(cut("npx -y some-tool | cat")).toBe("not a command of the agent");
    expect(cut("source /x/shell-snapshots/a.sh; echo a | cat")).toBe("not a command of the agent");
    expect(cut(`${startLine("a | b")}; eval 'c | d'`)).toBe("not a command of the agent");
  });
});
