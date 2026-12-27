import { runPipeline } from "../engine/run.ts";
import type { Engine, Files, StepResult } from "../engine/types.ts";
import { findLinks, type Links } from "../link/links.ts";
import type { Step } from "../parser/types.ts";
import { lineStates, type LineState } from "../view/changes.ts";

/** One column on the page: the text that goes in, or a step that ran. */
export interface Column {
  title: string;
  step?: Step;
  result?: StepResult;
  stoppedByNext?: boolean;
  lines: string[];
  /** How this column's lines came from the column before. Arrives a little after the lines. */
  links?: Links;
  states: (LineState | undefined)[];
  /** In the live view: where the lines come from. `note` is a sentence of ours, with other people's text between backticks. */
  origin?: { mark: "real" | "calculated" | "none"; note?: string };
}
export interface View {
  columns: Column[];
  phase: "running" | "linking" | "done";
  milliseconds: number;
  warning: boolean;
}
export interface Job {
  source: string;
  steps: Step[];
  /** Numbers of the steps to leave out. */
  skipped: ReadonlySet<number>;
  stdin: Uint8Array;
  files: Files;
}

const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
export function toLines(data: Uint8Array): string[] {
  const lines = decoder.decode(data).split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

/** Runs one job at a time. Starting a new one stops the old one at once. */
export class Session {
  readonly #createEngine: () => Engine;
  #engine: Engine | undefined;
  #busy = false;
  #run = 0;

  constructor(createEngine: () => Engine) {
    this.#createEngine = createEngine;
  }

  async run(job: Job, show: (view: View) => void): Promise<void> {
    const id = ++this.#run;
    if (this.#busy) this.#engine?.close();
    if (this.#busy || !this.#engine) this.#engine = this.#createEngine();
    this.#busy = true;
    try {
      await this.#work(this.#engine, job, (view) => id === this.#run && show(view));
    } catch (error) {
      if (id === this.#run) throw error; // an older run was stopped on purpose
    } finally {
      if (id === this.#run) this.#busy = false;
    }
  }

  async #work(engine: Engine, job: Job, show: (view: View) => void): Promise<void> {
    const started = performance.now(), steps = job.steps.filter((s) => !job.skipped.has(s.index));
    const view: View = { columns: [], phase: "running", milliseconds: 0, warning: false };
    const update = () => show({ ...view, columns: [...view.columns] });

    const [first] = steps, file = fileOf(job.steps[0]!, job.files);
    let { stdin } = job;
    // Without its first step, the pipeline starts with the text which that step would have read.
    if (first?.index !== 0 && file) stdin = job.files[file]!;
    const from = (first?.index === 0 && file) || null, input = from ? job.files[from]! : stdin;
    // `cat file` shows the file itself, so a column with the same text before it would only be noise.
    if (input.length && !(first?.index === 0 && first.command === "cat" && file && !first.args.some((a) => a?.startsWith("-"))))
      view.columns.push({ title: file ?? "Your text", lines: toLines(input), states: [] });
    const offset = view.columns.length;
    update();

    const source = job.skipped.size ? steps.map((s) => s.source).join(" | ") : job.source;
    const { results, stoppedByNext, warning } = steps.length
      ? await runPipeline(engine, source, steps, { stdin, files: job.files }, (index, result) => {
          const step = job.steps[index]!;
          view.columns.push({ title: step.source, step, result, lines: toLines(result.stdout), states: [] });
          update();
        })
      : { results: [], stoppedByNext: [], warning: undefined };
    view.warning = warning !== undefined;
    view.milliseconds = performance.now() - started;
    view.phase = "linking";
    for (const [i, step] of steps.entries()) {
      const column = view.columns[offset + i]!, before = view.columns[offset + i - 1];
      let links = await findLinks(engine, step, i ? results[i - 1]!.stdout : stdin, results[i]!, job.files);
      // The first column holds the text that the first step read, so its links lead there.
      if (i === 0 && links.input === from) links = { ...links, input: null };
      view.columns[offset + i] = { ...column, links, stoppedByNext: stoppedByNext[i], states: before && links.input === null ? lineStates(links, before.lines, column.lines) : [] };
      update();
    }
    view.phase = "done";
    update();
  }
}

/** The one sample file that a step reads, if it reads nothing else. */
function fileOf(step: Step, files: Files): string | null {
  const [name, ...more] = new Set(step.reads);
  return name && !more.length && Object.hasOwn(files, name) ? name : null;
}
