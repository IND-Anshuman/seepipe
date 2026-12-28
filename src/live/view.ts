import type { Psh } from "../../engine/psh/psh.mjs";
import { sameBytes } from "../engine/run.ts";
import type { Engine, StepResult } from "../engine/types.ts";
import { findLinks } from "../link/links.ts";
import { readStep } from "../parser/parse.ts";
import type { Step } from "../parser/types.ts";
import { needsMore } from "../script/find.ts";
import { toLines, type Column, type View } from "../ui/session.ts";
import { lineStates } from "../view/changes.ts";
import { NO_EFFECTS } from "../view/effects.ts";
import { MAX_SAVED, type LiveCommand } from "./messages.ts";
import type { Tapped } from "./plan.ts";

/**
 * The columns of a pipeline that the agent ran. The lines between the steps are the real ones. The last step is not
 * saved, because that would hide its exit code, so seepipe runs it on the real lines. What it cannot know, it says.
 * `steps` come from the whole command, which knows its own functions. A step that is a loop or a group is undefined.
 */
export async function viewOf(engine: Engine, parser: Psh, pipeline: Tapped, copy: (n: number) => Uint8Array | undefined, state: LiveCommand["state"], steps?: (Step | undefined)[]): Promise<View> {
  const ended = state === "ended" || state === "failed", again = pipeline.inside.some((place) => place === "loop" || place === "function");
  const input = (i: number) => (pipeline.inputs[i] === undefined ? undefined : copy(pipeline.inputs[i]));
  const cut = (data: Uint8Array | undefined) => !!data && data.length >= MAX_SAVED;
  const never = ended && pipeline.steps.every((_, i) => input(i) === undefined);
  const columns: Column[] = [];

  for (const [i, source] of pipeline.steps.entries()) {
    const step: Step = { ...(steps?.[i] ?? readStep(parser, source) ?? { source, span: [0, source.length], command: "", args: [], reads: [], writes: [], safety: "unknown", effects: NO_EFFECTS, varies: false }), index: i };
    const show = (mark: NonNullable<Column["origin"]>["mark"], note?: string, data?: Uint8Array, more: Partial<Column> = {}) =>
      void columns.push({ title: source, step, lines: data ? toLines(data) : [], states: [], origin: { mark, note }, ...more });
    const stdin = input(i), last = i === pipeline.steps.length - 1, saved = last ? undefined : input(i + 1);
    if (never) {
      show("none", "This pipeline did not run.");
      continue;
    }
    if (!last && !saved) {
      show("none", ended ? "Nothing was saved for this step." : "Waiting for its lines…");
      continue;
    }
    if (last && !ended) {
      show("none", state === "running" ? "Shown when the command has ended." : state === "background" ? "The command runs in the background, so seepipe does not know when it has ended." : "seepipe does not know whether the command has ended.");
      continue;
    }

    // seepipe's own program of the same name would give another result than the function.
    const why = step.ownFunction ? "It is a function from this command." : !stdin ? undefined : again ? "It ran in a loop or a function, maybe several times." : cut(stdin) || cut(saved) ? "Only the first 1 MB was saved." : needsMore(parser, source);
    const result = stdin && !why ? await engine.run(source, stdin, {}).catch(() => undefined) : undefined;
    if (last) {
      // An exit code of 1 is normal, such as `grep` without a match. An error message is not.
      if (!result || result.status !== "ok" || result.stderr) show("none", `${why ?? "seepipe cannot run this step."} Its result is in the agent's own output.`);
      else show("calculated", undefined, result.stdout, await linked(step, stdin!, result, columns.at(-1)!));
      continue;
    }
    const same = result?.status === "ok" && sameBytes(result.stdout, saved!);
    const about = cut(saved) ? "These are the first 1 MB. There was more." : i === 0 || same ? undefined : `Lines cannot be followed through this step. ${why ?? "The result of seepipe is not the same as the real one."}`;
    show("real", about, saved, same && i ? await linked(step, stdin!, { ...result, stdout: saved! }, columns.at(-1)!) : {});
  }
  return { columns, phase: "done", milliseconds: 0, warning: false };

  async function linked(step: Step, stdin: Uint8Array, result: StepResult, before: Column): Promise<Partial<Column>> {
    const links = await findLinks(engine, step, stdin, result, {});
    return { result, links, states: links.input === null ? lineStates(links, before.lines, toLines(result.stdout)) : [] };
  }
}
