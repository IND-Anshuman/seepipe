import { optionsOf } from "./options.ts";
import type { Step } from "./types.ts";

/** What the golden tests have compared with GNU, by command. Written by `npm run golden`. */
export type Coverage = Record<string, { options: string[]; exact: string[] }>;

export interface Difference {
  command: string;
  /** A regular expression for the step. Without it, every use of the command is affected. */
  pattern?: string;
  kind: "unsupported" | "different";
  explanation: string;
  /** The tested steps that show it. Empty when GNU itself gives different answers on different computers. */
  steps: string[];
}

/**
 * - checked: tests compare this command and all these options with GNU.
 * - options-only: the options are tested, but not this program or pattern.
 * - known-difference: seepipe and GNU are known to differ here.
 * - unchecked: no test covers it.
 */
export type CheckState = "checked" | "options-only" | "known-difference" | "unchecked";

/** Commands whose main argument is a small program or pattern of its own. */
const HAS_PROGRAM = new Set(["awk", "gawk", "sed", "jq", "grep", "egrep", "fgrep", "rg", "tr", "find", "xargs"]);

export function checkStep(step: Step, coverage: Coverage, differences: Difference[]): { state: CheckState; explanation?: string } {
  const known = differences.find((d) => d.command === step.command && (!d.pattern || new RegExp(d.pattern).test(step.source)));
  if (known) return { state: "known-difference", explanation: known.explanation };
  const tested = Object.hasOwn(coverage, step.command) ? coverage[step.command] : undefined, options = optionsOf(step);
  if (!tested || !options?.every((o) => tested.options.includes(o))) return { state: "unchecked" };
  return { state: HAS_PROGRAM.has(step.command) && !tested.exact.includes(step.source) ? "options-only" : "checked" };
}
