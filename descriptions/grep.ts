import { code, type Describe } from "../src/view/describe.ts";

export default (({ has, values, operands }) => {
  const patterns = values("-e").length ? values("-e") : operands.slice(0, 1);
  const what = patterns.length ? patterns.map(code).join(" or ") : "a pattern";
  const how = has("-i") ? ", in capital or small letters" : "";
  if (has("-c")) return `Counts the lines that ${has("-v") ? "do not " : ""}match ${what}${how}.`;
  if (has("-o")) return `Prints only the parts that match ${what}${how}.`;
  if (has("-q")) return `Checks if any line matches ${what}, and prints nothing.`;
  if (has("-l")) return `Prints the names of files that contain ${what}.`;
  const around = has("-A", "-B", "-C") ? ", and some lines around them" : "";
  return `${has("-v") ? "Drops" : "Keeps"} lines that match ${what}${how}${around}.`;
}) satisfies Describe;
