import type { Describe } from "../src/view/describe.ts";

export default (({ has }) => {
  const counted = [["-l", "lines"], ["-w", "words"], ["-m", "characters"], ["-c", "bytes"]].filter(([option]) => has(option!)).map(([, name]) => name);
  if (has("-L")) return "Finds the length of the longest line.";
  return counted.length ? `Counts ${counted.join(" and ")}.` : "Counts lines, words and bytes.";
}) satisfies Describe;
