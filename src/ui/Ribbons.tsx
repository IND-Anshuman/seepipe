import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import type { Column } from "./session.ts";

const MOST = 300;

interface Props {
  box: RefObject<HTMLDivElement | null>;
  columns: Column[];
  path: (number[] | null)[] | undefined;
}

/**
 * Draws the followed path between the columns, like dye in water. Several lines that merge into one look like
 * streams that flow together. It only repeats what the marked lines say, so screen readers skip it.
 */
export function Ribbons({ box, columns, path }: Props) {
  const [shapes, setShapes] = useState<string[]>([]);

  useLayoutEffect(() => {
    const root = box.current;
    if (!root || !path) return setShapes([]);
    const draw = () => setShapes(measure(root, columns, path));
    draw();
    const resize = new ResizeObserver(draw);
    resize.observe(root);
    // Lists scroll on their own. "true" is needed because scroll events do not bubble.
    root.addEventListener("scroll", draw, { capture: true, passive: true });
    return () => {
      resize.disconnect();
      root.removeEventListener("scroll", draw, true);
    };
  }, [columns, path]);

  return <svg class="ribbons" aria-hidden="true">{shapes.map((d, i) => <path key={i} d={d} />)}</svg>;
}

function measure(root: HTMLElement, columns: Column[], path: (number[] | null)[]): string[] {
  const origin = root.getBoundingClientRect(), shapes: string[] = [];
  const lists = columns.map((_, k) => root.querySelector<HTMLElement>(`ol[data-column="${k}"]`));
  const boxes = lists.map((list) => list?.getBoundingClientRect());
  /** Where a line is. A line that is scrolled out of sight is drawn at the edge of its list. */
  const place = (k: number, line: number) => {
    const row = lists[k]?.children[line]?.getBoundingClientRect(), list = boxes[k];
    if (!row || !list) return null;
    const inside = (y: number) => Math.min(Math.max(y, list.top), list.bottom) - origin.top;
    return { left: list.left - origin.left, right: list.right - origin.left, top: inside(row.top), bottom: inside(row.bottom) };
  };
  for (let k = 1; k < columns.length; k++) {
    const sources = new Set(path[k - 1] ?? []);
    for (const to of path[k] ?? [])
      for (const from of columns[k]!.links?.from[to] ?? []) {
        if (!sources.has(from) || shapes.length >= MOST) continue;
        const a = place(k - 1, from), b = place(k, to);
        if (!a || !b || a.right >= b.left) continue; // on a phone the columns are below each other
        const x = (a.right + b.left) / 2;
        // At an edge the height is 0. Keep a thin thread, so that the path does not seem to end.
        const low = Math.max(a.bottom, a.top + 2), end = Math.max(b.bottom, b.top + 2);
        shapes.push(`M${a.right},${a.top}C${x},${a.top} ${x},${b.top} ${b.left},${b.top}V${end}C${x},${end} ${x},${low} ${a.right},${low}Z`);
      }
  }
  return shapes;
}
