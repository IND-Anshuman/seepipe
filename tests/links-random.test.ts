import { expect, test } from "vitest";
import { findLinks, splitLines } from "../src/link/links.ts";
import { parsePipeline } from "../src/parser/parse.ts";
import { bytes, parser, startEngine, text } from "./helpers.ts";

/** Few different words, so equal lines, blank lines and equal neighbours are common. */
const WORDS = ["", " ", "a", "b", "A", "a b", "b a", "1", "2", "10", "a,1", "b,2", "é", "🙂 a", "a\r", "\0a"];

type Line = string;
type Truth = (lines: Line[]) => number[][];
const each = (keep: (line: Line, i: number, all: Line[]) => number): Truth => (all) => all.flatMap((l, i) => Array(keep(l, i, all)).fill([i]));
const all: Truth = (lines) => [lines.map((_, i) => i)];
const groups = (lines: Line[]) => lines.reduce<number[][]>((g, l, i) => (i && lines[i - 1] === l ? g.at(-1)!.push(i) : g.push([i]), g), []);
const same = (lines: Line[], i: number) => lines.flatMap((l, j) => (l === lines[i] ? [j] : []));

/**
 * What each command really does, written without the link finder: for each output line, every input line that
 * played a part. These rules look at positions, so they know the truth even when lines are equal.
 */
const COMMANDS: Record<string, Truth> = {
  "cat": each(() => 1), "head -n 3": each((_, i) => +(i < 3)), "tail -n 2": each((_, i, a) => +(i >= a.length - 2)), "tail -n +2": each((_, i) => +(i > 0)),
  "grep a": each((l) => +l.includes("a")), "grep -v a": each((l) => +!l.includes("a")), "grep -i a": each((l) => +/a/i.test(l)), "grep -x a": each((l) => +(l === "a")),
  "grep -m 1 a": each((l, i, a) => +(l.includes("a") && a.findIndex((x) => x.includes("a")) === i)), "grep -o a": each((l) => l.split("a").length - 1),
  "uniq": groups, "uniq -c": groups, "uniq -d": (l) => groups(l).filter((g) => g.length > 1), "uniq -u": (l) => groups(l).filter((g) => g.length === 1),
  "sort": (l) => [...l.keys()].sort((i, j) => Buffer.compare(bytes(l[i]!), bytes(l[j]!)) || i - j).map((i) => [i]),
  "sort -u": (l) => [...new Set(l)].sort((a, b) => Buffer.compare(bytes(a), bytes(b))).map((x) => same(l, l.indexOf(x))),
  "sed '2d'": each((_, i) => +(i !== 1)), "sed '$d'": each((_, i, a) => +(i < a.length - 1)), "sed 's/a/X/'": each(() => 1), "sed -n 2p": each((_, i) => +(i === 1)), "sed '1!G;h;$!d'": (l) => l.map((_, i) => [l.length - 1 - i]),
  "awk 'NR % 2'": each((_, i) => +(i % 2 === 0)), "awk '!s[$0]++'": each((l, i, a) => +(a.indexOf(l) === i)), "awk 'length'": each((l) => +(l.length > 0)), "awk '{print $1}'": each(() => 1), "awk 'END{print NR}'": all,
  "awk '{s+=$1; print s}'": (l) => l.map((_, i) => l.slice(0, i + 1).map((_, j) => j)), "awk '{print p; p=$0}'": (l) => l.map((_, i) => (i ? [i - 1, i] : [i])),
  "tr a z": each(() => 1), "tr -d '\\n'": all, "cut -d, -f1": each(() => 1), "wc -l": all, "paste -sd,": all, "echo a": () => [[]], "seq 2": () => [[], []],
};

const PARTS = [0, 1, 2, 3];
const names = Object.keys(COMMANDS);

// The parts run at the same time, each with its own engine and its own commands.
test.concurrent.each(PARTS)("no link points to a line that could not have produced it (part %i)", async (part) => {
  /** The same numbers on every run, so a failure can be repeated. */
  let seed = 20261222 + part;
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const engine = await startEngine();
  const count = { linked: 0, none: 0 }, wrong: unknown[] = [];
  for (let n = part; n < 1500; n += PARTS.length) {
    const command = names[n % names.length]!;
    const lines = Array.from({ length: 1 + random(7) }, () => WORDS[random(WORDS.length)]!);
    // No final line break in some inputs. A last blank line would then not be a line at all.
    const input = lines.join("\n") + (random(3) || lines.at(-1) === "" ? "\n" : "");
    const parsed = parsePipeline(parser, command);
    if (!parsed.ok) throw new Error(command);
    const result = await engine.run(command, bytes(input), {});
    const links = await findLinks(engine, parsed.steps[0]!, bytes(input), result, {});
    if (links.method === "none") {
      count.none++;
      continue;
    }
    count.linked++;
    const truth = COMMANDS[command]!(lines), printed = splitLines(result.stdout).length;
    // Equal lines cannot be told apart, so a link may name another copy of the right line.
    const fits = links.from.length === printed && truth.length === printed && links.from.every((from, i) => from.length > 0 && from.every((j) => truth[i]!.some((t) => lines[t] === lines[j])));
    if (!fits) wrong.push({ command, input, output: text(result.stdout), claimed: links.from, truth });
  }
  engine.close();
  expect(wrong).toEqual([]);
  // The test means nothing if hardly anything is linked, or if everything is.
  expect(count.linked).toBeGreaterThan(100);
  expect(count.none).toBeGreaterThan(50);
}, 60_000);
