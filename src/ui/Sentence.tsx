import { visible } from "../view/visible.ts";

/** A sentence of ours. The user's own text in it is between backticks, and gets the code font. */
export function Sentence({ text }: { text: string }) {
  return <>{text.split("`").map((part, i) => (i % 2 ? <code key={i}>{visible(part)}</code> : part))}</>;
}
