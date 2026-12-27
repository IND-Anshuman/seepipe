import { useMemo } from "preact/hooks";
import type { Step } from "../parser/types.ts";
import { explainStep } from "../view/explain.ts";
import { visible } from "../view/visible.ts";
import { REPOSITORY } from "./repository.ts";
import { Sentence } from "./Sentence.tsx";

/** What a step does, with a few words for each option that the sentence does not cover. */
export function Explanation({ step }: { step: Step }) {
  const { sentence, options } = useMemo(() => explainStep(step), [step]);
  const known = options.filter((o) => o.text !== undefined), missing = options.filter((o) => o.text === undefined);
  // The address is always the same. It must not tell GitHub what somebody pasted.
  const add = <a href={`${REPOSITORY}/blob/main/docs/describing-a-command.md`}>Add one</a>;
  return (
    <>
      {sentence !== undefined ? <p><Sentence text={sentence} /></p> : <p>seepipe has no description of this command yet. {add}</p>}
      {known.map((o) => <p key={o.name} class="options"><code>{visible(o.name)}</code> {o.text}</p>)}
      {sentence !== undefined && missing.length > 0 && <p class="options">No description yet: {missing.map((o, i) => <>{i > 0 && ", "}<code>{visible(o.name)}</code></>)}. {add}</p>}
    </>
  );
}
