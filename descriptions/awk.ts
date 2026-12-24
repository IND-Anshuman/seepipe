import { code, numbered, splitAt, type Describe } from "../src/view/describe.ts";

const COMPARE: Record<string, string> = { ">": "more than", "<": "less than", ">=": "at least", "<=": "at most", "==": "equal to", "!=": "not equal to" };

/** Knows the most common forms. Anything else gets a general sentence: a wrong one is worse. */
export default (({ has, value, operands }) => {
  const other = "Runs a small awk program on each line.", program = operands[0]?.trim();
  if (!program || has("-f", "-v")) return other;
  if (/^!\s*\w+\[\$0\]\+\+$/.test(program)) return "Removes repeated lines and keeps the order.";

  const separator = value("-F"), word = separator === undefined ? "word" : "part";
  const split = separator === undefined ? "" : splitAt(separator);
  const sum = /^\{\s*(\w+)\s*\+=\s*\$(\d+)\s*;?\s*\}\s*END\s*\{\s*print\s+(\w+)\s*;?\s*\}$/.exec(program);
  if (sum && sum[1] === sum[3]) return `${split && `${split}. `}Adds up ${word} ${sum[2]} of every line.`;

  // $3 > 100 {print $1, $2}, where either half may be missing
  const [all, field, sign, number, print] = /^(?:\$(\d+)\s*([<>]=?|[!=]=)\s*(-?[\d.]+|"[^"]*"))?\s*(?:\{\s*print\s+(\$\d+(?:\s*,\s*\$\d+)*)\s*;?\s*\})?$/.exec(program) ?? [];
  if (!all || field === "0" || print?.includes("$0")) return other;
  const kept = print && numbered(word, print.replaceAll("$", ""));
  const test = field && `${word} ${field} is ${COMPARE[sign!]} ${number!.startsWith('"') ? code(number!) : number}`;
  if (!test) return split ? `${split} and keeps ${kept}.` : `Keeps ${kept} of each line.`;
  return `${split && `${split}. `}${kept ? `Where ${test}, keeps ${kept}.` : `Keeps lines where ${test}.`}`;
}) satisfies Describe;
