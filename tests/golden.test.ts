import { afterAll, describe, expect, test } from "vitest";
import { compareAll, coverageOf, type Golden } from "../scripts/compare.ts";
import { loadExamples } from "../scripts/examples.ts";
import { differencesPage } from "../scripts/differences.ts";
import { runPipeline } from "../src/engine/run.ts";
import { checkStep, type Coverage, type Difference } from "../src/parser/check.ts";
import { parsePipeline } from "../src/parser/parse.ts";
import { readFileSync } from "node:fs";
import { bytes, parser, startEngine, text } from "./helpers.ts";
import { pipelines } from "./golden/cases.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const golden: Golden = JSON.parse(read("tests/golden/gnu.json"));
const coverage: Coverage = JSON.parse(read("src/data/coverage.json"));
const differences: Difference[] = JSON.parse(read("src/data/differences.json"));
const engine = await startEngine();
afterAll(() => engine.close());

const steps = await compareAll(engine, golden);
const wrong = steps.filter((s) => !s.same);
const examples = loadExamples();
const parse = (source: string) => {
  const r = parsePipeline(parser, source);
  if (!r.ok) throw new Error(`${source}: ${r.problem.message}`);
  return r.steps;
};

describe("every step gives the same bytes as GNU, or a difference is listed", () => {
  test("GNU's answers cover the current examples and cases, and nothing else", () => {
    // Only a new example may still be without answers, because asking GNU needs Docker.
    // The golden job in ci.yml asks GNU about every example, and fails until the answers are saved.
    const answered = golden.runs.map((r) => r.pipeline);
    expect(answered).toEqual([...examples.map((e) => e.command).filter((c) => answered.includes(c)), ...pipelines]);
  });
  test("no difference is missing from the list", () => {
    const listed = differences.flatMap((d) => d.steps);
    expect(wrong.filter((s) => !listed.includes(s.source)).map((s) => ({ step: s.source, gnu: text(s.gnu), seepipe: text(s.ours), stderr: s.stderr }))).toEqual([]);
  });
  test("no listed difference is out of date", () => {
    const real = wrong.map((s) => s.source);
    expect(differences.flatMap((d) => d.steps).filter((s) => !real.includes(s))).toEqual([]);
  });
  test("a difference is called unsupported only when seepipe says so itself", () => {
    for (const d of differences)
      for (const source of d.steps) expect([source, steps.find((s) => s.source === source)!.unsupported]).toEqual([source, d.kind === "unsupported"]);
  });
  test("every step that differs is marked", () => {
    for (const s of wrong) expect([s.source, checkStep(s.step, coverage, differences).state]).toEqual([s.source, "known-difference"]);
  });
  test("a step that matches is checked, or warns about a difference that depends on the data", () => {
    const depends = differences.filter((d) => d.kind === "different").map((d) => d.explanation);
    for (const s of steps.filter((s) => s.same)) {
      const { state, explanation } = checkStep(s.step, coverage, differences);
      if (state !== "checked") expect(depends, s.source).toContain(explanation);
    }
  });
});

describe("the examples", () => {
  test("there are at least 20", () => expect(examples.length).toBeGreaterThanOrEqual(20));
  test.each(examples)("$title", async (example) => {
    const steps = parse(example.command);
    expect(example.steps).toHaveLength(steps.length); // one sentence per step
    const files = Object.fromEntries(Object.entries(example.files).map(([k, v]) => [k, bytes(v)]));
    const { results, warning } = await runPipeline(engine, example.command, steps, { stdin: bytes(""), files });
    const gnu = golden.runs.find((r) => r.pipeline === example.command)?.steps;
    expect(results.map((r) => [r.status, r.stderr])).toEqual(steps.map(() => ["ok", ""]));
    if (gnu) expect(results.map((r) => [text(r.stdout), r.exitCode])).toEqual(gnu.map((g) => [g.text, g.exitCode]));
    expect(warning).toBeUndefined();
  });
});

test("coverage.json lists what was really compared", () => expect(coverage).toEqual(coverageOf(steps)));
test("docs/differences.md shows the current list", () => expect(read("docs/differences.md")).toBe(differencesPage(differences, golden)));
test("the README lists exactly the commands that are compared with GNU", () => {
  const list = /^One pipeline of simple commands.*?\n\n(.*?)\n\n/ms.exec(read("README.md"))![1]!;
  expect([...list.matchAll(/`([^`]+)`/g)].map((m) => m[1])).toEqual(Object.keys(coverage).sort());
});
