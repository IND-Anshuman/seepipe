import { parseOptions } from "../parser/options.ts";
import type { Step } from "../parser/types.ts";

/** Commands that never wait for piped text. */
const IGNORES_INPUT = new Set(["echo", "printf", "seq", "yes", "date", "ls", "find", "curl", "wget", "true", "false", "mkdir", "touch", "chmod", "rm", "mv", "cp"]);

export const MAX_FILES = 3;

/** The sample texts a pipeline needs: files by name, and whether the first step waits for piped text. */
export function inputsOf(steps: Step[]): { files: string[]; stdin: boolean } {
  const files = new Set<string>();
  let stdin = false;
  for (const step of steps) {
    const names = namesRead(step);
    for (const name of names) if (name !== null && name !== "-" && !/[*?[]/.test(name) && !name.endsWith(".") && !name.endsWith("/")) files.add(name);
    if (step.index === 0 && !IGNORES_INPUT.has(step.command)) stdin = names.length === 0 || names.includes("-");
  }
  return { files: [...files], stdin };
}

/** Commands that work on files that must exist already. For others, such as `tee`, a file they write is new. */
const CHANGES_IN_PLACE = new Set(["sed", "rm", "truncate"]);

function namesRead(step: Step): (string | null)[] {
  if (CHANGES_IN_PLACE.has(step.command)) return [...step.reads, ...step.writes];
  // psh does not tell which files `jq` reads. They come after the filter.
  if (step.command !== "jq" || step.reads.length) return step.reads;
  const parsed = parseOptions(step), filterInFile = parsed?.options.some(([name]) => name === "-f" || name === "--from-file");
  return parsed?.operands.slice(filterInFile ? 0 : 1) ?? [];
}
