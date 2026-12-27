import { useEffect, useRef } from "preact/hooks";
import type { Step } from "../parser/types.ts";
import type { Found } from "../view/search.ts";
import { ColumnView } from "./ColumnView.tsx";
import type { Selection } from "./FollowedPath.tsx";
import { Ribbons } from "./Ribbons.tsx";
import type { View } from "./session.ts";

interface Props {
  view: View;
  steps: Step[];
  skipped: ReadonlySet<number>;
  path: (number[] | null)[] | undefined;
  selection: Selection | undefined;
  found: Found | undefined;
  wanted: string;
  onSelect(selection: Selection): void;
  onSkip?: (index: number) => void;
}

export function Columns({ view, steps, skipped, path, selection, found, wanted, onSelect, onSkip }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const { columns } = view;

  // Bring the followed lines into view in the other columns, without moving the page.
  useEffect(() => {
    if (!selection || !path) return;
    box.current?.querySelectorAll<HTMLElement>("ol.lines").forEach((list) => {
      const column = Number(list.dataset.column), first = path[column]?.[0];
      if (column === selection.column || first === undefined) return;
      const row = list.children[first] as HTMLElement | undefined;
      if (row) list.scrollTop = row.offsetTop - list.clientHeight / 3;
    });
  }, [selection, path]);

  function onKeyDown(event: KeyboardEvent) {
    const button = (event.target as HTMLElement).closest<HTMLElement>("button[data-line]");
    if (!button) return;
    const column = Number(button.closest<HTMLElement>("ol")!.dataset.column), line = Number(button.dataset.line);
    const list = (c: number) => box.current?.querySelector<HTMLElement>(`ol[data-column="${c}"]`);
    const last = list(column)!.querySelectorAll("button[data-line]").length - 1;
    let to: HTMLElement | null | undefined;
    const row = (c: number, l: number) => list(c)?.querySelector<HTMLElement>(`button[data-line="${l}"]`);
    if (event.key === "ArrowDown") to = row(column, Math.min(line + 1, last));
    else if (event.key === "ArrowUp") to = row(column, Math.max(line - 1, 0));
    else if (event.key === "Home") to = row(column, 0);
    else if (event.key === "End") to = row(column, last);
    else if (event.key === "PageDown") to = row(column, Math.min(line + 10, last));
    else if (event.key === "PageUp") to = row(column, Math.max(line - 10, 0));
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      // Go to the followed line next door, or else to the same height.
      const next = column + (event.key === "ArrowLeft" ? -1 : 1), rows = list(next)?.querySelectorAll<HTMLElement>("button[data-line]");
      to = row(next, path?.[next]?.[0] ?? line) ?? rows?.[rows.length - 1];
    } else return;
    event.preventDefault();
    to?.focus();
  }

  const ran = new Map(columns.map((c, i) => [c.step?.index, i]));
  const show = (i: number) => {
    const c = columns[i]!, next = columns[i + 1]?.links;
    return (
      <ColumnView
        key={c.step ? c.step.index : "input"}
        column={c}
        index={i}
        linesIn={columns[i - 1]?.origin?.mark === "none" ? undefined : columns[i - 1]?.lines.length}
        before={columns[i - 1]?.lines}
        dropped={next && next.input === null ? next.dropped : undefined}
        marked={path?.[i] ?? undefined}
        followed={path !== undefined}
        found={found?.counts[i]}
        lost={found?.lostAt === i}
        wanted={wanted}
        onSelect={onSelect}
        onSkip={onSkip}
      />
    );
  };
  return (
    <div class="scroller">
      <div class="columns" ref={box} onKeyDown={onKeyDown}>
        {ran.has(undefined) && show(0)}
        {steps.map((step) => {
          if (skipped.has(step.index))
            return (
              <section key={step.index} class="column skipped" aria-label={`Step ${step.index + 1}, skipped`}>
                <header>
                  <div class="title">
                    <h2><span>{step.index + 1}</span> <s>{step.source}</s></h2>
                    <button type="button" data-skip={step.index} onClick={() => onSkip?.(step.index)} aria-label={`Put back step ${step.index + 1}`}>Put back</button>
                  </div>
                  <p>Skipped. The lines pass by unchanged.</p>
                </header>
              </section>
            );
          const i = ran.get(step.index);
          return i === undefined ? null : show(i);
        })}
        <Ribbons box={box} columns={columns} path={path} />
      </div>
    </div>
  );
}
