import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { readStep } from "../src/parser/parse.ts";
import { findPipelines, TEXT_TOOLS, type Pipeline } from "../src/script/find.ts";
import { examples } from "../src/ui/samples.ts";
import { parser, startEngine, text } from "./helpers.ts";

const find = (source: string) => {
  const found = findPipelines(parser, source);
  // Every position must point at exactly the text of its pipeline.
  for (const p of found) expect(source.slice(...p.span)).toBe(p.source);
  return found;
};
const sources = (source: string) => find(source).map((p) => p.source);
const only = (source: string) => {
  const found = find(source);
  expect(found).toHaveLength(1);
  return found[0]!;
};

describe("five real AI commands, chosen by hand before the parser saw them", () => {
  test.each([
    ["python-in-a-heredoc", [["npx vite", "grep -c"], ["timeout 80", "sed 's/\\x1b\\[[0-9;]*m//g'"], ["grep -vE", "head -40"]]],
    ["inside-a-function", [["docker exec", "grep -oE", "head -1", "grep -oE", "sed -n"]]],
    ["inside-a-substitution", [["echo $r", "tr /"]]],
    ["a-loop-as-a-step", [["grep -A16", "head -40"], ["git ls-files", "while read"], ["docker ps", "grep -i"], ["git log", "head -2"]]],
    ["no-pipeline-at-all", []],
  ])("%s", (name, expected) => {
    const script = readFileSync(new URL(`./ai-commands/${name}.sh`, import.meta.url), "utf8");
    expect(find(script).map((p) => p.steps.map((s) => s.trim().split(/\s+/).slice(0, 2).join(" ")))).toEqual(expected);
  });
});

describe("finding pipelines", () => {
  test("finds each one in a list of commands", () => expect(sources("cd x && sort f | uniq; ls | wc -l || true\ncat a | tr a b &")).toEqual(["sort f | uniq", "ls | wc -l", "cat a | tr a b"]));
  test.each([
    ["for f in a b; do cat $f | sort; done", ["loop"]],
    ["while read x; do echo $x | rev; done < f", ["loop"]],
    ["until grep -q a f | cat; do sleep 1; done", ["loop"]],
    ["if grep x f | head; then ls; fi", ["condition"]],
    ["case $x in a) sort f | uniq;; esac", ["condition"]],
    ["f() { sort f | uniq; }", ["function"]],
    ["x=$(git log | head -3)", ["$(…)"]],
    ["x=`git log | head -3`", ["$(…)"]],
    ["diff <(sort a | uniq) b", ["<(…)"]],
    ["(cd x; sort f | uniq)", ["group"]],
    ["f() { for x in a; do y=$(sort $x | uniq); done; }", ["function", "loop", "$(…)"]],
    ["sort f | uniq", []],
  ])("knows the place of the pipeline in %j", (source, inside) => expect(only(source).inside).toEqual(inside));
  test("counts lines from 1", () => expect(find("sort a | uniq\n\n# é 🙂\nsort b | uniq").map((p) => p.line)).toEqual([1, 4]));
  test("finds a pipeline inside a step of another one", () => expect(sources('echo "$(cat f | sort)" | wc -l')).toEqual(['echo "$(cat f | sort)" | wc -l', "cat f | sort"]));
  test.each([
    ["python3 -c \"print('a | b')\""], ["python3 - <<'E'\nx = a | b\nprint('c | d')\nE"], ["cat <<E > f\na | b\nE"], ["sed -i 's|a|b|' f"], ["a || b"], ["case x in a|b) ls;; esac"], ["[[ a =~ b|c ]]"], ["# sort f | uniq"], ["echo a\\|b"],
  ])("a | that is not a pipe does not count: %j", (source) => expect(find(source)).toEqual([]));
  test("finds a pipeline after quoted Python code", () => expect(sources("python3 - <<'E'\nprint('a|b')\nE\nsort f | uniq")).toEqual(["sort f | uniq"]));
  test("a script with a mistake has no list", () => expect(find("for x in a; do sort | uniq")).toEqual([]));
  test("a very long script is still quick", () => {
    const script = "for f in a b; do cat $f | grep 'x|y' | sort -rn | head -5; done\n".repeat(1500), start = performance.now();
    expect(script.length).toBeGreaterThan(90_000);
    expect(find(script)).toHaveLength(1500);
    expect(performance.now() - start).toBeLessThan(5000); // about 0.5 seconds on a quiet laptop
  });
});

describe("labels", () => {
  const told = ({ label, command, paste }: Pipeline) => ({ label, command, paste });
  test.each(["seq 10 | tail -3", "printf 'b\\na\\n' | sort | uniq -c", "echo a,b | tr , '\\n'"])("ready: %s", (source) =>
    expect(told(only(source))).toEqual({ label: "ready", command: source }));

  test.each(["sort names.txt | uniq -c", "grep -i error < app.log | wc -l", "cat a.txt b.txt | sort", "sort a | comm - b", "sort | uniq"])("needs the content of its files, but every step runs: %s", (source) =>
    expect(told(only(source))).toEqual({ label: "needs-text", command: source }));

  test.each([
    ["curl -s https://example.com | grep title | head -3", "curl -s https://example.com", "grep title | head -3"],
    ["git log 2>&1 | head -5", "git log 2>&1", "head -5"],
    ["ls -la | wc -l", "ls -la", "wc -l"], // depends on the computer, so running it here would show something untrue
    ["find . -name '*.ts' | sort", "find . -name '*.ts'", "sort"],
    ["cat $f | sort", "cat $f", "sort"],
    ["cat *.log | sort", "cat *.log", "sort"],
    ["cat a b c d | sort", "cat a b c d", "sort"], // more files than the page has boxes for
    ["cat <<E | sort\nb\na\nE", "cat <<E", "sort"],
    ["for x in b a; do echo $x; done | sort", "for x in b a; do echo $x; done", "sort"],
    ["echo $(date) | cut -c1-3", "echo $(date)", "cut -c1-3"],
    ["npm test |& tail -3", "npm test", "tail -3"],
    ["time sort f | uniq", "sort f", "uniq"],
  ])("needs the output of the first step: %j", (source, paste, command) => expect(told(only(source))).toEqual({ label: "needs-text", paste, command }));

  test.each([
    ["cat f | python3 x.py | head", /`python3`/],
    ["cat f | tac", /`tac`/],
    ["git ls-files | xargs wc -l", /`xargs wc` needs files/],
    ["git log | xargs -n1 git show", /cannot run `git`/],
    ["cat f | head -$N", /`\$N`/],
    ['cat f | grep "${word}s"', /`\$word`/],
    ["cat f | $PAGER", /`\$PAGER`/],
    ["cat f | head -$((n + 1))", /calculat/],
    ["cat f | grep x > out.txt", /file/],
    ["cat f | while read x; do echo $x; done", /loops/],
    ["cat f | grep x *.txt", /files on your computer/],
    ["cat f | grep -c . | tee >(wc)", /command as a file/],
  ])("cannot run here, and says why: %j", (source, reason) => {
    const found = find(source)[0]!;
    expect(told(found)).toEqual({ label: "cannot-run" });
    expect(found.reason).toMatch(reason);
  });

  test("xargs may put words into echo", () => expect(only("seq 3 | xargs -n2 echo a").label).toBe("ready"));
  test("no example needs the output of a program", () => {
    for (const [slug, { command }] of examples) for (const p of find(command)) expect([slug, p.label === "cannot-run" || p.paste]).toEqual([slug, undefined]);
  });
});

test("every text tool is really in the engine", async () => {
  const engine = await startEngine(), names = [...TEXT_TOOLS];
  const { stdout } = await engine.run(`for c in ${names.join(" ")}; do type -t $c > /dev/null || echo $c; done`, new Uint8Array(), {});
  engine.close();
  expect(text(stdout)).toBe("");
});

describe("reading one step for the list", () => {
  test.each([["grep -c x f 2>/dev/null", "grep", ["-c", "x", "f"]], ["head -40 > $S/out", "head", ["-40"]], ["python3 x.py", "python3", ["x.py"]]])("%s", (source, command, args) =>
    expect(readStep(parser, source)).toMatchObject({ source, command, args }));
  test.each([["while read x; do echo $x; done"], ["{ a; b; }"], ["cat <<E"]])("does not guess about %j", (source) => {
    const step = readStep(parser, source);
    expect(step?.command ?? "").toMatch(/^(cat)?$/);
  });
});
