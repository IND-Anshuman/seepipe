import type { Classification, Classified, OutlineRow, Psh } from "../../engine/psh/psh.mjs";
import { readStep } from "../parser/parse.ts";
import { byteToString } from "../parser/positions.ts";
import type { Span, Step } from "../parser/types.ts";
import { code } from "../view/describe.ts";
import { effectsOf, NO_EFFECTS, type Effects } from "../view/effects.ts";
import { MAX_SCRIPT } from "./find.ts";

interface Base {
  source: string;
  span: Span;
  /** && or || in front of it. */
  before?: "and" | "or";
  /** Every part of `a && b &` has it. */
  background?: true;
  /** ! */
  negated?: true;
  /** What $(…) and <(…) in its own words run. */
  inner: Inner[];
}
/** first: $(…) and backticks. also: <(…) and >(…). */
export interface Inner { when: "first" | "also"; nodes: Node[] }
export interface Simple extends Base { kind: "simple"; ownFunction: boolean }
export interface Pipe extends Base { kind: "pipeline"; index: number; steps: Node[] }
export interface Group extends Base { kind: "loop" | "condition" | "function" | "group"; title: string; effects: Effects; parts: Part[] }
export interface Part { label?: string; nodes: Node[] }
/** [[ … ]], (( … )), and what seepipe does not know. */
export interface Other extends Base { kind: "test" | "sum" | "other" }
export type Node = Simple | Pipe | Group | Other;

const GROUPS: Record<string, Group["kind"]> = {
  for: "loop", while: "loop", until: "loop", select: "loop", arith_for: "loop", if: "condition", case: "condition", function: "function", subshell: "group", brace: "group",
};
const OTHERS: Record<string, Other["kind"]> = { cond: "test", arith: "sum" };
const SUBSTITUTIONS: Record<string, Inner["when"]> = { cmd_subst: "first", backtick: "first", proc_subst: "also" };
/** The roles of the commands of a loop, a condition or a function. The commands of a group have no role. */
const PARTS = new Set(["if", "then", "elif", "else", "while", "until", "do", "body"]);
const NO_COMMANDS = new Set(["word", "lit", "escaped", "single", "double", "ansi_c", "param", "assign", "brace_seq", "redirect", ...Object.keys(SUBSTITUTIONS)]);
const isCommand = ({ role, kind }: OutlineRow) => PARTS.has(role) || (role === "" && !NO_COMMANDS.has(kind));
const LABELS: Record<string, string> = { if: "Checks", then: "If that worked", elif: "Otherwise checks", else: "Otherwise", while: "Checks each time", until: "Checks each time" };
/** `until` runs its body when the check failed. */
const DO: Record<string, string> = { while: "Then", until: "If that failed" };
const CONNECTORS: Record<string, "and" | "or"> = { "&&": "and", "||": "or" };
/** `done > f` writes without a command, so the loop or group gets the mark. */
const WRITES: Classified = { span: [0, 0], parent: null, source: null, via: "", name: null, categories: ["mutate"], words: [] };

type Wrap = Pick<Base, "before" | "background" | "negated">;

/** undefined when the command cannot be read or is longer than MAX_SCRIPT. Runs nothing. */
export function outlineOf(parser: Psh, source: string): Node[] | undefined {
  if (source.length > MAX_SCRIPT) return undefined;
  const { json } = parser.parse(source, { outline: true });
  if (!json.ok) return undefined;
  const { rows } = json, at = byteToString(source), { commands, writes } = parser.classify(source).json;
  const children: number[][] = rows.map(() => []), top: number[] = [], open: number[] = [], pipes = new Map<number, number>();
  rows.forEach((row, i) => {
    open.length = row.depth;
    (row.depth ? children[open[row.depth - 1]!]! : top).push(i);
    open.push(i);
    // Counted as findPipelines counts them, so that saved lines go to the same pipeline.
    if (row.kind === "pipeline" && row.info.includes("|")) pipes.set(i, pipes.size);
  });
  const functions = new Set(rows.flatMap((r) => (r.kind === "function" ? [r.info] : [])));
  const calls = new Set(commands.flatMap((c) => (c.source === null && functions.has(c.words[0]?.value ?? "") ? [c.span[0]] : [])));

  const search = (i: number, inner: Inner[]): void => {
    const when = SUBSTITUTIONS[rows[i]!.kind];
    if (when) inner.push({ when, nodes: children[i]!.flatMap((c) => read(c, {})) });
    else for (const c of children[i]!) search(c, inner);
  };
  const read = (i: number, wrap: Wrap): Node[] => {
    const row = rows[i]!, list = children[i]!, span = at(row.span), inner: Inner[] = [];
    if (row.kind === "and_or") {
      const ops = row.info.split(" ");
      return list.flatMap((c, k) => read(c, { ...wrap, before: k ? CONNECTORS[ops[k - 1]!] : wrap.before, background: ops.at(-1) === "&" ? true : wrap.background }));
    }
    if (row.kind === "pipeline" && row.info.split(" ").includes("!")) wrap = { ...wrap, negated: true };
    if (row.kind === "pipeline" && !pipes.has(i)) return list.flatMap((c) => read(c, wrap));
    const base = { source: source.slice(...span), span, ...wrap, inner };
    if (row.kind === "pipeline") return [{ ...base, kind: "pipeline", index: pipes.get(i)!, steps: list.flatMap((c) => read(c, {})) }];
    const other = OTHERS[row.kind];
    if (row.kind === "simple" || other) {
      for (const c of list) search(c, inner);
      if (other) return [{ ...base, kind: other }];
      return [{ ...base, kind: "simple", ownFunction: calls.has(row.span[0]) }];
    }

    const parts: Part[] = [], written: Classification["writes"] = [];
    let role: string | undefined;
    const body = row.kind === "function" && rows[list[0]!]?.kind === "brace" ? children[list[0]!]! : list;
    for (const c of body) {
      const child = rows[c]!;
      if (child.kind === "item") {
        const pattern = children[c]!.filter((p) => rows[p]!.role !== "body"), text = source.slice(at(rows[pattern[0]!]!.span)[0], at(rows[pattern.at(-1)!]!.span)[1]);
        for (const p of pattern) search(p, inner);
        parts.push({ label: `If it matches ${code(text)}`, nodes: children[c]!.slice(pattern.length).flatMap((n) => read(n, {})) });
      } else if (row.kind !== "case" && isCommand(child)) {
        if (child.role !== role) parts.push({ label: child.role === "do" ? DO[row.kind] : LABELS[child.role], nodes: [] });
        role = child.role;
        parts.at(-1)!.nodes.push(...read(c, {}));
      } else {
        search(c, inner);
        if (child.kind === "redirect") written.push(...writes.filter((w) => w.command === null && w.span[0] >= child.span[0] && w.span[1] <= child.span[1]));
      }
    }
    const kind = GROUPS[row.kind] ?? (parts.length ? "group" : undefined);
    if (!kind) return [{ ...base, kind: "other" }];
    const end = list.map((c) => rows[c]!).find((r) => r.role === "do" || r.role === "then" || r.kind === "item");
    const title = row.kind === "function" ? row.info : row.kind === "subshell" || row.kind === "brace" ? ""
      : source.slice(span[0], end ? at(end.span)[0] : span[1]).replace(/[\s;]*\b(?:do|then)?\s*$/, "").split("\n")[0]!;
    return [{ ...base, kind, title, effects: written.length ? effectsOf([WRITES], written) : NO_EFFECTS, parts }];
  };
  return top.flatMap((i) => read(i, {}));
}

/** A call of the command's own function has no marks: they are on the commands inside the function. */
export function stepOf(parser: Psh, node: Simple): Step {
  const step = readStep(parser, node.source)!;
  return node.ownFunction ? { ...step, ownFunction: true, effects: { ...step.effects, marks: step.effects.marks.filter((m) => m !== "unknown") } } : step;
}

/** All nodes, at every depth. */
export const nodesIn = (nodes: Node[]): Node[] =>
  nodes.flatMap((n) => [n, ...nodesIn([...n.inner.flatMap((i) => i.nodes), ...(n.kind === "pipeline" ? n.steps : "parts" in n ? n.parts.flatMap((p) => p.nodes) : [])])]);

/** Simple commands and others, at every depth. */
export const rowsIn = (nodes: Node[]): number => nodesIn(nodes).filter((n) => n.kind !== "pipeline" && !("parts" in n)).length;
