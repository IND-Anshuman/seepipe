import type { Effects } from "../view/effects.ts";

/** Start and end positions in the JavaScript string. */
export type Span = [start: number, end: number];

export type Safety = "reads" | "changes-files" | "network" | "unknown";

export interface Step {
  index: number;
  /** The exact text the user typed. */
  source: string;
  span: Span;
  /** The command name, such as "sort". Empty when it is only known at run time, such as `$cmd`. */
  command: string;
  /** The words after the command, without quotes. null when a word is only known at run time, such as `$x`. */
  args: (string | null)[];
  /** Names of the files it reads, "-" for piped text, null for a name only known at run time. */
  reads: (string | null)[];
  /** Names of the files it changes or deletes. */
  writes: (string | null)[];
  safety: Safety;
  effects: Effects;
  /** The variables it sets, when it has no other words. Empty for a lone `> file`. undefined when it has words. */
  sets?: string[];
  /** It calls a function that the same command defines. */
  ownFunction?: true;
  /** True when the output is different on every run, such as `date`. */
  varies: boolean;
}

export interface Problem {
  message: string;
  hint?: string;
  span: Span;
  /** True when typing more could fix it, such as an open quote. */
  incomplete?: boolean;
}

export type Parsed = { ok: true; steps: Step[] } | { ok: false; problem: Problem };
