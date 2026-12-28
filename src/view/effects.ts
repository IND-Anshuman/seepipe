import type { Classified, Classification } from "../../engine/psh/psh.mjs";

export type Effect = "changes" | "git" | "network" | "unknown";
export interface Effects { marks: Effect[]; files: string[] }

export const NO_EFFECTS: Effects = { marks: [], files: [] };

const ORDER: Effect[] = ["changes", "git", "network", "unknown"];
/** The kinds that psh gives a command. A kind that is not here, also one that psh adds later, is unknown. */
const KINDS: Record<string, Effect[]> = { mutate: ["changes"], install: ["changes"], vcs: ["git"], network: ["network"], read: [], "long-running": [] };
/** What the commands may change, from their kinds and the files they write. It never says that something is safe. */
export function effectsOf(commands: Classified[], writes: Classification["writes"]): Effects {
  const found = new Set(commands.flatMap((c) => c.categories.flatMap((kind) => KINDS[kind] ?? ["unknown"])));
  // psh takes the mode of `chmod` and the owner of `chown` for a file.
  const noFiles = commands.filter((c) => (c.name === "chmod" || c.name === "chown") && !c.words.some((w) => w.value?.startsWith("--reference")))
    .map((c) => c.words.slice(1).find((w) => !w.value?.startsWith("-") || (c.name === "chmod" && /^-[rwxXst]+$/.test(w.value)))?.span[0]);
  // `{}` is the place where `find -exec` puts each name.
  const files = writes.flatMap(({ path, span }) => (path === null || path === "{}" || noFiles.includes(span[0]) ? [] : [path]));
  return { marks: ORDER.filter((e) => found.has(e)), files: [...new Set(files)] };
}
