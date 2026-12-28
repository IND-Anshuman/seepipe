# Explain the whole command: implementation plan

**Goal:** The live page explains every part of an agent's command, in order, and marks the parts that change something.

**Architecture:** `outlineOf` turns the parser's rows into a tree of nodes. `effectsOf` turns the parser's kinds into marks, which
every `Step` carries. `WholeCommand` draws the tree, and uses the existing `Columns` for pipelines with saved lines.

**Tech stack:** TypeScript 7, Preact 11, Vitest 5, Playwright 1.66, the psh parser (WebAssembly). No new dependency.

**Spec:** [whole-command.md](whole-command.md). Read it first.

## Global constraints

- Do not change `src/live/wrapper.sh`, `server.ts`, `settings.ts`, `follow.ts`, `plan.ts` or `cli.ts`.
- `Step.safety` and `safetyOf` keep their values and rules. The links depend on them.
- Never write that a command is safe, or that it ran.
- All text of a command goes through `visible()` or `<Sentence>`, never into HTML.
- The page stays under 150 KB compressed (`tests/browser/budget.spec.ts`).
- Page text is plain English in short sentences, like the text that is already there.
- Work on a new branch `whole-command`, made from `origin/main`. Do not push without asking.

## Review focus

1. **A function with the name of a real program,** such as `grep() { …; }; a | grep x`. seepipe must not run its own `grep` and
   call the result calculated. (Task 3)
2. **A word that is only known at run time,** such as `cd "$S"` or `rm -rf "$x"`. The sentence must not claim a folder, and
   `-rf` must still be explained. (Task 4)
3. **Text that looks like a command,** in a heredoc or a quoted string. `rm -rf /` inside `cat <<'E'` is not a command.
   (Task 2)
4. **A command that cannot be read or is very long.** The page shows its text and says so, and does not freeze. (Tasks 2
   and 3)
5. **A new command arrives while the person looks at an old one.** The tree on show and its "Show more" stay as they are.
   (Task 3)

## Files

| File | Job |
|---|---|
| `src/view/effects.ts` (new) | Kinds of the parser → marks and file names |
| `src/script/outline.ts` (new) | Command → tree. Runs nothing |
| `src/ui/Marks.tsx` (new) | Draws marks, for the list and the columns |
| `src/ui/WholeCommand.tsx` (new) | Draws the tree |
| `src/parser/types.ts`, `parse.ts` | `Step` gets `effects`, `sets` and `ownFunction` |
| `src/view/explain.ts`, `describe.ts` | Sentences for the new cases |
| `src/live/view.ts` | Takes the steps of the tree |
| `src/ui/LiveApp.tsx`, `ColumnView.tsx`, `PipelineList.tsx`, `style.css` | Use the new parts |

The marks come before the tree, because the tree uses their type.

---

### Task 1: Marks

**Files:** Create `src/view/effects.ts`, `src/ui/Marks.tsx`, `tests/effects.test.ts`. Modify `engine/psh/psh.d.mts`,
`src/parser/types.ts`, `src/parser/parse.ts`, `src/live/view.ts:25`, `src/ui/ColumnView.tsx`.

**Interfaces – produces:**

```ts
// src/view/effects.ts
export type Effect = "changes" | "git" | "network" | "unknown"; // always in this order
export interface Effects { marks: Effect[]; files: string[] }
export const NO_EFFECTS: Effects;
export function effectsOf(commands: Classified[], writes: Classification["writes"]): Effects;
// Step in src/parser/types.ts
effects: Effects;
/** The variables it sets, when it has no other words. Empty for a lone `> file`. undefined when it has words. */
sets?: string[];
// src/ui/Marks.tsx
export function Marks({ effects, reads }: { effects: Effects; reads?: boolean }): JSX.Element | null;
```

`psh.d.mts` also gets what the parser already sends: `Classified.source: number | null`, `Classified.via: string` and
`writes[].command: number | null`.

- [ ] **Step 1: Write the failing test** `tests/effects.test.ts`

```ts
const of = (source: string) => readStep(parser, source)!.effects;
test.each([
  ["rm -rf dist", ["changes"], ["dist"]], ["mv a b", ["changes"], ["a", "b"]], ["sed -i s/a/b/ f", ["changes"], ["f"]],
  ["echo a > f", ["changes"], ["f"]], ["> f", ["changes"], ["f"]], ["kill 1", ["changes"], []], ["docker rm x", ["changes"], []],
  ["npm install", ["changes", "network"], []], ["git commit -m x", ["git"], []], ["git reset --hard", ["git"], []],
  ["git push", ["git", "network"], []], ["gh pr create", ["git", "network"], []], ["curl http://a", ["network"], []],
  ["node a.js", ["unknown"], []], ["npm test 2>&1", ["unknown"], []], ["$cmd x", ["unknown"], []],
  ["ls", [], []], ["git log", [], []], ["ls > /dev/null 2>&1", [], []], ["tail -f a", [], []],
  ["sudo rm x", ["changes", "unknown"], ["x"]], ["timeout 5 rm x", ["changes"], ["x"]], ["bash -c 'rm x'", ["changes"], ["x"]],
  ["chmod +x a", ["changes"], ["a"]], ["chmod -R 755 a", ["changes"], ["a"]], ["chmod --reference=x y", ["changes"], ["y"]],
  ["chown me a", ["changes"], ["a"]], ["find . -exec rm {} ';'", ["changes"], []], ['rm "$x"', ["changes"], []],
  ["echo $(rm x)", [], []], // rm has its own place in the tree
])("%s", (source, marks, files) => expect(of(source)).toEqual({ marks, files }));
test("a kind that is new to seepipe is unknown", () =>
  expect(effectsOf([{ categories: ["read", "teleport"] } as Classified], []).marks).toEqual(["unknown"]));
test.each([["X=5", ["X"]], ["X=5 Y=6", ["X", "Y"]], ["> f", []], ["X=5 node a", undefined], ["$cmd", undefined]])("sets of %s", (source, sets) =>
  expect(readStep(parser, source)!.sets).toEqual(sets));
```

- [ ] **Step 2:** Run `npx vitest run tests/effects.test.ts`. Expected: it fails, because `effects.ts` does not exist.
- [ ] **Step 3: Implement.**
  - `mutate` and `install` give `changes`; `vcs` gives `git`; `network` gives `network`; `read` and `long-running` give
    nothing; everything else gives `unknown`.
  - File names: each known path once, without `{}`, and for `chmod` and `chown` without the first word that is not an
    option, unless `--reference` is used.
  - `toStep` leaves out the commands inside a `cmd_subst`, `backtick` or `proc_subst` row of the step, with everything
    whose `parent` leads to them. A command with `source !== null` has positions in another text, so follow its
    `parent` and never compare its `span`.
  - The replacement step in `view.ts:25` gets `effects: NO_EFFECTS`.
- [ ] **Step 4: `Marks`.** The texts are `⚠ Changes something`, `⚠ Changes Git or GitHub`, `⚠ Uses the network` and
  `? Effect unknown`. After "Changes something" come `: ` and at most 3 file names in `<code>`, then "and 4 more". With
  `reads` and no marks: `Only reads`. Without both: `null`. Marks have the class `careful`.
- [ ] **Step 5:** In `ColumnView.tsx`, remove `SAFETY` and use `<Marks effects={step.effects} reads />` in `About`. Show the same in
  `LiveAbout` for real lines, when the step has a command.
- [ ] **Step 6:** Run `npx vitest run` and `npm run typecheck`, at the same time. Expected: all pass, and the "safety labels" tests
  in `tests/parse.test.ts` are unchanged.
- [ ] **Step 7:** Commit: `feat: say what a step changes, with all kinds that the parser knows`

---

### Task 2: The tree

**Files:** Create `src/script/outline.ts`, `tests/outline.test.ts`. Modify `src/parser/types.ts`, `src/view/explain.ts`,
`tests/explain.test.ts`.

**Interfaces – consumes:** `Effects`, `effectsOf` and `Step.sets` from Task 1. **Produces:**

```ts
interface Base {
  source: string;
  span: Span;
  before?: "and" | "or";      // && or || in front of it
  background?: true;          // every part of `a && b &` has it
  negated?: true;             // !
  inner: Inner[];             // what $(…) and <(…) in its own words run
}
export interface Inner { when: "first" | "also"; nodes: Node[] } // first: $(…) and backticks. also: <(…) and >(…)
export interface Simple extends Base { kind: "simple"; ownFunction: boolean }
export interface Pipe extends Base { kind: "pipeline"; index: number; steps: Node[] }
export interface Group extends Base { kind: "loop" | "condition" | "function" | "group"; title: string; effects: Effects; parts: Part[] }
export interface Part { label?: string; nodes: Node[] }
export interface Other extends Base { kind: "test" | "sum" | "other" } // [[ … ]], (( … )), and what seepipe does not know
export type Node = Simple | Pipe | Group | Other;

/** undefined when the command cannot be read or is longer than MAX_SCRIPT. */
export function outlineOf(parser: Psh, source: string): Node[] | undefined;
export function stepOf(parser: Psh, node: Simple, index?: number): Step; // readStep, with ownFunction and index
export function rowsIn(nodes: Node[]): number; // simple commands and others, at every depth
// Step in src/parser/types.ts
ownFunction?: true;
```

- [ ] **Step 1: Write the failing test** `tests/outline.test.ts`. `short` is a helper in the test that prints a tree as text: the
  source of a simple command, `kind(title){label: …}` for a group, `|` between steps, and `&&`, `||`, `&`, `!`, `first[…]`
  and `also[…]` where they apply.

```ts
test.each([
  ["a; b\nc", "a; b; c"],
  ["a && b || c", "a; && b; || c"],
  ["a && b &", "a &; && b &"],
  ["! a | b && c", "!(a | b); && c"],
  ["time ls", "ls"],
  ["for f in *.log; do mv $f x; done", "loop(for f in *.log){mv $f x}"],
  ["while read l; do echo $l; done < in", "loop(while read l){Checks each time: read l}{Then: echo $l}"],
  ["for ((i=0;i<3;i++)); do ls; done", "loop(for ((i=0;i<3;i++))){ls}"],
  ["if a; then b; elif c; then d; else e; fi", "condition(if a){Checks: a}{If that worked: b}{Otherwise checks: c}{If that worked: d}{Otherwise: e}"],
  ["case $a in x|y) b;; *) c;; esac", "condition(case $a in){If it matches `x|y`: b}{If it matches `*`: c}"],
  ["f() { a; b; }; f x", "function(f){a; b}; f x"],
  ["(a; b) | c", "group(){a; b} | c"],
  ['echo "$(a | b)" $(c)', 'echo "$(a | b)" $(c) first[a | b] first[c]'],
  ["for f in $(ls); do a; done", "loop(for f in $(ls)) first[ls]{a}"],
  ["X=${y:-$(ls)}", "X=${y:-$(ls)} first[ls]"],
  ["diff <(a) b", "diff <(a) b also[a]"],
  ["cat <<E\n$(a)\nE\nb", "cat <<E first[a]; b"],
  ["cat <<'E'\nrm -rf /\nE", "cat <<'E'"],
  ["python -c 'import os; os.remove(1)'", "python -c 'import os; os.remove(1)'"],
])("%j", (source, tree) => expect(short(outlineOf(parser, source)!)).toBe(tree));
test("a command that cannot be read", () => {
  expect(outlineOf(parser, "for x in a; do b")).toBeUndefined();
  expect(outlineOf(parser, "a;".repeat(MAX_SCRIPT))).toBeUndefined();
  expect(outlineOf(parser, "# only a note")).toEqual([]);
});
test("a loop or a group that writes has the mark itself", () => {
  const effects = (s: string) => (outlineOf(parser, s)![0] as Group).effects;
  expect(effects("for f in *; do ls; done > out.txt")).toEqual({ marks: ["changes"], files: ["out.txt"] });
  expect(effects("(ls) >> log")).toEqual({ marks: ["changes"], files: ["log"] });
  expect(effects("(ls) > /dev/null; ls > x")).toEqual({ marks: [], files: [] });
});
```

  Two more tests go through all sources in `tests/ai-commands/`, the table above and the `examples` of `src/ui/samples.ts`:
  - **Nothing is lost:** the sorted `span[0]` of all `Simple` nodes are those of the parser's `simple` rows, each once.
  - **The same pipelines:** the `source` of the `Pipe` nodes, ordered by `index`, are those of `planOf(parser, s).pipelines`.
    `index` counts from 0 without a gap.

  One test for speed: `"for f in a b; do cat $f | sort; done\n".repeat(2500)` is read in under 5 seconds.
- [ ] **Step 2:** Run `npx vitest run tests/outline.test.ts`. Expected: it fails, because `outline.ts` does not exist.
- [ ] **Step 3: Implement.**
  - Build it by `depth` and `role`, not by position: the `$(…)` of a heredoc is outside the span of its command.
  - Rows that are no command (`word`, `double`, `assign`, `redirect`, `param`, `cond_unary` …) are only searched for
    substitutions, at any depth.
  - `and_or` disappears: its children get `before` and `background`. `info` is such as `&& || &`.
  - A `pipeline` row whose `info` has no `|` (`time`, `!`) disappears too. `!` sets `negated`.
  - The title is the source up to the first child with the role `do` or `then`, without that word and the `;`, and only its first
    line. For `case`, it ends after `in`. For a function, it is the name. A `{ … }` that is the body of a function disappears.
  - An unknown row kind becomes `other`, or a `group` titled with its first line if there are commands in it.
  - The marks of a group come from `parser.classify(source)` entries in `writes` with `command === null`, on the innermost
    group around their span. Use `effectsOf` with a `mutate` command.
- [ ] **Step 4: Sentences.** Add to `tests/explain.test.ts`, then to `explainStep`:

| Step | Sentence |
|---|---|
| `ownFunction`, named f | ``Runs the function `f` from this command.`` and no options |
| `sets` is `["X"]` | ``Sets the variable `X`.`` |
| `sets` is `["X", "Y"]` | ``Sets the variables `X` and `Y`.`` |
| `sets` is `[]` and it writes | `Makes an empty file, or empties the one that is there.` |

  `stepOf` for the function's own call removes the mark `unknown`, so `f` has no marks and `f > out` has only `changes`.
- [ ] **Step 5:** Run `npx vitest run` and `npm run typecheck`, at the same time. Expected: all pass.
- [ ] **Step 6:** Commit: `feat: read a whole command as a tree`

---

### Task 3: The page

**Files:** Create `src/ui/WholeCommand.tsx`. Modify `src/ui/LiveApp.tsx`, `src/ui/PipelineList.tsx`, `src/live/view.ts`,
`src/ui/style.css`, `tests/live/view.test.ts`, `tests/browser/live.spec.ts`.

**Interfaces – consumes:** everything from Tasks 1 and 2. **Produces:**

```ts
// src/ui/WholeCommand.tsx
export function WholeCommand(props: {
  parser: Psh;
  nodes: Node[];
  /** Draws the columns of the pipeline with this number, or undefined when it has no saved lines. */
  columns(index: number, steps: (Step | undefined)[]): VNode | undefined;
}): VNode;
// src/live/view.ts: a last parameter. A step that is a loop or a group is undefined.
viewOf(engine, parser, pipeline, copy, state, steps?: (Step | undefined)[]): Promise<View>
```

- [ ] **Step 1: Write the failing test** in `tests/live/view.test.ts`: for `grep() { cat; }; echo a | grep x` with copy 1 = `"a\n"`, and
  steps from `outlineOf` and `stepOf`, the last column has the mark `none` and a note that contains "function".
- [ ] **Step 2:** Run it. Expected: it fails with `calculated`. Then make `viewOf` use `steps`, and never run a step with `ownFunction`:
  "It is a function from this command." Run it again. Expected: it passes.
- [ ] **Step 3: Write the failing browser tests** in `tests/browser/live.spec.ts`:

```ts
const WHOLE = 'cd app && rm -rf dist\nnpm test 2>&1 | grep FAIL > failed.txt\nfor f in *.log; do mv "$f" old/; done';
```

| Test | Checks |
|---|---|
| every part of a command is explained, in order | With `WHOLE`: the text of `shown(page)` has "cd app", "only if that worked:", "rm -rf dist", "Changes something: dist", "Pipeline", "Changes something: failed.txt", "Loop: for f in *.log" and `mv "$f" old/` in this order, and the sentence "The marks come from the text of the command. A program can do more than its name says." `accessible(page)` passes |
| the same with saved lines | Runs `cd . && printf 'b\na\n' \| sort \| cat; echo x > f.txt`. `lines(page, 2)` is `["a", "b"]`, "Changes something: f.txt" is there, and a click on a line follows it |
| a single pipeline has no extra heading | `git log \| sort`: no `h3` in `shown(page)`, and no "Pipeline" |
| a command that cannot be read | `echo 'a`: "seepipe cannot read this command, so it shows only its text." and the text |
| a long command comes in parts | 70 lines `touch f1` … `touch f70`: 60 rows and "Show 10 more". After a click there are 70, and they stay when a new command arrives while this one is chosen |
| text is never HTML | `for f in '<img src=x onerror=alert(1)>'; do rm "$f"; done`: no `img` in `main` |

- [ ] **Step 4:** Run `npm run build && npm run package && npx playwright test live --project=chromium`. Expected: the new tests fail and
  the old ones pass.
- [ ] **Step 5: Implement `WholeCommand`** and use it in `Shown`, in place of the current `Steps` and `article` list.
  - A simple command: its source in `<code>`, `<Explanation>`, `<Marks>`. It is small (class `small`, one line) when it has no marks and
    is `cd`, `pushd`, `popd`, `echo`, `printf`, `pwd`, `true`, `false`, `:`, `set`, `export`, or only sets variables.
  - A pipeline: `columns(index, steps)`, or else its steps as a numbered list, as `Steps` does now. Commands inside a step that is a
    group, and those in `inner`, follow under "Inside step 2:". The heading is `<h3>Pipeline</h3>`, or "Pipeline 1 of 2" when there
    are several. No heading when the pipeline is the whole command.
  - A group: `<h3>` with "Loop: ", "Condition: ", "Function ‹name›: runs only when it is called." or "Group:", then `<Marks>`
    and its parts, indented. A label of a part is a `<p class="place">`.
  - Words before a node: "only if that worked:", "only if that failed:", "in the background:", and for `negated` "counts as worked if it
    fails:". Before `inner`: "First runs:" and "Also runs:".
  - `test`: "Checks whether something is true." `sum`: "Calculates with numbers." `other`: "seepipe cannot explain this part." with the
    mark `? Effect unknown`.
  - Steps are read only for what is on show: top-level nodes until 60 rows (`rowsIn`) are reached, then "Show N more".
    `useMemo` on the command's text, so that a new state or new lines do not read it again.
  - The sentence about the marks appears once, below the list, when there is at least one mark.
  - The note about nothing saved, "Paste its text yourself" and `WHY` stay as they are, below the tree.
- [ ] **Step 6:** Run the command of Step 4 again. Expected: all pass. Then run `npx vitest run`, `npm run typecheck` and
  `npx playwright test live --project=firefox --project=webkit`, at the same time. Expected: all pass.
- [ ] **Step 7:** Look at the page with `WHOLE`, wide and at 375 pixels, light and dark. Nothing overlaps or runs out of the page.
- [ ] **Step 8:** Commit: `feat: explain the whole command on the live page`

---

### Task 4: Descriptions

**Files:** Create `data/tools/<name>.json` and `descriptions/cmp.ts`, for `cd`, `mkdir`, `touch`, `cp`, `mv`, `ln`, `chmod`, `kill`, `sleep`, `wait`, `cmp`, `du`,
`mktemp`, `which`, `read`, `set`, `break`, `export`, `source`, `command`, `exec`, `test`, `bash`, `sudo` and `rm`. Modify
`src/view/describe.ts` (`ALIASES`), `tests/explain.test.ts`.

**Interfaces – consumes:** the format in [describing-a-command.md](describing-a-command.md). `ALIASES` gets `"[": "test"`, `sh: "bash"` and
`".": "source"`.

- [ ] **Step 1: Write the failing tests** in `tests/explain.test.ts`:

```ts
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
```

- [ ] **Step 2:** Run `npx vitest run tests/explain.test.ts`. Expected: the new tests fail.
- [ ] **Step 3:** Write the files. `rm.json` has only `options`, because `descriptions/rm.ts` has the sentence. `sudo`, `bash`,
  `command` and `exec` have `"wraps": true`. Check each sentence and option with the GNU or Bash manual, and leave out what is not certain.
- [ ] **Step 4:** Run `npx vitest run`. Expected: all pass, also "follows docs/describing-a-command.md".
- [ ] **Step 5:** Commit: `docs: describe cd, cp, mv and other everyday commands`

---

### Task 5: Measure, and update the documents

**Files:** Modify `README.md`, `docs/npm.md`, `docs/live.md`, `docs/plan.md`, `docs/whole-command.md`.

- [ ] **Step 1: Measure again** on this project's logs, with a throwaway script outside the repository that prints only totals and program
  names. For every readable command: all of the parser's `simple` rows are in the tree, and the share with a sentence, without calls of
  own functions. Goal: 100% and at least 95% (before: 82%). If it is under 95%, describe the most frequent missing
  commands as in Task 4, and measure again.
- [ ] **Step 2: Update the documents.**
  - `README.md`, "While your agent works": every part of a command is explained, and those that change something are marked. The marks come from
    the text of the command.
  - `docs/npm.md`: the same in one sentence.
  - `docs/live.md`: section 2, and a link to the design. The sentence "Commands without a `|` are listed in one line" goes.
  - `docs/plan.md`: version 1.1 is now only running `>`, `&&`, `;` and `$(…)`. Explaining them is built.
  - `docs/whole-command.md`: the status, the new numbers, and the boxes in section 10.
- [ ] **Step 3: Run everything.** At the same time: `npm test` and `npm run typecheck`. Then `npm run test:browser`, which also checks the 150 KB.
  Expected: all pass.
- [ ] **Step 4:** Commit: `docs: describe the view of the whole command`
- [ ] **Step 5:** Ask before pushing. The tests on Linux and macOS run only after a push, so the last box of section 10 stays open until
  then.
