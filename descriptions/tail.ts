import type { Describe } from "../src/view/describe.ts";

export default (({ value }) => {
  const bytes = value("-c"), n = value("-n") ?? "10";
  if (bytes) return `Keeps the last ${bytes} bytes.`;
  const lines = (count: number) => (count === 1 ? "line" : `${count} lines`);
  return n.startsWith("+") ? `Skips the first ${lines(Number(n) - 1)}.` : `Keeps the last ${lines(Math.abs(Number(n)))}.`;
}) satisfies Describe;
