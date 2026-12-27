import type { OutlineRow, Psh } from "../../engine/psh/psh.mjs";
import { parseOptions } from "../parser/options.ts";
import { parsePipeline } from "../parser/parse.ts";
import { byteToString } from "../parser/positions.ts";
import type { Span, Step } from "../parser/types.ts";
import { inputsOf, MAX_FILES } from "../view/inputs.ts";

/** Longer scripts would make typing slow. */
export const MAX_SCRIPT = 100_000;

/**
 * Commands that only need text, so that running them here shows the truth. psh also has `ls`, `find` and `date`,
 * but their output depends on the computer, and here they would show an empty folder.
 */
export const TEXT_TOOLS: ReadonlySet<string> = new Set([
  "awk", "gawk", "sed", "jq", "grep", "egrep", "fgrep", "rg", "tr", "cat", "head", "tail", "cut", "paste", "sort", "uniq", "wc", "comm", "nl", "seq", "yes",
  "echo", "printf", "tee", "base64", "md5sum", "sha1sum", "sha256sum", "basename", "dirname", "diff", "cmp", "true", "false", "xargs",
]);
/** What xargs may start. Other commands would look for files that are not here. */
const FOR_XARGS = new Set(["echo", "printf", "basename", "dirname"]);

/**
 * - ready: every step runs here, and no other text is needed.
 * - needs-text: the content of a file or the output of the first step has to be pasted.
 * - cannot-run: a later step needs something that is not here.
 */
export type Label = "ready" | "needs-text" | "cannot-run";

export interface Pipeline {
  source: string;
  span: Span;
  /** The line of the script where it starts, from 1. */
  line: number;
  /** What it is inside of, from the outside in, such as ["function", "loop"]. */
  inside: string[];
  steps: string[];
  label: Label;
  /** What to run. Without the first step when `paste` is set. */
  command?: string;
  /** The first step, when its output has to be pasted. */
  paste?: string;
  /** Why it cannot run. The user's own text is between backticks. */
  reason?: string;
}

const PLACES: Record<string, string> = {
  for: "loop", while: "loop", until: "loop", select: "loop", if: "condition", case: "condition", function: "function",
  cmd_subst: "$(…)", backtick: "$(…)", proc_subst: "<(…)", subshell: "group", brace: "group",
};

/** Finds every pipeline with at least one |, also inside loops, conditions and $(…). Nothing is run. */
export function findPipelines(parser: Psh, source: string): Pipeline[] {
  if (source.length > MAX_SCRIPT) return [];
  const { json } = parser.parse(source, { outline: true });
  if (!json.ok) return [];
  const { rows } = json, at = byteToString(source), found: Pipeline[] = [];
  /** The rows around the current one, by depth. */
  const around: OutlineRow[] = [];
  let line = 1, counted = 0;
  rows.forEach((row, i) => {
    around.length = row.depth;
    around.push(row);
    if (row.kind !== "pipeline" || !row.info.includes("|")) return;
    const steps: Span[] = [];
    for (let j = i + 1; j < rows.length && rows[j]!.depth > row.depth; j++) if (rows[j]!.depth === row.depth + 1) steps.push(at(rows[j]!.span));
    const span = at(row.span), inside = around.slice(0, -1).flatMap((r, depth) => (r.kind === "brace" && around[depth - 1]?.kind === "function" ? [] : (PLACES[r.kind] ?? []))); // { } is a part of the function
    // Rows are in the order of the script, so each line break is counted once.
    for (; counted < span[0]; counted++) if (source[counted] === "\n") line++;
    found.push({ source: source.slice(...span), span, line, inside, steps: steps.map((s) => source.slice(...s)), ...label(parser, source, span, steps) });
  });
  return found;
}

function label(parser: Psh, source: string, span: Span, steps: Span[]): Pick<Pipeline, "label" | "command" | "paste" | "reason"> {
  const rest = source.slice(steps[1]![0], steps.at(-1)![1]), later = parsePipeline(parser, rest);
  if (!later.ok) return { label: "cannot-run", reason: later.problem.message };
  const reason = unknownValue(parser, rest) ?? later.steps.map(whyNot).find((r) => r);
  if (reason) return { label: "cannot-run", reason };

  const command = source.slice(...span), whole = parsePipeline(parser, command), first = source.slice(...steps[0]!);
  if (whole.ok && !unknownValue(parser, first) && !whyNot(whole.steps[0]!)) {
    const { files, stdin } = inputsOf(whole.steps);
    if (files.length <= MAX_FILES) return { label: files.length || stdin ? "needs-text" : "ready", command };
  }
  return { label: "needs-text", command: rest, paste: first };
}

/** Why a step cannot run here with only the lines that go into it, or undefined when it can. */
export function needsMore(parser: Psh, source: string): string | undefined {
  const parsed = parsePipeline(parser, source);
  if (!parsed.ok) return parsed.problem.message;
  const step = parsed.steps[0]!, reason = unknownValue(parser, source) ?? whyNot(step);
  if (reason) return reason;
  if (step.writes.length) return `\`${step.command}\` changes files on your computer.`;
  return inputsOf(parsed.steps).files.length ? `\`${step.command}\` reads files on your computer.` : undefined;
}

/** Variables get their value when the script runs, so nobody can know it here. */
function unknownValue(parser: Psh, source: string): string | undefined {
  const { json } = parser.parse(source, { outline: true });
  const row = json.ok && json.rows.find((r) => r.kind === "param" || r.kind === "arith");
  if (!row) return undefined;
  return row.kind === "arith" ? "It uses a number that the script calculates." : `It uses \`$${row.info.split(" ")[0]}\`, and only the running script knows its value.`;
}

function whyNot(step: Step): string | undefined {
  if (!TEXT_TOOLS.has(step.command)) return `seepipe cannot run \`${step.command}\`.`;
  if (step.command === "xargs") {
    const started = parseOptions(step)?.operands[0];
    if (started && !TEXT_TOOLS.has(started)) return `seepipe cannot run \`${started}\`.`;
    if (started && !FOR_XARGS.has(started)) return `\`xargs ${started}\` needs files on your computer.`;
  }
  // A pattern such as *.log, a folder, or a name that is not known yet.
  if (step.reads.some((name) => name === null || /[*?[]|[./]$/.test(name))) return `\`${step.command}\` reads files on your computer.`;
  return undefined;
}
