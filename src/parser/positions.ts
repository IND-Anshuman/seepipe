import type { Span } from "./types.ts";

/**
 * Returns a function that turns psh's UTF-8 byte positions into JavaScript string positions.
 * They differ after any character outside plain English: "é" is 2 bytes but 1 string position.
 */
export function byteToString(source: string): (span: Span) => Span {
  const at: number[] = [];
  let index = 0;
  for (const char of source) {
    const code = char.codePointAt(0)!;
    const size = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    for (let i = 0; i < size; i++) at.push(index);
    index += char.length;
  }
  at.push(index);
  return ([start, end]) => [at[start] ?? index, at[end] ?? index];
}
