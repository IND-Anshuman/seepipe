import { Fragment, type VNode } from "preact";
import { useMemo, useState } from "preact/hooks";
import type { Psh } from "../../engine/psh/psh.mjs";
import type { Step } from "../parser/types.ts";
import { rowsIn, stepOf, type Group, type Node, type Other, type Pipe } from "../script/outline.ts";
import { NO_EFFECTS, type Effects } from "../view/effects.ts";
import { visible } from "../view/visible.ts";
import { Explanation } from "./Explanation.tsx";
import { Marks } from "./Marks.tsx";
import { Sentence } from "./Sentence.tsx";

const ROWS = 60;
/** They take one quiet line, unless they change something, such as `echo x > config`. */
const SMALL = new Set(["cd", "pushd", "popd", "echo", "printf", "pwd", "true", "false", ":", "set", "export"]);
const BEFORE = { and: "only if that worked", or: "only if that failed" };
const GROUPS: Record<Exclude<Group["kind"], "function">, string> = { loop: "Loop", condition: "Condition", group: "Group" };
const OTHERS: Record<Other["kind"], string> = { test: "Checks whether something is true.", sum: "Calculates with numbers.", other: "seepipe cannot explain this part." };
const UNKNOWN: Effects = { marks: ["unknown"], files: [] };

const inside = (n: Node): Node[] => [...n.inner.flatMap((i) => i.nodes), ...(n.kind === "pipeline" ? n.steps : "parts" in n ? n.parts.flatMap((p) => p.nodes) : [])];
const all = (nodes: Node[]): Node[] => nodes.flatMap((n) => [n, ...all(inside(n))]);

interface Props {
  parser: Psh;
  nodes: Node[];
  /** Draws the columns of the pipeline with this number, or undefined when it has no saved lines. */
  columns(index: number, steps: (Step | undefined)[]): VNode | undefined;
}

/** Every part of a command, in the order in which it was written. */
export function WholeCommand({ parser, nodes, columns }: Props) {
  const [limit, setLimit] = useState(ROWS);
  // Only what is on show is read, and only once, so that new lines do not read it again.
  const { end, shown, steps, pipes, count } = useMemo(() => {
    let end = 0, rows = 0;
    while (end < nodes.length && rows < limit) rows += rowsIn([nodes[end++]!]);
    const shown = all(nodes.slice(0, end)), steps = new Map<Node, Step>(), pipes = new Map<Node, (Step | undefined)[]>();
    for (const n of shown) if (n.kind === "simple") steps.set(n, stepOf(parser, n));
    for (const n of shown) if (n.kind === "pipeline") pipes.set(n, n.steps.map((s) => steps.get(s)));
    return { end, shown, steps, pipes, count: all(nodes).filter((n) => n.kind === "pipeline").length };
  }, [parser, nodes, limit]);

  const whole = nodes.length === 1 ? nodes[0] : undefined;
  const effects = (n: Node) => (n.kind === "simple" ? steps.get(n)!.effects : "effects" in n ? n.effects : n.kind === "other" ? UNKNOWN : NO_EFFECTS);
  const small = (n: Node) => {
    const step = steps.get(n);
    return !!step && !step.effects.marks.length && (SMALL.has(step.command) || !!step.sets?.length);
  };
  const list = (items: Node[], kind = "tree") => <ol class={kind}>{items.map((n, i) => <li key={i} class={small(n) ? "small" : undefined}>{one(n)}</li>)}</ol>;
  const substitutions = (n: Node) => n.inner.map((inner, i) => <Fragment key={i}><p class="place">{inner.when === "first" ? "First runs:" : "Also runs:"}</p>{list(inner.nodes)}</Fragment>);
  const pipeline = (n: Pipe) => {
    const drawn = columns(n.index, pipes.get(n)!);
    if (!drawn) return list(n.steps, "steps");
    return <>{drawn}{n.steps.map((s, i) => (s.kind !== "simple" || s.inner.length > 0) && <Fragment key={i}><p class="place">Inside step {i + 1}:</p>{s.kind === "simple" ? substitutions(s) : list([s])}</Fragment>)}</>;
  };
  const one = (n: Node) => {
    const words = [n.before && BEFORE[n.before], n.background && "in the background", n.negated && "counts as worked if it fails"].filter(Boolean).join(", "), marks = effects(n);
    return (
      <>
        {words && <p class="place">{words}:</p>}
        {n.kind === "simple" ? <><code>{visible(n.source)}</code> <Explanation step={steps.get(n)!} /></>
          : n.kind === "pipeline" ? n !== whole && <h3>{count > 1 ? `Pipeline ${n.index + 1} of ${count}` : "Pipeline"}</h3>
          : "parts" in n ? <h3>{n.kind === "function" ? <>Function <code>{visible(n.title)}</code>: runs only when it is called.</> : <>{GROUPS[n.kind]}{n.title && <>: <code>{visible(n.title)}</code></>}</>}</h3>
          : <><code>{visible(n.source)}</code> <p>{OTHERS[n.kind]}</p></>}
        {marks.marks.length > 0 && <p class="marks"><Marks effects={marks} /></p>}
        {"parts" in n && n.parts.map((p, i) => <Fragment key={i}>{p.label && <p class="place"><Sentence text={`${p.label}:`} /></p>}{list(p.nodes)}</Fragment>)}
        {n.kind === "pipeline" && pipeline(n)}
        {substitutions(n)}
      </>
    );
  };

  return (
    <>
      {list(nodes.slice(0, end))}
      {end < nodes.length && <button type="button" onClick={() => setLimit(limit + ROWS)}>Show {Math.min(ROWS, rowsIn(nodes.slice(end)))} more</button>}
      {shown.some((n) => effects(n).marks.length > 0) && <p class="note">The marks come from the text of the command. A program can do more than its name says.</p>}
    </>
  );
}
