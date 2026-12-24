// Writes docs/differences.md from src/data/differences.json: npm run docs
import { readFileSync, writeFileSync } from "node:fs";
import type { Difference } from "../src/parser/check.ts";
import type { Golden } from "./compare.ts";

export function differencesPage(differences: Difference[], golden: Golden): string {
  const section = (kind: Difference["kind"]) =>
    differences.filter((d) => d.kind === kind).map((d) => [`### ${d.command}\n`, `${d.explanation}\n`, ...(d.steps.length ? [d.steps.map((s) => `    ${s}\n`).join("")] : [])].join("\n")).join("\n");
  const total = golden.runs.reduce((n, r) => n + r.steps.length, 0);
  const wrong = golden.runs.flatMap((r) => r.steps).filter((s) => differences.some((d) => d.steps.includes(s.source))).length;
  return `# Where seepipe differs from GNU

<!-- Made by \`npm run docs\` from src/data/differences.json. Do not edit this page by hand. -->

seepipe runs commands in your browser with [psh](https://github.com/earendil-works/psh), not with the GNU tools of a Linux computer.
Our tests run ${total} steps in both and compare every byte. ${total - wrong} are the same. This page lists all ${wrong} that are not, with the reason.
The tests fail if a step differs and is not on this page, or if a step on this page no longer differs.

A command or option that the tests do not cover is marked "unchecked" in seepipe. It may still differ.

Compared with: ${golden.tools.join("; ")}.

## Different output

${section("different")}
## Not available

${section("unsupported")}`;
}

if (import.meta.main) {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  writeFileSync(new URL("../docs/differences.md", import.meta.url), differencesPage(read("../src/data/differences.json"), read("../tests/golden/gnu.json")));
}
