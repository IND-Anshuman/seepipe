import { memo } from "preact/compat";
import { useMemo, useState } from "preact/hooks";
import coverageData from "../data/coverage.json" with { type: "json" };
import differenceData from "../data/differences.json" with { type: "json" };
import { checkStep, type CheckState, type Difference } from "../parser/check.ts";
import { optionsOf } from "../parser/options.ts";
import type { Safety } from "../parser/types.ts";
import { changedPart, summary, whyNoLinks } from "../view/changes.ts";
import { contains } from "../view/search.ts";
import { visible } from "../view/visible.ts";
import type { Selection } from "./FollowedPath.tsx";
import { Explanation } from "./Explanation.tsx";
import { Sentence } from "./Sentence.tsx";
import type { Column } from "./session.ts";

const PAGE = 200;
const differences = differenceData as Difference[];
const SIGNS = { dropped: "✕", changed: "~", moved: "↕", merged: "⊕", kept: "=" };
const CHECKS: Record<CheckState, string> = { checked: "✓ Same as GNU", "options-only": "◐ Partly tested", unchecked: "? Not tested", "known-difference": "≠ Can differ" };
const SAFETY: Record<Safety, string> = { reads: "Only reads", "changes-files": "⚠ Changes files", network: "⚠ Uses the network", unknown: "⚠ Effect unknown" };

interface Props {
  column: Column;
  index: number;
  linesIn: number | undefined;
  before: string[] | undefined;
  dropped: number[] | undefined;
  marked: number[] | undefined;
  followed: boolean;
  found: number | undefined;
  lost: boolean;
  wanted: string;
  onSelect(selection: Selection): void;
  /** Without it, steps cannot be left out. */
  onSkip: ((index: number) => void) | undefined;
}

export const ColumnView = memo(function ColumnView({ column, index, linesIn, before, dropped, marked, followed, found, lost, wanted, onSelect, onSkip }: Props) {
  const { step, result, lines, links, states } = column;
  const [pages, setPages] = useState(1);
  /** The one line that the Tab key reaches. The arrow keys move from there. */
  const [current, setCurrent] = useState(0);
  const marks = useMemo(() => new Set(marked), [marked]), drops = useMemo(() => new Set(dropped), [dropped]);
  // A followed line may be further down than the lines on show.
  const limit = Math.max(pages, Math.ceil(((marked?.[0] ?? 0) + 1) / PAGE)) * PAGE;
  const count = (n: number) => n.toLocaleString("en"), counted = (n: number) => `${count(n)} line${n === 1 ? "" : "s"}`;
  const tab = Math.min(current, lines.length - 1, limit - 1);

  return (
    <section class={`column${lost ? " lost" : ""}`} aria-label={step ? `Step ${step.index + 1}` : column.title}>
      <header>
        <div class="title">
          <h2>{step && <span>{step.index + 1}</span>} {column.title}</h2>
          {step && onSkip && <button type="button" data-skip={step.index} onClick={() => onSkip(step.index)} aria-label={`Skip step ${step.index + 1}`}>Skip</button>}
        </div>
        {column.origin ? <LiveAbout column={column} /> : step ? <About column={column} /> : <p>The text that goes in.</p>}
        {column.origin?.mark !== "none" && <p class="count">
          {linesIn === undefined ? counted(lines.length) : `${count(linesIn)} → ${counted(lines.length)}`}
          {(lost || !!found) && <span class="found">{lost ? "gone here" : `found in ${count(found!)}`}</span>}
        </p>}
        <p class="summary">
          {summary(states, links?.dropped.length ?? 0).map(([what, n]) => <span key={what}><i aria-hidden="true">{SIGNS[what]}</i> {count(n)} {what} </span>)}
          {index > 0 && whyNoLinks(links?.reason)}
        </p>
      </header>
      {column.origin?.mark === "none" ? <p class="nothing">{column.origin.note && <Sentence text={column.origin.note} />}</p> : <ol class="lines" data-column={index} data-followed={followed || undefined}>
        {lines.slice(0, limit).map((line, i) => {
          const state = states[i], from = links?.from[i], isDropped = drops.has(i), isMarked = marks.has(i);
          const change = state === "changed" && before && from ? changedPart(before[from[0]!]!, line) : null;
          return (
            <li key={i}>
              <button type="button" data-line={i} tabIndex={i === tab ? 0 : -1} aria-pressed={isMarked} class={isDropped ? "dropped" : undefined}
                onFocus={() => setCurrent(i)} onClick={() => onSelect({ column: index, line: i })}>
                <i aria-hidden="true">{isMarked ? "▶" : state && state !== "kept" ? SIGNS[state] : ""}{isDropped ? "✕" : ""}</i>
                <Text line={line} change={change} wanted={wanted} />
                {(state && state !== "kept") || isDropped ? <span class="hidden">, {[state !== "kept" && state, isDropped && "dropped by the next step"].filter(Boolean).join(", ")}</span> : null}
              </button>
            </li>
          );
        })}
        {!lines.length && result?.status !== "not-run" && <li class="nothing">No lines</li>}
        {lines.length > limit && (
          <li class="more"><button type="button" onClick={() => setPages(limit / PAGE + 1)}>Show {count(Math.min(PAGE, lines.length - limit))} more of {counted(lines.length)}</button></li>
        )}
      </ol>}
    </section>
  );
});

/** In the live view, the lines are the real ones, so it does not matter how well seepipe copies the program. */
function LiveAbout({ column }: { column: Column }) {
  const { step, origin } = column, { mark, note } = origin!;
  if (mark === "calculated") return <><About column={column} /><p class="marks calculated">Calculated by seepipe from the real lines before it</p></>;
  return (
    <>
      {step!.command ? <Explanation step={step!} /> : <p>This step is a loop, a group, or a name that is only known when it runs.</p>}
      {mark === "real" && <p class="marks real">Real lines, saved while it ran</p>}
      {mark === "real" && note && <p class="note"><Sentence text={note} /></p>}
    </>
  );
}

/** What the step does, how far it can be trusted, and what went wrong. */
function About({ column: { step, result, stoppedByNext } }: { column: Column }) {
  const check = checkStep(step!, coverageData, differences), notes: string[] = [];
  const stopped = result?.status === "timeout" || result?.status === "truncated";
  if (result?.status === "unsupported") notes.push(check.explanation ?? `seepipe does not have ${step!.command || "this command"}, or not with these options.`);
  else if (check.explanation) notes.push(check.explanation);
  if (result?.status === "not-run") notes.push("Not run, because a step before it is not available.");
  if (stoppedByNext && stopped) notes.push("This step never stops by itself. In a real shell, the next step stops it.");
  else if (stopped) notes.push(`Stopped after ${result.status === "timeout" ? "3 seconds" : "1 MB of output"}. A real shell would go on, so the result may be different.`);
  if (step!.varies) notes.push("The output is different on every run.");
  if (step!.command === "sort" && !optionsOf(step!)?.some((o) => /^-(k:.*)?[nghVMR]/.test(o))) notes.push("Sorted by character code. Your computer may use another order.");
  const error = result && result.status !== "unsupported" && result.stderr.trim().replace(/^psh: line \d+: /, "");
  return (
    <>
      <Explanation step={step!} />
      <p class="marks"><span>{CHECKS[check.state]}</span> <span class={step!.safety === "reads" ? undefined : "careful"}>{SAFETY[step!.safety]}</span></p>
      {error && <p class="error"><strong>{result.exitCode ? "Error" : "Message"}:</strong> {error}</p>}
      {notes.map((n) => <p key={n} class="note">{n.replaceAll("`", "")}</p>)}
    </>
  );
}

/** One line of output. It is always inserted as text, so `<script>` is just eight letters. */
function Text({ line, change, wanted }: { line: string; change: [number, number] | null; wanted: string }) {
  const shown = visible(line);
  if (wanted && contains(line, wanted)) {
    const at = shown.toLowerCase().indexOf(wanted.toLowerCase());
    if (at >= 0) return <span>{shown.slice(0, at)}<mark>{shown.slice(at, at + wanted.length)}</mark>{shown.slice(at + wanted.length)}</span>;
  }
  // visible() keeps the length of every line that is not blank, so the positions still fit.
  if (change && shown.length === line.length) return <span>{shown.slice(0, change[0])}<ins>{shown.slice(...change)}</ins>{shown.slice(change[1])}</span>;
  return <span class={shown !== line && !line.trim() ? "blank" : undefined}>{shown}</span>;
}
