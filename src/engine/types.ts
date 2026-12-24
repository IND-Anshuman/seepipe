export const STEP_TIME = 3000; // milliseconds
/** How long the shell may take to start, in milliseconds. */
export const START_TIME = 30_000;
export const MAX_OUTPUT = 1024 * 1024; // bytes

/**
 * - ok: the step ended. It may still have reported an error, see exitCode and stderr.
 * - truncated: it printed more than MAX_OUTPUT and was stopped.
 * - timeout: it ran longer than STEP_TIME and was stopped.
 * - unsupported: seepipe does not have this command or option.
 * - not-run: an earlier step was unsupported.
 */
export type StepStatus = "ok" | "truncated" | "timeout" | "unsupported" | "not-run";

export interface StepResult {
  /** Bytes, not text, so that invalid characters survive. */
  stdout: Uint8Array;
  stderr: string;
  /** null when the step was stopped or not run. */
  exitCode: number | null;
  status: StepStatus;
}

/** Sample files by name. */
export type Files = Record<string, Uint8Array>;

export interface Engine {
  readonly name: string;
  readonly version: string;
  /** Runs one step. Every step starts fresh, with only these files. */
  run(step: string, stdin: Uint8Array, files: Files): Promise<StepResult>;
  /** Runs all steps together, as a real shell does. exitCodes is empty if it did not end. */
  runWhole(pipeline: string, stdin: Uint8Array, files: Files): Promise<StepResult & { exitCodes: number[] }>;
  /**
   * Runs a step once per line. The line arrives as piped text, or as the file `asFile`.
   * "failed" when any run reports an error, "too-slow" when all runs together exceed STEP_TIME.
   */
  runLines(step: string, lines: Uint8Array[], files: Files, asFile?: string): Promise<Uint8Array[] | "failed" | "too-slow">;
  close(): void;
}
