import type { Problem } from "../parser/types.ts";

interface Props {
  value: string;
  onChange(value: string): void;
  onRun(): void;
  problem: Problem | undefined;
  ready: boolean;
}

/**
 * A textarea cannot underline part of its text. So the same text lies behind it, invisible except for the
 * underline. That copy also makes the box as tall as its content.
 */
export function CommandBox({ value, onChange, onRun, problem, ready }: Props) {
  const mistake = value.trim() ? problem : undefined;
  const [start, end] = mistake?.span ?? [0, 0];
  return (
    <form class="command" onSubmit={(e) => (e.preventDefault(), onRun())}>
      <label for="command">Pipeline</label>
      <div class="box">
        <div class="copy" aria-hidden="true">
          {value.slice(0, start)}
          {mistake && <mark>{value.slice(start, end).trim() ? value.slice(start, end) : " "}</mark>}
          {value.slice(end)}
          {"\n"}
        </div>
        <textarea
          id="command"
          rows={1}
          value={value}
          spellcheck={false}
          autocapitalize="off"
          autocomplete="off"
          aria-describedby="problem"
          aria-invalid={mistake && !mistake.incomplete ? true : undefined}
          onInput={(e) => onChange(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) onRun();
          }}
        />
      </div>
      <button type="submit" disabled={!ready} title="Ctrl + Enter">Run</button>
      <p id="problem" aria-live="polite">
        {problem && (
          <>
            <strong>{problem.message}</strong> {problem.hint}
          </>
        )}
      </p>
    </form>
  );
}
