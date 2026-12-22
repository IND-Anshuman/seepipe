// Runs commands in psh. Used by the Worker (page) and by Node (compare.mjs).
import { loadPsh, MemHost } from "./engine/psh.mjs";

// psh has no `yes`. Without this, a pipeline hides the "command not found" error.
async function yes(ctx) {
  const line = (ctx.args.join(" ") || "y") + "\n";
  for (;;) await ctx.stdout.write(line.repeat(512)); // ends with EPIPE when nobody reads
}

export async function runStep(module, command, { stdin, files = {}, onStdout } = {}) {
  const host = new MemHost();
  host.command("yes", yes);
  for (const [name, data] of Object.entries(files)) host.fs.writeFile("/w/" + name, data);
  const psh = await loadPsh(module, { host });
  const r = await psh.run(command, { cwd: "/w", stdin, onStdout, env: { LC_ALL: "C", PATH: "/usr/bin:/bin" } });
  return { stdout: r.stdoutBytes, stderr: r.stderr, code: r.status, missing: [...new Set(host.missing)], host };
}

// Runs the whole pipeline at once and reports each step's exit code.
export async function runWhole(module, pipeline, options) {
  const r = await runStep(module, pipeline + '\nprintf "%s " "${PIPESTATUS[@]}" > /tmp/codes', options);
  const codes = new TextDecoder().decode(r.host.fs.readFile("/tmp/codes")).trim().split(" ").map(Number);
  return { ...r, codes };
}

// Splits a pipeline with psh's parser. Spans are UTF-8 byte positions.
export function splitSteps(parser, source) {
  const { ok, json } = parser.parse(source, { outline: true });
  if (!ok || !json.ok) throw new Error(json.error?.message ?? "cannot parse");
  const bytes = new TextEncoder().encode(source);
  const rows = json.rows, depth = rows[0].kind === "pipeline" ? 1 : 0;
  return rows.filter((r) => r.depth === depth).map((r) => new TextDecoder().decode(bytes.slice(...r.span)));
}
