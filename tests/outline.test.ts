import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { planOf } from "../src/live/plan.ts";
import { byteToString } from "../src/parser/positions.ts";
import { MAX_SCRIPT } from "../src/script/find.ts";
import { outlineOf, type Group, type Node } from "../src/script/outline.ts";
import { examples } from "../src/ui/samples.ts";
import { parser } from "./helpers.ts";

/** A tree as text, so that a test can show all of it in one line. */
const short = (nodes: Node[]): string => nodes.map(one).join("; ");
function one(node: Node): string {
  const inner = node.inner.map((i) => ` ${i.when}[${short(i.nodes)}]`).join("");
  const body = node.kind === "simple" ? node.source + inner
    : node.kind === "pipeline" ? node.steps.map(one).join(" | ") + inner
    : "parts" in node ? `${node.kind}(${node.title})${inner}${node.parts.map((p) => `{${p.label ? `${p.label}: ` : ""}${short(p.nodes)}}`).join("")}`
    : `${node.kind}(${node.source})${inner}`;
  return `${node.before === "and" ? "&& " : node.before === "or" ? "|| " : ""}${node.negated ? `!(${body})` : body}${node.background ? " &" : ""}`;
}
/** Every node, at every depth. */
const all = (nodes: Node[]): Node[] =>
  nodes.flatMap((n) => [n, ...all(n.inner.flatMap((i) => i.nodes)), ...all(n.kind === "pipeline" ? n.steps : "parts" in n ? n.parts.flatMap((p) => p.nodes) : [])]);

const TREES = [
  ["a; b\nc", "a; b; c"],
  ["a && b || c", "a; && b; || c"],
  ["a && b &", "a &; && b &"],
  ["! a | b && c", "!(a | b); && c"],
  ["time ls", "ls"],
  ["for f in *.log; do mv $f x; done", "loop(for f in *.log){mv $f x}"],
  ["while read l; do echo $l; done < in", "loop(while read l){Checks each time: read l}{Then: echo $l}"],
  ["for ((i=0;i<3;i++)); do ls; done", "loop(for ((i=0;i<3;i++))){ls}"],
  ["if a; then b; elif c; then d; else e; fi", "condition(if a){Checks: a}{If that worked: b}{Otherwise checks: c}{If that worked: d}{Otherwise: e}"],
  ["case $a in x|y) b;; *) c;; esac", "condition(case $a in){If it matches `x|y`: b}{If it matches `*`: c}"],
  ['case $a in "x y") b;; $(c)) ;; esac', 'condition(case $a in) first[c]{If it matches `"x y"`: b}{If it matches `$(c)`: }'],
  ["until a; do b; done", "loop(until a){Checks each time: a}{If that failed: b}"],
  ["{ ((i++)); a; }", "group(){sum(((i++))); a}"],
  ["f() { a; b; }; f x", "function(f){a; b}; f x"],
  ["(a; b) | c", "group(){a; b} | c"],
  ['echo "$(a | b)" $(c)', 'echo "$(a | b)" $(c) first[a | b] first[c]'],
  ["for f in $(ls); do a; done", "loop(for f in $(ls)) first[ls]{a}"],
  ["X=${y:-$(ls)}", "X=${y:-$(ls)} first[ls]"],
  ["diff <(a) b", "diff <(a) b also[a]"],
  ["cat <<E\n$(a)\nE\nb", "cat <<E first[a]; b"],
  ["cat <<'E'\nrm -rf /\nE", "cat <<'E'"],
  ["python -c 'import os; os.remove(1)'", "python -c 'import os; os.remove(1)'"],
];
test.each(TREES)("%j", (source, tree) => expect(short(outlineOf(parser, source)!)).toBe(tree));
test("a command that cannot be read", () => {
  expect(outlineOf(parser, "for x in a; do b")).toBeUndefined();
  expect(outlineOf(parser, "a;".repeat(MAX_SCRIPT))).toBeUndefined();
  expect(outlineOf(parser, "# only a note")).toEqual([]);
});
test("a loop or a group that writes has the mark itself", () => {
  const effects = (s: string) => (outlineOf(parser, s)![0] as Group).effects;
  expect(effects("for f in *; do ls; done > out.txt")).toEqual({ marks: ["changes"], files: ["out.txt"] });
  expect(effects("(ls) >> log")).toEqual({ marks: ["changes"], files: ["log"] });
  expect(effects("(ls) > /dev/null; ls > x")).toEqual({ marks: [], files: [] });
});

const folder = new URL("./ai-commands/", import.meta.url);
const sources = [...readdirSync(folder).map((f) => readFileSync(new URL(f, folder), "utf8")), ...TREES.map(([s]) => s!), ...[...examples.values()].map((e) => e.command)];
test("nothing is lost", () => {
  for (const source of sources) {
    const { json } = parser.parse(source, { outline: true }), at = byteToString(source);
    const simples = all(outlineOf(parser, source)!).flatMap((n) => (n.kind === "simple" ? [n.span[0]] : []));
    const rows = json.ok ? json.rows.filter((r) => r.kind === "simple").map((r) => at(r.span)[0]) : [];
    expect([source, simples.sort((a, b) => a - b)]).toEqual([source, rows.sort((a, b) => a - b)]);
  }
});
test("the same pipelines as planOf", () => {
  for (const source of sources) {
    const pipes = all(outlineOf(parser, source)!).flatMap((n) => (n.kind === "pipeline" ? [n] : [])).sort((a, b) => a.index - b.index);
    expect([source, pipes.map((p) => p.index), pipes.map((p) => p.source)]).toEqual([source, pipes.map((_, i) => i), planOf(parser, source).pipelines.map((p) => p.source)]);
  }
});
test("a very long command is still quick", () => {
  const source = "for f in a b; do cat $f | sort; done\n".repeat(2500), start = performance.now();
  expect(outlineOf(parser, source)).toHaveLength(2500);
  expect(performance.now() - start).toBeLessThan(5000);
});
