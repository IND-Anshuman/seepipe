import { useState } from "preact/hooks";

interface Props {
  /** The file name, or "" for text that is piped in. */
  name: string;
  text: string;
  isSample: boolean;
  /** The command whose output goes here, when it is known. */
  outputOf?: string;
  onChange(text: string): void;
}

export const countLines = (n: number) => `${n.toLocaleString("en")} line${n === 1 ? "" : "s"}`;

export function SampleText({ name, text, isSample, outputOf, onChange }: Props) {
  // Only decides how the box starts. If it followed the text, it would close after the first letter.
  const [startsOpen] = useState(!text);
  const label = name || (outputOf ? `Output of ${outputOf}` : "Text for the first step");
  return (
    <details open={startsOpen}>
      <summary>
        <strong>{label}</strong> {text ? countLines(text.replace(/\n$/, "").split("\n").length) : "is empty"}
        {text && isSample ? ", sample text. Open to use your own" : ""}
      </summary>
      <textarea
        data-name={name}
        aria-label={label}
        value={text}
        rows={8}
        spellcheck={false}
        placeholder={name ? `Paste the content of ${name} here` : outputOf ? "Run this command yourself, and paste what it prints" : "Paste your text here"}
        onInput={(e) => onChange(e.currentTarget.value)}
      />
    </details>
  );
}
