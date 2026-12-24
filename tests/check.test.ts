import { expect, test } from "vitest";
import { checkStep, type Coverage, type Difference } from "../src/parser/check.ts";
import { optionsOf } from "../src/parser/options.ts";
import { parsePipeline } from "../src/parser/parse.ts";
import { parser } from "./helpers.ts";

const step = (source: string) => {
  const r = parsePipeline(parser, source);
  if (!r.ok) throw new Error(r.problem.message);
  return r.steps[0]!;
};
test.each([
  ["sort -rn f", ["-n", "-r"]], ["sort -t, -k2,2nr -k 1 f", ["-k", "-k:nr", "-t"]], ["head -5", ["-n"]], ["head -n -5", ["-n"]], ["tail -n +2", ["-n"]],
  ["cut -d' ' -f1,3", ["-d", "-f"]], ["cut -d , -f 1", ["-d", "-f"]], ["cut --delimiter=, -f1", ["--delimiter", "-f"]], ["awk -F, -v n=1 '{print -1}' f", ["-F", "-v"]],
  ["grep -A1 -B 2 -- -x f", ["-A", "-B"]], ["sort - -r", ["-r"]], ["uniq", []], ["head -c5", ["-c"]],
])("options of %s", (source, expected) => expect(optionsOf(step(source))).toEqual(expected));
test("options hidden in a variable are not known", () => expect(optionsOf(step("sort $flags"))).toBeNull());

const coverage: Coverage = {
  sort: { options: ["-n", "-r"], exact: ["sort -n f"] },
  awk: { options: ["-F"], exact: ["awk -F, '{print $1}'"] },
  cut: { options: ["-c", "-f"], exact: [] },
};
const differences: Difference[] = [{ command: "cut", pattern: " -c", kind: "different", explanation: "Counts characters.", steps: [] }];
const check = (source: string) => checkStep(step(source), coverage, differences).state;
test.each([
  ["sort -nr f", "checked"], ["sort f", "checked"], ["sort -h f", "unchecked"], ["sort $x", "unchecked"], ["made-up f", "unchecked"],
  // An awk program can do anything, so tested options alone say little about it.
  ["awk -F, '{print $1}'", "checked"], ["awk -F, '{print $2}'", "options-only"], ["awk -v x=1 '{print $2}'", "unchecked"],
  ["cut -c1-3", "known-difference"], ["cut -f1", "checked"],
])("%s is %s", (source, state) => expect(check(source)).toBe(state));
test("a known difference comes with its explanation", () =>
  expect(checkStep(step("cut -c1"), coverage, differences).explanation).toBe("Counts characters."));
