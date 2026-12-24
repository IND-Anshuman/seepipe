import { code, type Describe } from "../src/view/describe.ts";

export default (({ has, values, operands }) => {
  const scripts = values("-e").length ? values("-e") : operands.slice(0, 1);
  return (scripts.length === 1 && !has("-f") && describe(scripts[0]!.trim(), has("-n"))) || "Edits the lines with a small sed program.";
}) satisfies Describe;

/** Knows the most common forms. Anything else gets no description of its own: a wrong one is worse. */
function describe(script: string, quiet: boolean): string | undefined {
  // s/old/new/g with any separator, and maybe /pattern/ before it
  const swap = /^(?:\/((?:\\.|[^/\\])*)\/)?s([^\w\s\\])((?:\\.|(?!\2).)*)\2((?:\\.|(?!\2).)*)\2(g?)[iI]?$/.exec(script);
  if (swap && !quiet) {
    const [, where, , before, after, every] = swap as unknown as string[];
    const what = every ? `every ${code(before!)}` : where ? `the first ${code(before!)}` : after ? `the first ${code(before!)} in each line` : code(before!);
    const text = after ? `replaces ${what} with ${code(after)}` : `removes ${what}${every || where ? "" : " from each line"}`;
    return where ? `On lines that match ${code(where)}, ${text}.` : `${text[0]!.toUpperCase()}${text.slice(1)}.`;
  }
  const [, lines, pattern, action] = /^(?:(\d+(?:,\d+)?)|\/((?:\\.|[^/\\])*)\/)([dp])$/.exec(script) ?? [];
  if (!action || (action === "p") !== quiet) return undefined;
  if (pattern === "^$") return action === "d" ? "Removes blank lines." : "Keeps only blank lines.";
  const what = lines ? `line${lines.includes(",") ? "s" : ""} ${lines}` : `lines that match ${code(pattern!)}`;
  return `${action === "d" ? "Removes" : "Keeps only"} ${what}.`;
}
