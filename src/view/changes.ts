import { MAX_REPLAY, type Links } from "../link/links.ts";

export type LineState = "kept" | "changed" | "moved" | "merged";

/** What happened to each output line. undefined when the step has no links. */
export function lineStates(links: Links, input: string[], output: string[]): (LineState | undefined)[] {
  return output.map((text, o) => {
    const from = links.from[o];
    if (!from?.length) return undefined;
    if (from.length > 1) return "merged";
    if (input[from[0]!] !== text) return "changed";
    return links.method === "reorder" && from[0] !== o ? "moved" : "kept";
  });
}

const ORDER = ["dropped", "changed", "moved", "merged", "kept"] as const;

export function summary(states: (LineState | undefined)[], dropped: number): [(typeof ORDER)[number], number][] {
  const count = { dropped, changed: 0, moved: 0, merged: 0, kept: 0 };
  for (const s of states) if (s) count[s]++;
  return ORDER.filter((s) => count[s]).map((s) => [s, count[s]]);
}

/** Why lines cannot be followed, or undefined when the step already shows another reason, such as an error. */
export function whyNoLinks(reason: Links["reason"]): string | undefined {
  switch (reason) {
    case "too-large": return `More than ${MAX_REPLAY.toLocaleString("en")} lines go in. That is too many to follow through this step.`;
    case "too-slow": return "This step is too slow to follow lines through.";
    case "changes-files": return "Lines are not followed through a step that can change files.";
    case "failed": case "stopped": case "no-input": case undefined: return undefined;
    default: return "Rewritten: lines cannot be followed through this step.";
  }
}

/** The part of a changed line that is new, or null when nothing was added or everything is different. */
export function changedPart(before: string, after: string): [start: number, end: number] | null {
  const a = [...before], b = [...after]; // whole characters, so that an emoji is never cut in half
  let start = 0, end = 0;
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++;
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  if (start + end === 0) return null;
  end = b.length - end;
  while (start < end && b[start]!.trim() === "") start++;
  while (start < end && b[end - 1]!.trim() === "") end--;
  if (start === end) return null;
  const length = (chars: string[]) => chars.join("").length;
  return [length(b.slice(0, start)), length(b.slice(0, end))];
}
