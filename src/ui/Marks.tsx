import type { Effect, Effects } from "../view/effects.ts";
import { visible } from "../view/visible.ts";

const TEXTS: Record<Effect, string> = { changes: "⚠ Changes something", git: "⚠ Changes Git or GitHub", network: "⚠ Uses the network", unknown: "? Effect unknown" };
const FILES = 3;

/** What a command may change. There is no mark for "safe", because a program can do more than its name says. */
export function Marks({ effects: { marks, files }, reads }: { effects: Effects; reads?: boolean }) {
  if (!marks.length) return reads ? <span>Only reads</span> : null;
  return (
    <>
      {marks.map((mark) => (
        <span key={mark} class="careful">
          {TEXTS[mark]}
          {mark === "changes" && files.length > 0 && <>: {files.slice(0, FILES).map((f, i) => <>{i > 0 && ", "}<code>{visible(f)}</code></>)}{files.length > FILES && ` and ${files.length - FILES} more`}</>}
        </span>
      ))}
    </>
  );
}
