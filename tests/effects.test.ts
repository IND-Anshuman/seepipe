import { expect, test } from "vitest";
import type { Classified } from "../engine/psh/psh.mjs";
import { readStep } from "../src/parser/parse.ts";
import { effectsOf } from "../src/view/effects.ts";
import { parser } from "./helpers.ts";

const of = (source: string) => readStep(parser, source)!.effects;
test.each([
  ["rm -rf dist", ["changes"], ["dist"]], ["mv a b", ["changes"], ["a", "b"]], ["sed -i s/a/b/ f", ["changes"], ["f"]],
  ["echo a > f", ["changes"], ["f"]], ["> f", ["changes"], ["f"]], ["kill 1", ["changes"], []], ["docker rm x", ["changes"], []],
  ["npm install", ["changes", "network"], []], ["git commit -m x", ["git"], []], ["git reset --hard", ["git"], []],
  ["git push", ["git", "network"], []], ["gh pr create", ["git", "network"], []], ["curl http://a", ["network"], []],
  ["node a.js", ["unknown"], []], ["npm test 2>&1", ["unknown"], []], ["$cmd x", ["unknown"], []],
  ["ls", [], []], ["git log", [], []], ["ls > /dev/null 2>&1", [], []], ["tail -f a", [], []],
  ["sudo rm x", ["changes", "unknown"], ["x"]], ["timeout 5 rm x", ["changes"], ["x"]], ["bash -c 'rm x'", ["changes"], ["x"]],
  ["chmod +x a", ["changes"], ["a"]], ["chmod -R 755 a", ["changes"], ["a"]], ["chmod -x a", ["changes"], ["a"]], ["cat > a <<'E'", ["changes"], ["a"]], ["chmod --reference=x y", ["changes"], ["y"]],
  ["chown me a", ["changes"], ["a"]], ["chown app app", ["changes"], ["app"]], ["find . -exec rm {} ';'", ["changes"], []], ['rm "$x"', ["changes"], []],
  ["echo $(rm x)", [], []], // rm has its own place in the tree
])("%s", (source, marks, files) => expect(of(source)).toEqual({ marks, files }));
test("a kind that is new to seepipe is unknown", () =>
  expect(effectsOf([{ categories: ["read", "teleport"] } as Classified], []).marks).toEqual(["unknown"]));
test.each([["X=5", ["X"]], ["X=5 Y=6", ["X", "Y"]], ["> f", []], ["X=5 node a", undefined], ["$cmd", undefined]])("sets of %s", (source, sets) =>
  expect(readStep(parser, source)!.sets).toEqual(sets));
