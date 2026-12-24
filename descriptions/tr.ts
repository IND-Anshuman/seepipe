import { code, type Describe } from "../src/view/describe.ts";

const NAMES: Record<string, string> = {
  "A-Z": "capital letters", "[:upper:]": "capital letters", "a-z": "small letters", "[:lower:]": "small letters", "A-Za-z": "letters", "a-zA-Z": "letters", "[:alpha:]": "letters",
  "0-9": "digits", "[:digit:]": "digits", "\\n": "line breaks", "\\r": "Windows line endings", "\\t": "tabs", " ": "spaces", "[:space:]": "spaces and line breaks", ",": "commas", "[:punct:]": "punctuation marks",
};

export default (({ has, operands }) => {
  const [first = "", second] = operands.map((o) => NAMES[o] ?? code(o));
  const what = has("-c", "-C") ? `everything except ${first}` : first;
  if (has("-d")) return `Deletes ${what}.`;
  if (second === undefined) return `Squeezes repeated ${first} into one.`;
  return `Changes ${what} to ${second}${has("-s") ? ", and squeezes repeats into one" : ""}.`;
}) satisfies Describe;
