// Compares every step in psh with the real GNU tools in the Debian container.
//   node compare.mjs
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { files, all } from "./cases.mjs";
import { runStep } from "./engine.mjs";

// Every silent difference must have a reason here. Anything else fails the run.
const explained = JSON.parse(readFileSync(new URL("differences.json", import.meta.url)));
const b64 = (s) => Buffer.from(s).toString("base64");

// One script for all steps, so the container starts only once.
let script = "export LC_ALL=C; mkdir /w; cd /w; : > /tmp/empty\n";
for (const [n, d] of Object.entries(files)) script += `echo ${b64(d)} | base64 -d > ${n}\n`;
all.forEach((steps, p) => {
  script += "cp /tmp/empty /tmp/in\n";
  steps.forEach((s, i) => {
    script += `echo ${b64(s)} | base64 -d > /tmp/cmd; bash /tmp/cmd < /tmp/in > /tmp/out 2>/dev/null; c=$?; echo "${p} ${i} $c $(base64 -w0 /tmp/out)"; mv /tmp/out /tmp/in\n`;
  });
});
const r = spawnSync("docker", ["run", "--rm", "-i", "--network", "none", "seepipe-gnu", "bash"], { input: script, maxBuffer: 1e8 });
if (r.status !== 0) throw new Error("container failed: " + r.stderr);
const gnu = r.stdout.toString().trim().split("\n").map((l) => {
  const [p, i, code, out = ""] = l.split(" ");
  return { p: +p, i: +i, code: +code, out: Buffer.from(out, "base64") };
});
if (gnu.length !== all.flat().length) throw new Error(`expected ${all.flat().length} steps, got ${gnu.length}`);

const module = await WebAssembly.compile(readFileSync(new URL("engine/psh.wasm", import.meta.url)));
const count = { same: 0, error: 0, explained: 0, unexplained: 0 }, lines = [];
let stdin = Buffer.alloc(0), mainSame = 0, mainTotal = 0;
for (const g of gnu) {
  if (g.i === 0) stdin = Buffer.alloc(0);
  const cmd = all[g.p][g.i];
  const x = await runStep(module, cmd, { stdin, files }); // always fed GNU's output
  const same = g.out.equals(Buffer.from(x.stdout)) && g.code === x.code;
  if (g.p < 4) { mainTotal++; if (same) mainSame++; }
  const kind = same ? "same" : x.code !== 0 && x.stderr ? "error" : explained[cmd] ? "explained" : "unexplained";
  count[kind]++;
  if (!same) lines.push(`${kind.toUpperCase().padEnd(11)} ${cmd}\n    ${kind === "error" ? x.stderr.trim() : explained[cmd] ?? ""}` +
    (kind === "unexplained" ? `\n    GNU(${g.code}) ${JSON.stringify(g.out.toString().slice(0, 100))}\n    psh(${x.code}) ${JSON.stringify(Buffer.from(x.stdout).toString().slice(0, 100))} ${x.stderr}` : ""));
  stdin = g.out;
}
console.log(lines.join("\n"));
console.log(`\nPipelines 1 to 4: ${mainSame} of ${mainTotal} steps match`);
console.log(`All: ${gnu.length} steps`, count);
process.exit(count.unexplained || mainSame !== mainTotal ? 1 : 0);
