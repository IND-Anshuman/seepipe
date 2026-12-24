// Asks the real GNU tools, in a pinned Debian container, for the right answer to every step.
// Run it after changing an example or a case: npm run golden
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadNodeEngine } from "../src/engine/node.ts";
import { pipelines } from "../tests/golden/cases.ts";
import { compareAll, coverageOf, filesOf, stepsOf, type Golden } from "./compare.ts";
import { loadExamples } from "./examples.ts";

const IMAGE = "seepipe-gnu";
const base64 = (data: string | Uint8Array) => Buffer.from(data).toString("base64");
const path = (name: string) => fileURLToPath(new URL(`../${name}`, import.meta.url));
execFileSync("docker", ["build", "-q", "-t", IMAGE, path("tests/golden")], { stdio: ["ignore", "ignore", "inherit"] });

const all = [...loadExamples().map((e) => e.command), ...pipelines];
// One script for all steps, so the container starts only once.
let script = `export LC_ALL=C.UTF-8
for t in sort grep sed awk jq column; do $t --version | head -1; done; echo ---\n`;
for (const pipeline of all) {
  // Every step starts with only the sample files, as in seepipe.
  const files = Object.entries(filesOf(pipeline)).map(([name, data]) => `echo ${base64(data)} | base64 -d > '${name}'`).join("; ");
  script += `fresh() { rm -rf /work; mkdir /work; cd /work; ${files}; }\n: > /tmp/in\n`;
  for (const { source } of stepsOf(pipeline))
    script += `fresh; echo ${base64(source)} | base64 -d > /tmp/step; bash /tmp/step < /tmp/in > /tmp/out 2> /dev/null; echo "$? $(base64 -w0 /tmp/out)"; cp /tmp/out /tmp/in\n`;
}
const output = execFileSync("docker", ["run", "--rm", "-i", "--network", "none", IMAGE, "bash"], { input: script, maxBuffer: 1e8, encoding: "utf8" });
const [tools, answers] = output.split("\n---\n").map((part) => part.trimEnd().split("\n"));

const runs = all.map((pipeline) => ({
  pipeline,
  steps: stepsOf(pipeline).map(({ source }) => {
    const [exitCode, data = ""] = answers!.shift()!.split(" "), bytes = Buffer.from(data, "base64"), text = bytes.toString();
    return { source, exitCode: Number(exitCode), ...(Buffer.from(text).equals(bytes) ? { text } : { base64: data }) };
  }),
}));
if (answers!.length) throw new Error(`The container printed ${answers!.length} lines too many.`);
const golden: Golden = { tools: tools!, runs };
const save = (name: string, data: unknown) => writeFileSync(path(name), JSON.stringify(data, null, 1) + "\n");
save("tests/golden/gnu.json", golden);

const engine = await loadNodeEngine();
const compared = await compareAll(engine, golden);
engine.close();
save("src/data/coverage.json", coverageOf(compared));
const wrong = compared.filter((c) => !c.same);
console.log(`${compared.length} steps compared with GNU: ${compared.length - wrong.length} the same, ${wrong.length} different.`);
for (const w of wrong) console.log(`- ${w.source}\n    GNU     ${JSON.stringify(Buffer.from(w.gnu).toString().slice(0, 110))}\n    seepipe ${w.unsupported ? "unsupported: " + w.stderr.trim() : JSON.stringify(Buffer.from(w.ours).toString().slice(0, 110)) + " " + w.stderr.trim()}`);
