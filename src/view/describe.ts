import { parseOptions } from "../parser/options.ts";
import type { Step } from "../parser/types.ts";

/** What a file in descriptions/ gets: the step's words, already taken apart. */
export interface Words {
  has(...names: string[]): boolean;
  /** The value of an option, such as "," for `-d,`. */
  value(...names: string[]): string | undefined;
  /** Every value of an option that is used more than once. */
  values(name: string): string[];
  /** The words that are not options. */
  operands: string[];
}
/** Returns one plain sentence. Put the user's own text in code(). */
export type Describe = (words: Words) => string;

const files = import.meta.glob<Describe>("../../descriptions/*.ts", { eager: true, import: "default" });
export const ALIASES: Record<string, string> = { egrep: "grep", fgrep: "grep", gawk: "awk", "[": "test", sh: "bash", ".": "source" };

/**
 * One plain sentence about a step, or undefined when nobody has written one for its command.
 * `told` collects the options that the sentence looked at, so that they are not explained twice.
 */
export function describeStep(step: Step, told = new Set<string>()): string | undefined {
  const { options, operands } = parseOptions(step) ?? { options: [], operands: [] };
  const find = (names: string[]) => {
    for (const name of names) told.add(name);
    return options.findLast(([name]) => names.includes(name));
  };
  return files[`../../descriptions/${ALIASES[step.command] ?? step.command}.ts`]?.({
    has: (...names) => find(names) !== undefined,
    value: (...names) => find(names)?.[1],
    values: (name) => {
      told.add(name);
      return options.flatMap(([n, v]) => (n === name && v !== undefined ? [v] : []));
    },
    operands: operands.filter((o) => o !== null),
  });
}

/** Marks text from the user's command. The page shows it in the code font. */
export const code = (text: string) => `\`${text.replaceAll("`", "ˋ")}\``;

const SEPARATORS: Record<string, string> = { " ": "space", ",": "comma", "\t": "tab", ":": "colon", ";": "semicolon", "|": "pipe sign" };
export const splitAt = (separator: string) => `Splits each line at every ${SEPARATORS[separator] ?? code(separator)}`;

/** "part 1", or "parts 1,3" for a list or a range. */
export const numbered = (word: string, list: string) => `${word}${/^\d+$/.test(list) ? "" : "s"} ${list}`;
