import { useState } from "preact/hooks";
import type { Psh } from "../../engine/psh/psh.mjs";
import { readStep } from "../parser/parse.ts";
import type { Label, Pipeline } from "../script/find.ts";
import { Explanation } from "./Explanation.tsx";
import { Sentence } from "./Sentence.tsx";

const PAGE = 50;
const LABELS: Record<Label, string> = { ready: "✓ Ready", "needs-text": "✎ Needs text", "cannot-run": "✕ Cannot run here" };
const PLACES: Record<string, string> = { loop: "in a loop", condition: "in a condition", function: "in a function", group: "in a group", "$(…)": "inside $(…)", "<(…)": "inside <(…)" };

const places = ({ line, inside }: Pipeline) => [`Line ${line.toLocaleString("en")}`, ...new Set(inside.map((p) => PLACES[p]))].join(", ");

interface Props {
  parser: Psh;
  pipelines: Pipeline[];
  onChoose(index: number): void;
}

/** Every pipeline of a script. The script itself never runs. */
export function PipelineList({ parser, pipelines, onChoose }: Props) {
  const [limit, setLimit] = useState(PAGE), more = Math.min(PAGE, pipelines.length - limit);
  return (
    <section class="pipelines" aria-label="Pipelines in this script">
      <h2>{pipelines.length.toLocaleString("en")} pipeline{pipelines.length === 1 ? "" : "s"} in this script</h2>
      <p>The script itself never runs. Choose a pipeline to see what each of its steps does.</p>
      <ol>
        {pipelines.slice(0, limit).map((p, i) => (
          <li key={i}>
            <p class="place">{places(p)}</p>
            <pre><code>{p.source}</code></pre>
            <p class="label"><strong>{LABELS[p.label]}</strong> <Sentence text={need(p)} /></p>
            {p.label === "cannot-run" ? (
              <details data-pipeline={i}>
                <summary>Read the steps</summary>
                <Steps parser={parser} steps={p.steps} />
              </details>
            ) : (
              <button type="button" data-pipeline={i} onClick={() => onChoose(i)}>{p.label === "ready" ? "See every step" : "Paste its text"}</button>
            )}
          </li>
        ))}
      </ol>
      {more > 0 && <button type="button" onClick={() => setLimit(limit + PAGE)}>Show {more} more</button>}
    </section>
  );
}

function need({ label, paste, reason }: Pipeline): string {
  if (label === "ready") return "";
  if (label === "cannot-run") return reason!;
  return paste === undefined ? "Paste the text that it reads, then run it." : "Paste the output of the first step, then run the rest.";
}

export function Steps({ parser, steps }: { parser: Psh; steps: string[] }) {
  return (
    <ol>
      {steps.map((source, i) => {
        const step = readStep(parser, source);
        // Only a single command can be looked up.
        return <li key={i}><code>{source}</code> {step ? <Explanation step={step} /> : <p>This step is a loop, a group, or text from the script itself.</p>}</li>;
      })}
    </ol>
  );
}

interface ChosenProps {
  pipeline: Pipeline;
  number: number;
  count: number;
  onBack(): void;
}

/** Shown in place of the list, while one of its pipelines is in the command box. */
export function ChosenPipeline({ pipeline, number, count, onBack }: ChosenProps) {
  return (
    <p class="chosen">
      <button type="button" data-back onClick={onBack}>Back to the script</button> Pipeline {number.toLocaleString("en")} of {count.toLocaleString("en")}. {places(pipeline)}.
      {pipeline.paste !== undefined && <> Its first step, <code>{pipeline.paste}</code>, does not run here.</>}
    </p>
  );
}
