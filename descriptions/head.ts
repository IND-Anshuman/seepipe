import type { Describe } from "../src/view/describe.ts";

export default (({ value }) => {
  const bytes = value("-c"), n = value("-n") ?? "10";
  if (bytes) return `Keeps the first ${bytes} bytes.`;
  const count = n.replace("-", ""), lines = count === "1" ? "line" : `${count} lines`;
  return n.startsWith("-") ? `Drops the last ${lines}.` : `Keeps the first ${lines}.`;
}) satisfies Describe;
