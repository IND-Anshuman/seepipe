import { loadNodeParser } from "../src/engine/node.ts";
import { sameBytes } from "../src/engine/run.ts";
import type { Engine, Files } from "../src/engine/types.ts";
import type { Coverage } from "../src/parser/check.ts";
import { optionsOf } from "../src/parser/options.ts";
import { parsePipeline } from "../src/parser/parse.ts";
import type { Step } from "../src/parser/types.ts";
import { files as caseFiles } from "../tests/golden/cases.ts";
import { loadExamples } from "./examples.ts";

/** What the real GNU tools printed. Output that is not valid text is kept as base64. */
export interface GoldenStep {
  source: string;
  exitCode: number;
  text?: string;
  base64?: string;
}
export interface Golden {
  tools: string[];
  runs: { pipeline: string; steps: GoldenStep[] }[];
}

export interface Compared {
  step: Step;
  source: string;
  gnu: Uint8Array;
  ours: Uint8Array;
  stderr: string;
  same: boolean;
  unsupported: boolean;
}

const parser = await loadNodeParser();
const examples = loadExamples();

export function stepsOf(pipeline: string): Step[] {
  const parsed = parsePipeline(parser, pipeline);
  if (!parsed.ok) throw new Error(`${pipeline}: ${parsed.problem.message}`);
  return parsed.steps;
}

/** The sample files of a pipeline: an example's own, or the shared ones. */
export function filesOf(pipeline: string): Files {
  const files = examples.find((e) => e.command === pipeline)?.files ?? caseFiles;
  return Object.fromEntries(Object.entries(files).map(([name, text]) => [name, new TextEncoder().encode(text)]));
}

export const outputOf = (step: GoldenStep): Uint8Array =>
  step.base64 === undefined ? new TextEncoder().encode(step.text) : new Uint8Array(Buffer.from(step.base64, "base64"));

/** Runs every step in seepipe. Each step is given GNU's output, so one difference cannot cause another. */
export async function compareAll(engine: Engine, golden: Golden): Promise<Compared[]> {
  const all: Compared[] = [];
  for (const { pipeline, steps } of golden.runs) {
    const files = filesOf(pipeline);
    let stdin: Uint8Array = new Uint8Array();
    for (const [i, step] of stepsOf(pipeline).entries()) {
      const answer = steps[i]!, gnu = outputOf(answer), r = await engine.run(step.source, stdin, files);
      all.push({
        step, source: step.source, gnu, ours: r.stdout, stderr: r.stderr,
        same: r.status === "ok" && r.exitCode === answer.exitCode && sameBytes(gnu, r.stdout),
        unsupported: r.status === "unsupported",
      });
      stdin = gnu;
    }
  }
  return all;
}

/** The commands and options of all steps that matched GNU. */
export function coverageOf(compared: Compared[]): Coverage {
  const coverage: Coverage = {};
  for (const { step, same } of [...compared].sort((a, b) => (a.source < b.source ? -1 : 1))) {
    if (!same) continue;
    const entry = (coverage[step.command] ??= { options: [], exact: [] });
    entry.options = [...new Set([...entry.options, ...(optionsOf(step) ?? [])])].sort();
    if (!entry.exact.includes(step.source)) entry.exact.push(step.source);
  }
  return coverage;
}
