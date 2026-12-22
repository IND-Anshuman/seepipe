// Links output lines to input lines. Returns null unless the links are confirmed.
// from[i] lists the input lines that made output line i.
const dec = new TextDecoder("utf-8");
export const toLines = (bytes) => {
  const t = dec.decode(bytes);
  if (t === "") return [];
  const l = t.split("\n");
  if (l.at(-1) === "") l.pop();
  return l;
};
const range = (n, at = 0) => Array.from({ length: n }, (_, i) => [i + at]);
const equal = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function position(a, b) {
  if (equal(a.slice(0, b.length), b)) return range(b.length);
  const at = a.length - b.length;
  return at >= 0 && equal(a.slice(at), b) ? range(b.length, at) : null;
}

// Same lines, same number of times: match the first copy to the first copy, and so on.
function reorder(a, b) {
  if (a.length !== b.length) return null;
  const where = new Map();
  a.forEach((l, i) => where.set(l, [...(where.get(l) ?? []), i]));
  const from = b.map((l) => where.get(l)?.shift());
  return from.includes(undefined) ? null : from.map((i) => [i]);
}

function group(a, b, counted) {
  const runs = [];
  a.forEach((l, i) => (i && a[i - 1] === l ? runs.at(-1).push(i) : runs.push([i])));
  const want = runs.map((r) => (counted ? `${String(r.length).padStart(7)} ` : "") + a[r[0]]);
  return equal(want, b) ? runs : null;
}

// Runs the step on each line alone. Confirmed only if the joined output is the real output.
async function replay(a, b, runLine) {
  if (a.length > 1000) return null;
  const from = [], got = [];
  for (const [i, line] of a.entries()) for (const l of toLines(await runLine(line + "\n"))) { got.push(l); from.push([i]); }
  return equal(got, b) ? from : null;
}

// A failed step has no output to explain. (grep exits with 1 and no error when nothing matches.)
export const failed = (r) => r.code !== 0 && r.stderr !== "";

export async function findLinks(step, input, output, runLine) {
  const a = toLines(input), b = toLines(output), [cmd, ...args] = step.trim().split(/\s+/);
  if (["cat", "head", "tail"].includes(cmd)) return position(a, b);
  if (cmd === "sort") return reorder(a, b);
  if (cmd === "uniq" && (args.length === 0 || equal(args, ["-c"]))) return group(a, b, args.length === 1);
  return replay(a, b, runLine);
}
