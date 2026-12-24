import { code, type Describe } from "../src/view/describe.ts";

export default (({ has, operands }) => {
  const files = operands.filter((o) => o !== "-").map(code), numbers = has("-n", "-b") ? " and numbers the lines" : "";
  if (!files.length) return numbers ? "Numbers the lines." : "Passes every line on.";
  return files.length === 1 ? `Reads ${files[0]}${numbers}.` : `Reads ${files.join(" and ")}, one after the other.`;
}) satisfies Describe;
