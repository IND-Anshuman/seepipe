# Design: explain the whole command

**Status: built on 28 December 2026.** Tested on Windows. The steps are in [whole-command-plan.md](whole-command-plan.md).
One thing changed after the approval: `then` and `else` are now separated, see section 11.

## 1. What it is for

The live page explains pipelines only. Everything else in a command is shown as raw text. In
`rm -rf dist && npm test | grep FAIL`, seepipe explains the test and the filter, but not the `rm`.

After this change, every command that the agent wrote has its sentence, in order, and the ones that change something
stand out. It is for the same people as the live version: those who let an agent run commands and want to understand
them.

**What was measured** in this project's own Claude Code logs, on 27 and 28 December 2026. It is one project, so the
numbers are a hint:

| Question | Result |
|---|---|
| Commands of the agent with a pipeline and something else, not counting `echo`, `cd` and the like | 293 of 433 (68%) |
| Steps of pipelines that have a sentence | 1,981 of 2,133 (93%) |
| Single commands that have a sentence today, not counting calls of the command's own functions | 3,696 of 4,517 (82%) |
| Single commands inside one command of the agent | 9 in the middle case, 54 at most |
| Time to read one command | 0.4 ms in the middle case, 5.5 ms at most |

**It would be a failure if** it called something safe that is not, said that a command ran when nobody knows, or made
a simple pipeline harder to read than today.

## 2. What you see

The agent runs this:

```sh
cd app && rm -rf dist
npm test 2>&1 | grep FAIL > failed.txt
for f in *.log; do mv "$f" old/; done
```

```text
+----------------------------------------------------------------------+
| cd app                 Goes to the folder app.                       |
| only if that worked:                                                 |
| rm -rf dist            Deletes dist, with everything in it.          |
|                        ! Changes something: dist                     |
|                                                                      |
| Pipeline                                                             |
|   1 npm test 2>&1        2 grep FAIL > failed.txt                    |
|   Runs the tests         Keeps the lines with FAIL                   |
|   ? Effect unknown       ! Changes something: failed.txt             |
|                                                                      |
| Loop: for f in *.log                                                 |
|   mv "$f" old/         Moves files, or gives them a new name.        |
|                        ! Changes something                           |
+----------------------------------------------------------------------+
```

1. **Everything is in the order in which it was written.**
2. **A pipeline looks as it does now,** with the same columns, real lines and links when saving is on.
3. **A command that is only one pipeline or one simple command** gets no extra frame or heading.
4. **`cd`, `echo` and similar commands are small:** one line in a quiet colour. This is not done when they write to a
   file, as in `echo x > config`.
5. "The whole command" stays at the top, as now, so that nothing is ever hidden.

## 3. How the parts are connected

| Written | Shown |
|---|---|
| `a; b`, or a new line | Nothing. The order says enough |
| `a && b` | "only if that worked:" |
| `a \|\| b` | "only if that failed:" |
| `a &` | "in the background" |
| `for`, `while`, `until`, `select` | "Loop:" and its first line, with its commands indented |
| `if` | "Condition:" and its first line. Then "Checks:", "If that worked:", "Otherwise checks:" and "Otherwise:" |
| `case` | "Condition:" and its first line. Then "If it matches `x`:" for each part |
| `f() { … }` | "Function f:" and "Runs only when it is called." |
| `f`, when the same command defines it | "Runs the function `f` from this command." |
| `X=5` alone | "Sets the variable `X`." Small, like `cd` |
| `( … )`, `{ … }` | "Group:" |
| `$( … )`, `<( … )` | Indented under the command that uses it: "First runs:" for `$( … )`, "Also runs:" for `<( … )` |

- With `a && b || c`, "that" means everything before it, which is how Bash reads it.
- When a step of a pipeline is a loop or a group, its commands are listed under the pipeline, with the number of
  the step.

**seepipe never says that a command ran.** The log only has the result of the whole command. The page describes what was
written. "This pipeline did not run" stays as it is, because it comes from the saved lines.

## 4. The marks

The columns already have such a mark today, but it is too rough to put everywhere. It says "Changes files" for `kill 1`,
and "Effect unknown" for `git reset --hard`. It shows only "Uses the network" for `npm install`, which also changes files.

The parser gives each command one or more kinds. The new marks use all of them:

| The parser says | Mark | Examples |
|---|---|---|
| `mutate`, `install` | **⚠ Changes something**, with the names of the files when they are known | `rm`, `mv`, `sed -i`, `>`, `kill`, `docker rm`, `npm install` |
| `vcs` | **⚠ Changes Git or GitHub** | `git commit`, `git reset --hard`, `git push`, `gh pr create` |
| `network` | **⚠ Uses the network** | `curl`, `git push`, `npm install` |
| `unknown`, `build`, or a kind that is new to seepipe | **? Effect unknown** | `node a.js`, `npm test` |
| `read`, `long-running` | No mark in the list. In a column, "Only reads", as now | `ls`, `git log` |

- One command can have several marks, such as `git push`.
- A command inside another one counts too: `sudo rm x`, `timeout 5 rm x` and `bash -c 'rm x'` are all marked.
- A call of the command's own function has no mark of its own. The marks are on the commands inside the function.
- The parser takes the `+x` in `chmod +x a`, the `me` in `chown me a` and the `{}` in `find -exec rm {}` for names of
  files. seepipe leaves them out.
- `> /dev/null` and `2>&1` change nothing and get no mark.
- When a loop or a group writes to a file, as in `done > out.txt`, the mark is on the heading of the loop or group.
- **There is no "safe" mark.** The page says once, below the list: "The marks come from the text of the command. A
  program can do more than its name says."

The links between lines use the old value, `safety`, to decide whether a step may be run again. That value and its rules
**do not change.** The marks are separate.

## 5. Missing descriptions

New files are added for the everyday commands without a sentence that the logs and the tests showed: `cd`, `mkdir`,
`touch`, `cp`, `mv`, `ln`, `chmod`, `kill`, `sleep`, `wait`, `cmp`, `du`, `mktemp`, `which`, `read`, `set`, `break`,
`export`, `source`, `command`, `exec`, `test` and `[`, `bash`, `sh` and `sudo`.

The rule stays the same: each sentence is checked with the manual, and a missing one is better than a wrong one. Commands
without a sentence say so, as now.

## 6. Ways to do it

| Way | Good | Bad |
|---|---|---|
| **A. The whole command in order,** pipelines inside it | Nothing is left out, and it reads like the command | The largest change to the page |
| **B. A second list** of "other commands" under the pipelines | Small | The order is lost, and with it the meaning of `&&` |
| **C. Only a warning** when something outside a pipeline changes files | Smallest | Says that there is a risk, but not what the command does |

**Chosen: A,** which is what I suggested on 27 December and you asked me to write down.

## 7. What changes in the code

| Part | Job |
|---|---|
| `src/script/outline.ts` (new) | Turns a command into a tree: simple commands, pipelines, loops, conditions, functions and groups, and how they are connected. Runs nothing |
| `src/view/effects.ts` (new) | Gives the marks of section 4 |
| `src/ui/WholeCommand.tsx` (new) | Draws the tree |
| `src/ui/LiveApp.tsx` | Uses it for the command on show. The columns stay the same component |
| `src/ui/ColumnView.tsx` | Shows the new marks, so that a column and the list never disagree |
| `data/tools/`, `descriptions/` | The new descriptions |

- The tree is made from one reading of the whole command, so it knows what is around each part, such as which functions
  exist. The words of a single command are read from its own text, as now, and only when it is on show.
- A pipeline in the tree is the same one, with the same number, as in `planOf`. Otherwise the saved lines could
  appear under the wrong pipeline.
- **The wrapper, the server, the settings and saving are not touched.** This adds no risk to the agent's commands.
- If a command cannot be read, the page shows its text and says so.
- After 60 rows, the page has a button to show more.
- All text of a command is shown as text, never as HTML, also in the new headings.

## 8. Not in this version

- The website's list of pipelines in a script. It can use the same tree later.
- Running `&&`, `;` or `>` in the browser version. This design only explains them.
- Marks in the list of commands on the live page, "what would change" previews, and portability warnings.
- Asking before a dangerous command. seepipe never stops or approves a command.

## 9. How it is tested

- **The tree:** a test for each row of the table in section 3, and the commands in `tests/ai-commands/`.
- **Nothing is lost:** for every command in the tests, each simple command that the parser finds is in the tree
  exactly once.
- **The same pipelines:** the tree and `planOf` give the same pipelines in the same order.
- **Marks:** a test for each example in section 4, and one that a new kind from the parser becomes "Effect unknown".
- **The page:** browser tests with the example of section 2, with saving off and on, with the keyboard alone, and with
  the accessibility check. A single pipeline looks as it does today.
- **What must stay:** all existing tests pass, and the page stays under its limit of 150 KB.

## 10. Steps

1. The tree, with its tests.
2. The marks, also in the columns.
3. The page.
4. The descriptions.
5. A new measurement on the same logs, to compare with section 1, and the changes in `README.md`, `docs/live.md` and
   `docs/plan.md`.

**Done when**

- [x] Every command in the project's logs that the parser can read is shown completely: all 474.
- [x] At least 95% of the single commands have a sentence, instead of 82%, counted in the same way: 4,688 of 4,761 (98%).
- [ ] The tests of section 9 pass on Windows, Linux and macOS. CI runs them after the next push.

## 11. Choices I made for you to check

1. **It comes before the launch.** The plan had `&&` and `;` after it, as version 1.1. Only the explanation moves
   forward, not running them.
2. **"Changes something" replaces "Changes files",** because the parser uses the same kind for `kill` and `docker rm`.
3. **`git add`, `git commit` and even `git fetch` get a warning mark,** the same as `git reset --hard`. The parser does not
   tell them apart, and a list of "harmless" Git commands could be wrong.
4. **`then` and `else` are separated.** The approved text said that the parser cannot tell them apart. That was my mistake:
   it can, so seepipe shows it.
