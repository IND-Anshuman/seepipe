import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { readStep } from "../src/parser/parse.ts";
import { outlineOf, stepOf, type Simple } from "../src/script/outline.ts";
import { explainStep, type Tool } from "../src/view/explain.ts";
import { parser } from "./helpers.ts";

const explain = (source: string) => explainStep(readStep(parser, source)!);
/** The options that are explained next to the sentence. */
const options = (source: string) => Object.fromEntries(explain(source).options.map((o) => [o.name, o.text]));

describe("outside programs", () => {
  test.each([
    ["git log --oneline -5", /commits/i],
    ["git -C ../other log", /commits/i], // the folder is not the subcommand
    ["git commit -m log", /^Saves/], // a value is not the subcommand either
    ["npx vitest run", /`vitest`/],
    ["docker exec -i box cat f", /`box`/],
    ["timeout 80 npx vitest", /`80`/],
    ["git", /git/i],
    ["git made-up-command", /git/i],
  ])("%s", (source, sentence) => expect(explain(source).sentence).toMatch(sentence));
  test("a program nobody has described has no sentence", () => expect(explain("frobnicate -x")).toEqual({ sentence: undefined, options: [{ name: "-x", text: undefined }] }));
  test.each(["constructor", "__proto__", "toString"])("the name %s finds nothing by accident", (name) => {
    expect(explain(`${name} x`).sentence).toBeUndefined();
    expect(explain(`git ${name}`).sentence).toBe(explain("git").sentence);
    expect(explain(`git log --${name}`).options).toEqual([{ name: `--${name}`, text: undefined }]);
  });
});

describe("options", () => {
  test("each one gets a few words", () => expect(options("git log --oneline -5")).toEqual({ "--oneline": expect.stringMatching(/one line/), "-5": expect.stringMatching(/this many/) }));
  test("letters can be joined, and one can have a value", () => expect(Object.keys(options("git -C ../x status -sb"))).toEqual(["-C", "-s", "-b"]));
  test("a value after = is not part of the name", () => expect(Object.keys(options("git log --format=%h"))).toEqual(["--format"]));
  test("long names with one dash stay whole", () => expect(Object.keys(options("find . -maxdepth 2 -newer f"))).toEqual(["-maxdepth", "-newer"]));
  test.each(["timeout 80 npx vitest -t name", "npx vitest --run", "docker exec box ls -la", "python3 x.py --verbose"])("options of the inner command do not count: %s", (source) => expect(options(source)).toEqual({}));
  test("nothing after -- is an option", () => expect(options("git ls-files -- -x")).toEqual({}));
  test("a word that is only known at run time is left out", () => expect(options("git log $x --oneline")).toEqual({ "--oneline": expect.any(String) }));
  test("an option nobody has described has a name but no text", () => expect(explain("git log --made-up").options).toEqual([{ name: "--made-up", text: undefined }]));
});

describe("our own sentences", () => {
  test("options that the sentence already explains are not repeated", () => {
    for (const source of ["grep -c x f", "grep -vi x f", "sort -rn f", "sort -k2,2n f", "head -5 f", "cut -d, -f2 f", "uniq -c f", "tail -n +2 f", "wc -l f"]) expect([source, explain(source).options]).toEqual([source, []]);
  });
  test("options that the sentence leaves out are explained", () => expect(options("grep -rnE 'a|b' src")).toEqual({ "-r": expect.any(String), "-n": expect.stringMatching(/line number/), "-E": expect.any(String) }));
  test("the most common options of the text tools are all explained", () => {
    // From counting one long session, see docs/plan.md.
    for (const source of ["grep -anhoIlm1 x f", "grep -E -A2 -B2 --include=*.ts --exclude-dir=x x f", "sed -nE p f", "sed -i s/a/b/ f", "sort -t, -k2 -u f", "tr -d x", "cut -c1-3 f", "tail -c 5 f", "tail -f f", "awk -F, -v x=1 1 f", "jq -rc . f", "xargs -n1 -0 echo", "ls -la", "ls -lh", "curl -sSfL u", "curl -s -o f -H x u"])
      expect([source, explain(source).options.filter((o) => !o.text)]).toEqual([source, []]);
  });
});

describe("everyday commands", () => {
  test.each([
    ["cd app", "Goes to the folder `app`."], ["cd", "Goes to another folder."], ['cd "$S"', "Goes to another folder."], ["cd -", "Goes to another folder."],
    ['mv "$f" old/', "Moves files, or gives them a new name."], ["mkdir -p a", "Makes new folders."], ["cp -r a b", "Copies files or folders."],
    ["[ -f a ]", "Checks whether something is true."], ["sleep 5", "Waits for `5` (seconds, if there is no letter)."],
  ])("%s", (source, sentence) => expect(explain(source).sentence).toBe(sentence));
  test("a word that is only known at run time does not hide what rm does", () =>
    expect(options('rm -rf "$x"')).toEqual({ "-r": expect.stringMatching(/folder/), "-f": expect.any(String) }));
  test("the everyday commands and their usual options are described", () => {
    for (const source of ["mkdir -p a", "cp -r a b", "cp -a a b", "mv -f a b", "ln -s a b", "chmod -R 755 a", "touch a", "kill -9 1", "sleep 1", "wait", "cmp -s a b", "du -sh a", "mktemp -d", "which a", "read -r x", "set -e", "break", "export A=1", "source a", "command -v a", "exec a", "bash -c a", "sh a", "sudo -u me a", "rm -rf a", "[ -f a ]", "[ -z a ]", "test 1 -eq 2"])
      expect([source, explain(source).sentence !== undefined, explain(source).options.filter((o) => !o.text)]).toEqual([source, true, []]);
  });
});

describe("parts of a whole command", () => {
  test.each([["X=5", "Sets the variable `X`."], ["X=5 Y=6", "Sets the variables `X` and `Y`."], ["> f", "Makes an empty file, or empties the one that is there."]])("%s", (source, sentence) =>
    expect(explain(source)).toEqual({ sentence, options: [] }));
  const call = (source: string) => stepOf(parser, outlineOf(parser, source)!.at(-1) as Simple);
  test("a call of the command's own function", () => {
    expect(explainStep(call("f() { a; }; f -x"))).toEqual({ sentence: "Runs the function `f` from this command.", options: [] });
    for (const written of ["f", '"f"', "\\f", "X=1 f"]) expect([written, call(`f() { a; }; ${written}`).ownFunction]).toEqual([written, true]);
    expect(call("f() { a; }; f").effects.marks).toEqual([]);
    expect(call("f() { a; }; f > out").effects.marks).toEqual(["changes"]);
  });
});

const folder = new URL("../data/tools/", import.meta.url);
describe("the files in data/tools", () => {
  test.each(readdirSync(folder))("%s follows docs/describing-a-command.md", (file) => {
    expect(file).toMatch(/^[\w.-]+\.json$/);
    const tool = JSON.parse(readFileSync(new URL(file, folder), "utf8")) as Tool;
    const check = (part: Tool, where: string) => {
      expect(Object.keys(part).filter((k) => !["does", "with", "wraps", "options", "commands"].includes(k)), where).toEqual([]);
      for (const text of [part.does, part.with]) if (text !== undefined) expect(text, where).toMatch(/^[A-Z`].{5,110}\.$/);
      if (part.with !== undefined) expect(part.with, where).toContain("`{1}`");
      for (const [name, text] of Object.entries(part.options ?? {})) {
        expect(name, where).toMatch(/^(-<number>|--?[\w-]+)( <[\w ]+>)?$/);
        // Follows the name of the option, so it reads as "-n shows line numbers".
        expect(text, `${where} ${name}`).toMatch(/^[a-z][^\n]{4,90}[^.\s]$/);
      }
      for (const [name, inner] of Object.entries(part.commands ?? {})) {
        expect(inner.does, `${where} ${name}`).toBeDefined();
        expect(inner.commands, `${where} ${name}`).toBeUndefined();
        check(inner, `${where} ${name}`);
      }
    };
    check(tool, file);
  });
});
