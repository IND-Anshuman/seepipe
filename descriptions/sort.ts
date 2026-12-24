import type { Describe } from "../src/view/describe.ts";

export default (({ has, value, values }) => {
  const key = value("-k") ?? "", keys = values("-k").length, letters = key.replace(/[^a-zA-Z]/g, "");
  const is = (letter: string) => has(`-${letter}`) || letters.includes(letter), numeric = is("n") || is("g"), size = is("h");
  let text = "Puts the lines in order";
  if (keys > 1) return `${text} by several parts.`;
  if (keys) text += ` by part ${parseInt(key)}${numeric ? " as a number" : ""}`;
  else if (numeric) text += " by number";
  if (size) text += " by size, such as 4K or 2M";
  if (is("V")) text += " by version number";
  if (is("M")) text += " by month";
  if (is("R")) return "Mixes the lines at random.";
  if (is("r")) text += numeric || size ? ", largest first" : ", last first";
  return `${text}${has("-u") ? " and removes repeated lines" : ""}.`;
}) satisfies Describe;
