export interface Found {
  /** How many lines of each column contain the text. */
  counts: number[];
  /** The first column that no longer has it, or null. */
  lostAt: number | null;
}

/** Capital and small letters are treated alike, because `tr A-Z a-z` does not make a word disappear. */
export const contains = (line: string, text: string) => line.toLowerCase().includes(text.toLowerCase());

export function search(columns: string[][], text: string): Found {
  const counts = columns.map((lines) => lines.filter((l) => contains(l, text)).length);
  const last = counts.findLastIndex((n) => n > 0);
  return { counts, lostAt: last < 0 || last === counts.length - 1 ? null : last + 1 };
}
