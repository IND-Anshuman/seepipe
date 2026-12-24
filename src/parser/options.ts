import type { Step } from "./types.ts";

/** Short options that take a value, so that `-k2` is `-k` with a value but `-rn` is `-r` and `-n`. */
const TAKES_VALUE: Record<string, string> = {
  sort: "ktoST", head: "nc", tail: "nc", cut: "dfcb", uniq: "fsw", grep: "efmABC", egrep: "efmABC", fgrep: "efmABC", sed: "ef", awk: "Fvf", gawk: "Fvf",
  paste: "d", join: "tajoev12", nl: "bdfhilnsvw", seq: "sf", xargs: "nILPdEs", base64: "w", jq: "fL",
};
/** Long options followed by values as separate words. jq is the only common tool that has them. */
const LONG_VALUES: Record<string, Record<string, number>> = {
  jq: { "--arg": 2, "--argjson": 2, "--slurpfile": 2, "--rawfile": 2, "--indent": 1, "--from-file": 1 },
};

export interface Options {
  /** Options in order, such as ["-k", "2"] or ["-r", undefined]. */
  options: [name: string, value: string | undefined][];
  /** The other words: patterns, programs and files. */
  operands: (string | null)[];
}

/** Splits a step's words into options and the rest. null when a variable could hide an option. */
export function parseOptions({ command, args }: Step): Options | null {
  const options: Options["options"] = [], operands: Options["operands"] = [], values = TAKES_VALUE[command] ?? "";
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg == null) return null;
    if (arg === "--") {
      operands.push(...args.slice(i + 1));
      break;
    }
    if (arg.startsWith("--")) {
      const [name, value] = arg.split(/=(.*)/s) as [string, string?];
      options.push([name, value]);
      i += LONG_VALUES[command]?.[name] ?? 0;
    } else if (/^-\d/.test(arg) && (command === "head" || command === "tail")) options.push(["-n", arg.slice(1)]); // head -5
    else if (/^-./.test(arg)) {
      for (let j = 1; j < arg.length; j++) {
        const letter = arg[j]!;
        if (!values.includes(letter)) {
          options.push([`-${letter}`, undefined]);
          continue;
        }
        const value = arg.slice(j + 1) || args[++i];
        if (value == null) return null;
        options.push([`-${letter}`, value]);
        break;
      }
    } else operands.push(arg);
  }
  return { options, operands };
}

/** The names of a step's options, sorted, for comparing with coverage.json. */
export function optionsOf(step: Step): string[] | null {
  const parsed = parseOptions(step);
  if (!parsed) return null;
  const found = new Set<string>();
  for (const [name, value] of parsed.options) {
    found.add(name);
    // `sort -k2,2nr` sorts differently from `sort -k2,2`, so the letters count as well.
    const order = step.command === "sort" && name === "-k" && value!.replace(/[^a-zA-Z]/g, "");
    if (order) found.add(`-k:${[...new Set(order)].sort().join("")}`);
  }
  return [...found].sort();
}
