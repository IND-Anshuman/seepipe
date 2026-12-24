import { visible } from "../view/visible.ts";
import type { Column } from "./session.ts";

export interface Selection {
  column: number;
  line: number;
}
interface Props {
  columns: Column[];
  path: (number[] | null)[] | undefined;
  selection: Selection | undefined;
  linking: boolean;
  onClear(): void;
}

const name = (c: Column) => c.step?.command || c.title;

/** Says in words what the coloured path shows. On a phone it stays at the top of the screen. */
export function FollowedPath({ columns, path, selection, linking, onClear }: Props) {
  if (!path || !selection) return <p class="followed">{linking ? "Working out where each line came from…" : "Click a line below to follow it. With the keyboard, use the arrow keys and Enter."}</p>;
  return (
    <div class="followed" data-active>
      <p role="status">
        Following <q>{visible(columns[selection.column]?.lines[selection.line] ?? "").trim()}</q>
      </p>
      <ol>
        {columns.map((c, k) => {
          const lines = path[k];
          return (
            <li key={k} aria-current={k === selection.column || undefined}>
              <b>{name(c)}</b> {lines == null ? "unknown" : lines.length ? `${lines.length.toLocaleString("en")} line${lines.length === 1 ? "" : "s"}` : "not here"}
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={onClear} title="Escape">Stop following</button>
    </div>
  );
}
