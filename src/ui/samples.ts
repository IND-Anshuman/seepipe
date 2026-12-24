import { parseExample, type Example } from "../examples/format.ts";

const sources = import.meta.glob<string>("../../examples/*.md", { eager: true, query: "?raw", import: "default" });

/** The examples by the name in their address, such as "top-ip-addresses". */
export const examples = new Map<string, Example>();
/** Sample text for well-known file names such as access.log, taken from the examples. */
export const samples = new Map<string, string>();
for (const [path, text] of Object.entries(sources)) {
  const example = parseExample(text);
  examples.set(path.split("/").at(-1)!.slice(0, -3), example);
  for (const [name, content] of Object.entries(example.files)) if (!samples.has(name)) samples.set(name, content);
}
