// node --test links.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadPsh } from "./engine/psh.mjs";
import { files, main } from "./cases.mjs";
import { runStep, runWhole, splitSteps } from "./engine.mjs";
import { failed, findLinks, toLines } from "./links.mjs";

const wasm = (n) => WebAssembly.compile(readFileSync(new URL(`engine/${n}.wasm`, import.meta.url)));
const [module, parser] = await Promise.all([wasm("psh"), wasm("psh-parser").then((m) => loadPsh(m))]);
const enc = new TextEncoder();
async function links(step, text) {
  const stdin = enc.encode(text);
  const r = await runStep(module, step, { stdin }), { stdout } = r;
  if (failed(r)) return null;
  return findLinks(step, stdin, stdout, async (l) => (await runStep(module, step, { stdin: l })).stdout);
}

test("filters and edits link to the right lines", async () => {
  assert.deepEqual(await links("grep b", "a\nb\nc\nb\n"), [[1], [3]]);
  assert.deepEqual(await links("sed '/^$/d'", "a\n\nb\n"), [[0], [2]]);
  assert.deepEqual(await links("cut -d' ' -f1", "a 1\nb 2\n"), [[0], [1]]);
  assert.deepEqual(await links("grep -o '[0-9]'", "1 2\nx\n3"), [[0], [0], [2]]);
});
test("duplicates, groups and positions", async () => {
  assert.deepEqual(await links("sort", "b\na\nb\n"), [[1], [0], [2]]);
  assert.deepEqual(await links("uniq -c", "a\na\nb\n"), [[0, 1], [2]]);
  assert.deepEqual(await links("head -2", "x\nx\nx\n"), [[0], [1]]);
  assert.deepEqual(await links("tail -1", "x\ny\n"), [[1]]);
});
test("links are refused when they cannot be confirmed", async () => {
  for (const s of ["sed '2d'", "awk '{print NR, $0}'", "awk '{n++} END{print n}'", "sort -u", "awk '!s[$0]++'", "tac"])
    assert.equal(await links(s, "a\nb\na\nc\n"), null, s);
});
test("grep with no match drops every line, which is not a failure", async () => {
  assert.deepEqual(await links("grep zzz", "a\nb\n"), []);
});
test("Windows line endings and a missing final newline", async () => {
  assert.deepEqual(await links("grep b", "a\r\nb\r\nb"), [[1], [2]]);
});
test("following an IP address through pipeline 1 finds exactly its log lines", async () => {
  const steps = splitSteps(parser, main[0]);
  assert.equal(steps.length, 6);
  let stdin = new Uint8Array(), at = null;
  const from = [], out = [];
  for (const s of steps) {
    const { stdout } = await runStep(module, s, { stdin, files });
    if (from.length || out.length) from.push(await findLinks(s, stdin, stdout, async (l) => (await runStep(module, s, { stdin: l })).stdout));
    out.push(toLines(stdout));
    stdin = stdout;
  }
  assert.ok(from.every(Boolean), "every step has links");
  for (const [i, line] of out.at(-1).entries()) {
    const [n, ip] = line.trim().split(" ");
    at = [i];
    for (const f of [...from].reverse()) at = at.flatMap((o) => f[o]);
    assert.equal(at.length, +n);
    assert.ok(at.every((x) => out[0][x].split(" ")[0] === ip));
  }
});
test("yes ends with code 141 when head stops reading", async () => {
  const r = await runWhole(module, main[4]);
  assert.equal(new TextDecoder().decode(r.stdout), "y\ny\ny\n");
  assert.deepEqual(r.codes, [141, 0]);
});
test("steps are split at real pipes only, with emoji and Hindi before them", () => {
  assert.deepEqual(splitSteps(parser, "echo '🙂 नमस्ते' | grep 'a|b' | wc -l"), ["echo '🙂 नमस्ते'", "grep 'a|b'", "wc -l"]);
});
