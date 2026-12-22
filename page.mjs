import { loadPsh } from "./engine/psh.mjs";
import { splitSteps } from "./engine.mjs";
import { failed, toLines } from "./links.mjs";
import { files, main } from "./cases.mjs";

const TIME = 3000, SHOW = 200;
const $ = (id) => document.getElementById(id);
const compile = (url) => WebAssembly.compileStreaming(fetch(url));
const [module, parser] = await Promise.all([compile("engine/psh.wasm"), compile("engine/psh-parser.wasm").then((m) => loadPsh(m))]);

// One Worker per job, so a stuck job can be ended without freezing the page.
function work(message) {
  return new Promise((resolve) => {
    const w = new Worker("worker.mjs", { type: "module" }), chunks = [];
    const end = (r) => {
      clearTimeout(timer);
      w.terminate();
      const stdout = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
      chunks.reduce((at, c) => (stdout.set(c, at), at + c.length), 0);
      resolve({ stdout, ...r });
    };
    const timer = setTimeout(() => end({ status: "timeout" }), TIME);
    w.onerror = (e) => end({ status: "failed", error: e.message });
    w.onmessage = ({ data }) => {
      if (data.chunk) chunks.push(data.chunk);
      else if (data.full) end({ status: "truncated" });
      else end({ status: "ok", ...data.done });
    };
    w.postMessage({ module, files, ...message });
  });
}

let run = 0;
async function show(pipeline) {
  const id = ++run, started = performance.now();
  $("command").textContent = pipeline;
  $("columns").replaceChildren();
  $("warning").textContent = "";
  $("status").textContent = "Running…";
  const steps = splitSteps(parser, pipeline).map((source) => ({ source }));
  let stdin = new Uint8Array();
  for (const s of steps) {
    s.stdin = stdin;
    Object.assign(s, await work({ job: "step", command: s.source, stdin }));
    if (id !== run) return;
    stdin = s.stdout;
    s.lines = toLines(s.stdout);
    draw(s, steps);
  }
  $("status").textContent = `Finished in ${Math.round(performance.now() - started)} ms. Finding links…`;
  const whole = await work({ job: "whole", command: pipeline });
  if (id !== run) return;
  steps.forEach((s, i) => {
    if (s.status === "ok") return;
    s.note.textContent = "This step never stops by itself. Its first lines are shown." +
      (whole.codes?.[i] === 141 ? " In a real shell, the next step stops it." : "");
  });
  const last = steps.at(-1).stdout;
  if (whole.status !== "ok") $("warning").textContent = "The whole command did not finish.";
  else if (steps.every((s) => s.status === "ok") && String(whole.stdout) !== String(last))
    $("warning").textContent = "Warning: running the whole command at once gives a different result.";
  for (const [i, s] of steps.entries()) {
    if (i === 0 || steps[i - 1].status !== "ok" || s.status !== "ok" || failed(s)) continue;
    s.from = (await work({ job: "links", command: s.source, stdin: s.stdin, output: s.stdout })).from;
    if (id !== run) return;
    if (!s.from) s.note.textContent += " Rewritten: links not available for this step.";
  }
  $("status").textContent += " Done. Click a line to follow it.";
}

function draw(s, steps) {
  const col = document.createElement("section"), title = document.createElement("h2"), info = document.createElement("p");
  const list = document.createElement("ol");
  s.note = document.createElement("p");
  title.textContent = s.source;
  const n = steps.indexOf(s), count = n ? `${steps[n - 1].lines.length} lines in, ` : "";
  info.textContent = `${count}${s.status === "ok" ? "" : "at least "}${s.lines.length} lines out` + (s.code ? ` (exit code ${s.code})` : "");
  if (s.stderr) s.note.textContent = "Error: " + s.stderr;
  if (s.missing?.length) s.note.textContent = "Command not found: " + s.missing.join(", ");
  s.items = s.lines.slice(0, SHOW).map((text, i) => {
    const li = document.createElement("li"), b = document.createElement("button");
    b.textContent = text === "" ? "(empty line)" : text; // always text, never HTML
    b.onclick = () => follow(steps, n, i);
    li.append(b);
    list.append(li);
    return b;
  });
  s.picked = document.createElement("p");
  col.append(title, info, s.note, s.picked, list);
  $("columns").append(col);
}

function follow(steps, n, i) {
  const marks = steps.map(() => new Set());
  marks[n].add(i);
  for (let k = n; k > 0 && steps[k].from; k--) for (const o of marks[k]) for (const x of steps[k].from[o]) marks[k - 1].add(x);
  for (let k = n + 1; k < steps.length && steps[k].from; k++)
    steps[k].from.forEach((src, o) => src.some((x) => marks[k - 1].has(x)) && marks[k].add(o));
  steps.forEach((s, k) => {
    s.items.forEach((b, j) => b.setAttribute("aria-pressed", marks[k].has(j)));
    s.picked.textContent = marks[k].size ? `▶ ${marks[k].size} selected` : k > n ? "This line does not get this far." : "";
    if (marks[k].size && k !== n) s.items[Math.min(...marks[k])]?.scrollIntoView({ block: "nearest" });
  });
}

main.forEach((p, i) => {
  const b = document.createElement("button");
  b.textContent = `Pipeline ${i + 1}`;
  b.onclick = () => show(p);
  $("choose").append(b);
});
show(main[0]);
