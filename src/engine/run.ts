import type { Step } from "../parser/types.ts";
import type { Engine, Files, StepResult } from "./types.ts";

export interface PipelineResult {
  results: StepResult[];
  /** For each step: true when it would run for ever, but the next step stops it in a real shell. */
  stoppedByNext: boolean[];
  /** Set when running everything at once gave a different result from the last step. */
  warning?: "whole-run-differs";
}

/** The exit code of a program that was stopped because nobody reads its output any more. */
const PIPE_CLOSED = 141;

export async function runPipeline(
  engine: Engine,
  source: string,
  steps: Step[],
  input: { stdin: Uint8Array; files: Files },
  onStep: (index: number, result: StepResult) => void = () => {},
): Promise<PipelineResult> {
  const results: StepResult[] = [];
  let { stdin } = input;
  for (const step of steps) {
    const before = results.at(-1)?.status;
    const result: StepResult =
      before === "unsupported" || before === "not-run"
        ? { stdout: new Uint8Array(), stderr: "", exitCode: null, status: "not-run" }
        : await engine.run(step.source, stdin, input.files);
    results.push(result);
    onStep(step.index, result);
    stdin = result.stdout;
  }
  const none = steps.map(() => false);
  if (results.some((r) => r.status === "unsupported")) return { results, stoppedByNext: none };

  const whole = await engine.runWhole(source, input.stdin, input.files);
  const complete = results.every((r) => r.status === "ok") && !steps.some((s) => s.varies);
  const differs = complete && (whole.status !== "ok" || !sameBytes(whole.stdout, results.at(-1)!.stdout));
  return {
    results,
    stoppedByNext: results.map((r, i) => r.status !== "ok" && whole.exitCodes[i] === PIPE_CLOSED),
    warning: differs ? "whole-run-differs" : undefined,
  };
}

export const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
