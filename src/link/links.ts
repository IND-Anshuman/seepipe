import { sameBytes } from "../engine/run.ts";
import type { Engine, Files, StepResult } from "../engine/types.ts";
import { optionsOf } from "../parser/options.ts";
import type { Step } from "../parser/types.ts";

export const MAX_REPLAY = 1000; // lines

export interface Links {
  method: "position" | "filter" | "reorder" | "group" | "replayed" | "none";
  /** The file these lines come from, or null for the output of the step before. */
  input: string | null;
  /** For each output line, the input lines it came from. */
  from: number[][];
  /** Input lines that produced nothing. */
  dropped: number[];
  /** Why there are no links. */
  reason?: "stopped" | "failed" | "several-inputs" | "no-input" | "changes-files" | "varies" | "too-large" | "too-slow" | "not-confirmed";
}
type Reason = NonNullable<Links["reason"]>;
/** For each output line its input lines, or null when the output does not fit. */
type Match = number[][] | null;

/**
 * Finds which input lines each output line came from.
 * Every method rebuilds the whole output from its links and compares it with the real one.
 * If they differ in any way, there are no links: a missing link is fine, a wrong one is not.
 */
export async function findLinks(engine: Engine, step: Step, stdin: Uint8Array, result: StepResult, files: Files): Promise<Links> {
  const none = (reason: Reason): Links => ({ method: "none", input: null, from: [], dropped: [], reason });
  if (result.status !== "ok") return none("stopped");
  // Even with exit code 0: `grep` says "binary file matches" here instead of printing the lines.
  if (result.stderr) return none("failed");

  const names = new Set(step.reads.map((r) => (r === "-" ? "" : r)));
  if (names.size > 1) return none("several-inputs");
  const [name] = names;
  if (name === null || (name && !Object.hasOwn(files, name))) return none("several-inputs");
  const input = name || null, data = input === null ? stdin : files[input]!;
  // psh does not tell which file `jq` reads, so look for a file name among the words.
  if (!data.length) return none(step.args.some((a) => a !== null && Object.hasOwn(files, a)) ? "not-confirmed" : "no-input");

  const lines = splitLines(data), output = splitLines(result.stdout);
  const links = (method: Links["method"], from: number[][]): Links => {
    const used = new Set(from.flat());
    return { method, input, from, dropped: lines.map((_, i) => i).filter((i) => !used.has(i)) };
  };

  const options = optionsOf(step), direct = DIRECT[step.command === "sort" && options?.includes("-u") ? "sort -u" : step.command];
  if (direct && options?.every((o) => direct.options.test(o))) {
    const from = direct.match(lines, output, options, data, result.stdout);
    if (from) return links(direct.method, from);
  }

  if (step.safety !== "reads") return none("changes-files");
  if (step.varies) return none("varies");
  if (lines.length > MAX_REPLAY) return none("too-large");
  // The extra run without input catches steps that ignore their input, such as `echo`.
  const parts = await engine.runLines(step.source, [new Uint8Array(), ...lines], files, input ?? undefined);
  if (parts === "too-slow") return none("too-slow");
  if (parts === "failed" || parts.shift()!.length) return none("not-confirmed");
  const from = matchReplay(parts, output, result.stdout);
  return from ? links("replayed", from) : none("not-confirmed");
}

/** Commands with a rule of their own, and the options for which that rule holds. Others are replayed. */
const DIRECT: Record<string, { method: Links["method"]; options: RegExp; match: (lines: Uint8Array[], output: Uint8Array[], options: string[], data: Uint8Array, stdout: Uint8Array) => Match }> = {
  cat: { method: "position", options: /^$/, match: matchStart },
  head: { method: "position", options: /^-[nc]$/, match: matchStart },
  tail: { method: "position", options: /^-[nc]$/, match: matchEnd },
  grep: { method: "filter", options: /^-[viwxyEFGPefsa]$/, match: matchFilter },
  egrep: { method: "filter", options: /^-[viwxyefsa]$/, match: matchFilter },
  fgrep: { method: "filter", options: /^-[viwxyefsa]$/, match: matchFilter },
  sort: { method: "reorder", options: /^-([bdfghinrsktMRV]|k:.*)$/, match: matchReorder },
  // With a key or another order it keeps one of several different lines, so only plain text order fits.
  "sort -u": { method: "group", options: /^-[ur]$/, match: matchDistinct },
  uniq: { method: "group", options: /^-[cdu]$/, match: matchGroups },
};

function matchStart(_lines: Uint8Array[], output: Uint8Array[], _options: string[], data: Uint8Array, stdout: Uint8Array): Match {
  return sameBytes(data.subarray(0, stdout.length), stdout) ? output.map((_, i) => [i]) : null;
}

function matchEnd(lines: Uint8Array[], output: Uint8Array[], _options: string[], data: Uint8Array, stdout: Uint8Array): Match {
  return sameBytes(data.subarray(data.length - stdout.length), stdout) ? output.map((_, i) => [lines.length - output.length + i]) : null;
}

/** A filter treats equal lines alike, so a line was kept exactly when an equal line is in the output. */
function matchFilter(lines: Uint8Array[], output: Uint8Array[]): Match {
  const wanted = output.map(key), found = new Set(wanted), inputs = lines.map(key);
  const kept = inputs.flatMap((k, i) => (found.has(k) ? [i] : []));
  return kept.length === wanted.length && kept.every((i, n) => inputs[i] === wanted[n]) ? kept.map((i) => [i]) : null;
}

/** Equal lines cannot be told apart, so the first copy in the output is linked to the first in the input. */
function matchReorder(lines: Uint8Array[], output: Uint8Array[]): Match {
  if (lines.length !== output.length) return null;
  const places = positions(lines);
  const from = output.map((line) => places.get(key(line))?.shift());
  return from.every((i) => i !== undefined) ? from.map((i) => [i]) : null;
}

function matchDistinct(lines: Uint8Array[], output: Uint8Array[]): Match {
  const places = positions(lines), wanted = output.map(key);
  return new Set(wanted).size === wanted.length && wanted.length === places.size && wanted.every((k) => places.has(k)) ? wanted.map((k) => places.get(k)!) : null;
}

function matchGroups(lines: Uint8Array[], output: Uint8Array[], options: string[]): Match {
  const groups: { line: string; from: number[] }[] = [];
  for (const [i, line] of lines.map(key).entries()) {
    const last = groups.at(-1);
    if (last?.line === line) last.from.push(i);
    else groups.push({ line, from: [i] });
  }
  const shown = groups.filter((g) => (!options.includes("-d") || g.from.length > 1) && (!options.includes("-u") || g.from.length === 1));
  const count = (g: { from: number[] }) => (options.includes("-c") ? `${String(g.from.length).padStart(7)} ` : "");
  return shown.length === output.length && shown.every((g, n) => count(g) + g.line === key(output[n]!)) ? shown.map((g) => g.from) : null;
}

/** Each output line is linked to every input line that printed some part of it. */
function matchReplay(parts: Uint8Array[], output: Uint8Array[], stdout: Uint8Array): Match {
  if (parts.reduce((n, p) => n + p.length, 0) !== stdout.length) return null;
  const from: number[][] = output.map(() => []);
  let at = 0, line = 0, lineEnd = output[0]?.length ?? 0;
  for (const [i, part] of parts.entries()) {
    if (!sameBytes(part, stdout.subarray(at, at + part.length))) return null;
    const end = at + part.length;
    while (at < end) {
      from[line]!.push(i);
      at = Math.min(end, lineEnd);
      if (at === lineEnd) lineEnd += output[++line]?.length ?? 0;
    }
  }
  return from;
}

/** Splits after each line break. The last line may have none. */
export function splitLines(data: Uint8Array): Uint8Array[] {
  const lines: Uint8Array[] = [];
  for (let start = 0; start < data.length; ) {
    const end = data.indexOf(10, start) + 1 || data.length;
    lines.push(data.subarray(start, end));
    start = end;
  }
  return lines;
}

/** A line's bytes as a string, without the line break: most tools add one to the last line if it is missing. */
const latin1 = new TextDecoder("latin1"); // one character per byte, so no two different lines look equal
const key = (line: Uint8Array) => latin1.decode(line.at(-1) === 10 ? line.subarray(0, -1) : line);

function positions(lines: Uint8Array[]): Map<string, number[]> {
  const places = new Map<string, number[]>();
  for (const [i, line] of lines.entries()) {
    const k = key(line), list = places.get(k);
    if (list) list.push(i);
    else places.set(k, [i]);
  }
  return places;
}
