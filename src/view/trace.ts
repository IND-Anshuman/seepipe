import type { Links } from "../link/links.ts";

/**
 * Follows one line through every column. edges[k] links column k to column k + 1.
 * Returns the lines of each column on the path. An empty list means that the line does not get there.
 * null means that nobody can say, because a step in between has no links.
 */
export function trace(edges: (Links | undefined)[], column: number, line: number): (number[] | null)[] {
  const path: (number[] | null)[] = Array(edges.length + 1).fill(null);
  path[column] = [line];
  const usable = (edge: Links | undefined) => (edge && edge.method !== "none" && edge.input === null ? edge : null);
  for (let k = column - 1; k >= 0; k--) {
    const edge = usable(edges[k]), next = path[k + 1];
    if (!edge || !next) break;
    path[k] = sorted(next.flatMap((o) => edge.from[o] ?? []));
  }
  for (let k = column + 1; k < path.length; k++) {
    const edge = usable(edges[k - 1]), before = path[k - 1];
    if (!edge || !before) break;
    const sources = new Set(before);
    path[k] = edge.from.flatMap((from, o) => (from.some((i) => sources.has(i)) ? [o] : []));
  }
  return path;
}

const sorted = (lines: number[]) => [...new Set(lines)].sort((a, b) => a - b);
