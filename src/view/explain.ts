import { parseOptions } from "../parser/options.ts";
import type { Step } from "../parser/types.ts";
import { TEXT_TOOLS } from "../script/find.ts";
import { ALIASES, code, describeStep } from "./describe.ts";

/** A file in data/tools/, or one subcommand in it. See docs/describing-a-command.md for the format. */
export interface Tool {
  does?: string;
  /** Used instead when there is a first word that is not an option. `{1}` stands for that word. */
  with?: string;
  /** The words after the first one belong to another command. */
  wraps?: boolean;
  /** Such as { "-n": "shows line numbers", "-C <folder>": "works in this folder" }. */
  options?: Record<string, string>;
  commands?: Record<string, Tool>;
}

export interface Explained {
  /** undefined when nobody has described the command yet. */
  sentence: string | undefined;
  /** Options that the sentence does not explain. No text means that nobody has described the option yet. */
  options: { name: string; text: string | undefined }[];
}

const files = import.meta.glob<Tool>("../../data/tools/*.json", { eager: true, import: "default" });

export function explainStep(step: Step): Explained {
  if (step.ownFunction) return { sentence: `Runs the function ${code(step.command)} from this command.`, options: [] };
  if (step.sets) {
    const sentence = step.sets.length ? `Sets the variable${step.sets.length > 1 ? "s" : ""} ${step.sets.map(code).join(" and ")}.` : step.writes.length ? "Makes an empty file, or empties the one that is there." : undefined;
    return { sentence, options: [] };
  }
  const tool = files[`../../data/tools/${ALIASES[step.command] ?? step.command}.json`], told = new Set<string>(), sentence = describeStep(step, told);
  const names = (options: Tool["options"]) => new Map(Object.entries(options ?? {}).map(([name, text]) => [name.split(" ")[0]!, text]));
  // The parser knows the options of the text tools better, such as `head -5`, which means `head -n 5`.
  const read = TEXT_TOOLS.has(step.command) && !tool?.wraps ? { used: (parseOptions(step)?.options ?? []).map(([name]) => name), texts: names(tool?.options), sentence: undefined } : readTool(step.args, tool ?? {});
  const options = [...new Set(read.used)].filter((name) => !told.has(name)).map((name) => ({ name, text: read.texts.get(/^-\d+$/.test(name) && !read.texts.has(name) ? "-<number>" : name) }));
  return { sentence: sentence ?? read.sentence, options };

  function readTool(args: Step["args"], tool: Tool) {
    let part = tool, texts = names(tool.options), word: string | undefined;
    const used: string[] = [], takes = (name: string) => Object.keys({ ...tool.options, ...part.options }).find((o) => o.startsWith(`${name} <`));
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg == null) continue;
      if (arg === "--") break;
      if (arg === "-" || !arg.startsWith("-")) {
        if (part === tool && word === undefined && tool.commands && Object.hasOwn(tool.commands, arg)) {
          part = tool.commands[arg]!;
          texts = new Map([...texts, ...names(part.options)]);
          continue;
        }
        word ??= arg;
        if (part.wraps) break;
        continue;
      }
      let name = arg.split("=")[0]!, value = arg.includes("=");
      // -sb means -s -b, unless this tool has long names with one dash, as `find -name` has.
      if (/^-[a-zA-Z]./.test(arg) && !texts.has(name) && ![...texts.keys()].some((k) => /^-[a-z]{2}/.test(k))) {
        let j = 1;
        while (j < arg.length - 1 && /[a-zA-Z\d]/.test(arg[j + 1]!) && !takes(`-${arg[j]}`)) used.push(`-${arg[j++]}`);
        name = `-${arg[j]}`;
        value = j < arg.length - 1;
      }
      used.push(name);
      const taken = takes(name);
      if (taken?.endsWith("<command>")) break;
      if (taken && !value) i++;
    }
    return { used, texts, sentence: part.with && word && word !== "-" ? part.with.replace("`{1}`", () => code(word!)) : (part.does ?? tool.does) };
  }
}
