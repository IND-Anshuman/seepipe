import type { Classified, Classification, OutlineRow, Psh } from "../../engine/psh/psh.mjs";
import { effectsOf } from "../view/effects.ts";
import { byteToString } from "./positions.ts";
import type { Parsed, Problem, Safety, Span, Step } from "./types.ts";

export const MAX_COMMAND = 10_000;

const ONE_PIPELINE = "seepipe shows one pipeline at a time.";
const RUN_APART = "Paste each command on its own.";

/** Shell features that seepipe refuses, by the name psh gives them. */
const REFUSED: Record<string, [message: string, hint: string]> = {
  and_or: [ONE_PIPELINE, RUN_APART],
  cmd_subst: ["seepipe cannot show a command inside $(…).", "Run the inner command first, and paste its result here."],
  backtick: ["seepipe cannot show a command inside backticks.", "Run the inner command first, and paste its result here."],
  proc_subst: ["seepipe cannot use a command as a file.", "Save the inner command's output as a sample file."],
  subshell: ["seepipe cannot show commands grouped with ( ).", "Remove the brackets."],
  brace: ["seepipe cannot show commands grouped with { }.", "Remove the brackets."],
  function: ["seepipe cannot show functions.", "Paste the pipeline inside the function."],
  while: ["seepipe cannot show loops.", "Paste one pipeline without the loop."],
  until: ["seepipe cannot show loops.", "Paste one pipeline without the loop."],
  for: ["seepipe cannot show loops.", "Paste one pipeline without the loop."],
};
const OTHER: [string, string] = ["seepipe cannot show this kind of command.", "Paste one pipeline of simple commands."];

/** Everything that may appear inside a step. Anything else is refused, including features psh adds later. */
const ALLOWED = new Set(["word", "lit", "escaped", "single", "double", "ansi_c", "param", "arith", "assign", "brace", "brace_seq"]);

export function parsePipeline(parser: Psh, source: string): Parsed {
  const no = (problem: Problem): Parsed => ({ ok: false, problem });
  const whole: Span = [0, source.length];
  if (source.length > MAX_COMMAND)
    return no({ message: "This command is longer than 10,000 characters.", hint: "Paste a shorter one.", span: whole });

  const { json } = parser.parse(source, { outline: true });
  const at = byteToString(source);
  if (!json.ok) {
    const { message, span, incomplete } = json.error;
    return no({ message: incomplete ? "This command is not finished." : "This is not a valid command.", hint: message, span: at(span), incomplete });
  }
  const rows = json.rows, top = rows.filter((r) => r.depth === 0);
  const first = top[0];
  if (!first) return no({ message: "Type or paste a command.", span: whole });
  if (top[1]) return no({ message: ONE_PIPELINE, hint: RUN_APART, span: between(source, at(first.span), at(top[1].span)) });

  const isPipeline = first.kind === "pipeline";
  const steps = isPipeline ? rows.filter((r) => r.depth === 1) : [first];
  const problem = refuse(source, rows, first, steps, at);
  if (problem) return no(problem);

  const facts = parser.classify(source).json;
  return { ok: true, steps: steps.map((row, index) => toStep(source, row, index, at, facts, rows)) };
}

/** Reads one step of a script, also when seepipe cannot run it. undefined for loops, groups and unfinished text. */
export function readStep(parser: Psh, source: string): Step | undefined {
  const { json } = parser.parse(source, { outline: true }), row = json.ok ? json.rows[0] : undefined;
  if (!json.ok || row?.kind !== "simple") return undefined;
  return toStep(source, row, 0, byteToString(source), parser.classify(source).json, json.rows);
}

function refuse(source: string, rows: OutlineRow[], first: OutlineRow, steps: OutlineRow[], at: (s: Span) => Span): Problem | undefined {
  if (first.kind === "and_or") {
    const [a, b] = rows.filter((r) => r.depth === 1);
    const span = between(source, at(a!.span), b ? at(b.span) : [source.length, source.length]);
    return { message: b ? ONE_PIPELINE : "seepipe cannot run commands in the background.", hint: b ? RUN_APART : "Remove the &.", span };
  }
  if (first.kind === "pipeline") {
    const [start] = at(first.span), word = first.info.split(" ").find((w) => w === "!" || w.startsWith("time"));
    if (word) return { message: `seepipe does not use ${word} before a pipeline.`, hint: "Remove it.", span: [start, start + (word === "!" ? 1 : 4)] };
    for (const [i, op] of first.info.split(" ").entries())
      if (op === "|&") return { message: "seepipe cannot send error messages into the next step.", hint: "Use | instead.", span: between(source, at(steps[i]!.span), at(steps[i + 1]!.span)) };
  }
  for (const row of rows) {
    const span = at(row.span);
    if (row === first && row.kind === "pipeline") continue;
    if (row.kind === "redirect") {
      if (row.info === "<") continue;
      return row.info.startsWith("<")
        ? { message: "seepipe cannot read input written inside the command.", hint: "Put the text in a sample file and use < file.", span }
        : { message: "seepipe cannot send output to a file or another place.", hint: "Remove this part. The step's output and errors are shown anyway.", span };
    }
    // A step must be a simple command. `{a,b}` inside one is fine, but `{ a; }` as a step is a group.
    if (steps.includes(row) ? row.kind === "simple" : ALLOWED.has(row.kind)) continue;
    const [message, hint] = REFUSED[row.kind] ?? OTHER;
    return { message, hint, span };
  }
  for (const step of steps) {
    const depth = step.depth + 1, start = rows.indexOf(step) + 1;
    let end = rows.findIndex((r, i) => i >= start && r.depth < depth);
    if (end < 0) end = rows.length;
    if (!rows.slice(start, end).some((r) => r.depth === depth && r.kind !== "assign" && r.kind !== "redirect"))
      return { message: "This step sets a variable but runs no command.", hint: "Put the variable directly before a command.", span: at(step.span) };
  }
  return undefined;
}

/** The operator between two commands, without the spaces around it. */
function between(source: string, [, end]: Span, [start]: Span): Span {
  const gap = source.slice(end, start), operator = /&&|\|\||\|&|[;&]|\n/.exec(gap);
  return operator ? [end + operator.index, end + operator.index + operator[0].length] : [end, start];
}

/** Commands in these run apart from the step, so their marks are not the step's. */
const SUBSTITUTIONS = new Set(["cmd_subst", "backtick", "proc_subst"]);

function toStep(source: string, row: OutlineRow, index: number, at: (s: Span) => Span, facts: Classification, rows: OutlineRow[]): Step {
  const within = (outer: { span: Span }) => (r: { span: Span }) => r.span[0] >= outer.span[0] && r.span[1] <= outer.span[1];
  const inside = within(row), substitutions = rows.filter((r) => SUBSTITUTIONS.has(r.kind) && inside(r));
  const own = facts.commands.filter(inside), main = own.find((c) => c.parent === null);
  const span = at(row.span), args = main?.words.slice(1).map((w) => w.value) ?? [];
  const command = main?.words[0]?.value ?? "";
  const direct = (r: { span: Span }) => inside(r) && !substitutions.some((s) => within(s)(r));
  // The spans of a command from another text, such as the string of `bash -c`, are in that text. Its parent is in this one.
  const counts = (c: Classified): boolean => {
    if (c.source === null) return direct(c);
    const parent = c.parent === null ? undefined : facts.commands[c.parent];
    return !!parent && counts(parent);
  };
  const counted = new Set(facts.commands.flatMap((c, i) => (counts(c) ? [i] : [])));
  const effects = effectsOf(facts.commands.filter((_, i) => counted.has(i)), facts.writes.filter((w) => w.command !== null && counted.has(w.command)));
  const words = rows.filter((r) => r.depth === row.depth + 1 && inside(r));
  const sets = words.every((r) => r.kind === "assign" || r.kind === "redirect") ? words.flatMap((r) => (r.kind === "assign" ? [/^\w+/.exec(r.info)![0]] : [])) : undefined;
  return { index, source: source.slice(...span), span, command, args, reads: facts.reads.filter(inside).map((r) => r.path), writes: facts.writes.filter(inside).map((w) => w.path), safety: safetyOf(own), effects, sets, varies: varies(command, args, rows.filter(inside)) };
}

function safetyOf(commands: Classified[]): Safety {
  const found = new Set(commands.flatMap((c) => c.categories));
  if (found.has("mutate")) return "changes-files";
  if (found.has("network")) return "network";
  return found.size === 1 && found.has("read") ? "reads" : "unknown";
}

const CHANGING_VARIABLES = new Set(["RANDOM", "SRANDOM", "SECONDS", "EPOCHSECONDS", "EPOCHREALTIME", "$"]);

function varies(command: string, args: (string | null)[], rows: OutlineRow[]): boolean {
  if (["date", "shuf", "mktemp"].includes(command)) return true;
  if (rows.some((r) => r.kind === "param" && CHANGING_VARIABLES.has(r.info.split(" ")[0]!))) return true;
  const has = (pattern: RegExp) => args.some((a) => a !== null && pattern.test(a));
  if (command === "sort") return has(/^(-[bdfghinrsuzMV]*R|--random-sort)/);
  if (command === "awk" || command === "gawk") return has(/\b(srand\s*\(\s*\)|systime\s*\(|strftime\s*\(\s*("[^"]*"\s*)?\))/);
  return false;
}
