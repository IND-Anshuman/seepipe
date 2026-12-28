# Design: seepipe live

**Status: built, 27 December 2026.** L1, L2 and L3 are built and tested on Windows. The open points are in section 9.
The first tests used throwaway code, which is gone.

## 1. What it is for

You keep seepipe open beside your AI agent. While the agent works, seepipe shows each shell command, what every
step does, and the real data after each step. You don't paste anything.

It is for people who let an agent run commands and want to understand them. The pitch stays the same: "Your AI wrote
this command. See what every step really does."

**It would be a failure if** it changed what a command does, stopped an agent from working, leaked data, or showed
something as real that is not.

## 2. What you see

```text
$ npx seepipe

+----------------------------------------------------------------------+
| Live: my-project                     Data: off  [Save the data...]   |
+----------------------------------------------------------------------+
| 18:35  Count commits by author                             running   |
|        git log --format=%an | sort | uniq -c | sort -rn              |
| 18:34  Find failing tests                                            |
|        npm test 2>&1 | grep FAIL | head                              |
+----------------------------------------------------------------------+
| 1 git log        2 sort            3 uniq -c        4 sort -rn       |
| Lists commits    Puts the lines    Merges equal     Puts the lines   |
|                  in order          lines, counts    in order, by ... |
| 240 lines        240 lines         3 lines          3 lines          |
| real             real              real             calculated       |
+----------------------------------------------------------------------+
```

1. `npx seepipe`, run in a project folder, opens the page and follows the newest Claude Code session there. It
   moves to a new session by itself.
2. A command appears about a second after it starts, with the agent's own label and one sentence for each part.
   Parts that change something are marked. See [whole-command.md](whole-command.md).
3. The newest command is shown in full until you choose another one. Then the page stays on your choice.
4. With saving on, lines appear while the command runs. (On macOS, when a step ends.) Clicking a line follows it, as it does now.
5. With saving off, everything works as it does today: you see the explanations, and can paste text.

This stays a view of shell commands, not a session viewer.

## 3. Ways to do it

| Way | Good | Bad |
|---|---|---|
| **A. Only watch the log** | Touches nothing | No data between steps. Other tools already explain commands in words |
| **B. A hook that changes the command** | Official, and receives the command's ID | In auto mode, 2 of 4 commands sent together were refused |
| **C. A wrapper** (`CLAUDE_CODE_SHELL_PREFIX`) | Official, made for logging. Nothing was refused | Auto mode does not see the added `tee`. The setting also wraps some other programs |

**Chosen: A by default, and C when you turn it on.** You asked for both tests, and C passed the one that B failed.

### What was measured on 25 December 2026

On Windows, in the Claude desktop app, in auto mode, with harmless test commands:

| Question | Result |
|---|---|
| How soon is a command in the log? | About 1 second after it starts |
| Does the result stay the same? | Yes: same output and exit code in every test |
| Can data be read while the command runs? | Yes |
| Extra time, starting Node for each command | About 1 second |
| Extra time, asking a seepipe that is already running | 0.08 seconds, without the check below |
| Extra time when seepipe is closed | About 0.17 seconds with the check below, more than 2 without it |
| 20 million lines through one saved step | 3.4 seconds instead of 0.7 |

In this project's own log (622 pipelines), seepipe can run 829 of the 925 later steps (90%) and the last step of
557 pipelines (90%).

The check: Windows takes about 2 seconds to notice that a closed program does not answer. So a running seepipe writes
the time to a small file every second, and the wrapper asks only if that time is at most 3 seconds old. The
time when closed was measured on a busy computer, and the check and the question were not measured together.

## 4. How saving works

```text
Claude Code -> wrapper -> asks seepipe where the steps start -> adds tee -> Bash
                                                                  |
                              page <- seepipe <- folder with the saved lines
```

1. The wrapper receives the whole start-up line from Claude Code. The agent's command is quoted inside it.
2. It sends that text to seepipe on the same computer. seepipe finds the steps with the parser we already have.
3. seepipe answers **with positions only, never with a command.** The wrapper adds the same fixed text at each one.
   So even a program that pretends to be seepipe cannot send a command to run.
4. seepipe reads the saved files as they grow, and finds the agent's label by matching the command's text and time
   with the log. A command without a match is shown without a label.

The fixed text saves at most 1 MB of each step and lets everything through:

```sh
command tee >({ [ -e "…/1.full" ] || command head -c 1000000 >> "…/1"; command cat; } > /dev/null 2>&1) |
```

On Ubuntu 26.04 it is `gnutee`. The `tee` there is written in Rust and makes the next pipe 1 MB large, so a command such as
`seq 100000 | head -1` could end with another exit code. Where that `tee` is the only one, this can still happen.

`stdbuf -o0` goes before `head` where it exists, so that lines are saved at once and not at the end. On
macOS that does not help, and lines are saved when the step ends. In a loop, every
round adds its lines, until seepipe makes the file `1.full` because 1 MB is reached.

**The command runs exactly as it came when** seepipe is closed or does not answer within 0.3 seconds, the text
cannot be read with certainty, the changed command no longer has the same steps, it has a password option such as
`--password-stdin`, or it could notice the added programs: `PIPESTATUS`, `set -x`, `ps`, `pgrep` and `jobs`.

### The last step

`tee` must not come after the last step, because it would hide that step's exit code. So:

- seepipe runs the last step itself, on the real lines that went into it, and marks the result **calculated**.
- If it cannot run that step, or the pipeline ran in a loop or a function, it says so and shows no lines. It never
  guesses.

### What the marks mean

| Mark | Meaning |
|---|---|
| **real** | Saved while the agent's command ran |
| **calculated** | seepipe ran the last step on real lines |
| **first 1 MB** | The step had more. Nothing is calculated from it |

Links between lines need seepipe to run a step itself. They are shown only when its result is the same as the real
lines. Otherwise the step shows its lines without links, and says why. In a loop, the lines of all rounds are shown
together.

## 5. Turning it on and off

**On.** The button "Save the data..." shows the exact setting, the file it goes in, and this text, and then asks:

> seepipe will add `tee` between the steps of the commands your agent runs, to save a copy of the lines. Claude Code
> checks a command before this is added, so its permission check does not see it. The copies stay on this computer
> and are deleted when you close seepipe. They can contain passwords or private data.

It then adds one value to `.claude/settings.local.json` in that project only. Everything else in the file stays. If
a wrapper is already set, seepipe changes nothing and says so. If Git does not ignore the file, seepipe warns you.

**Off.** Deleting the setting is not enough: in the test, the wrapper kept running in the open session. seepipe
first sets the value to empty, and then removes it. This happens when you press the button, close seepipe with
Ctrl+C, or run `npx seepipe --off`.

**After a crash.** The wrapper is a small file in `~/.seepipe/`, not in npm's temporary folder, so it does not
disappear. Without a running seepipe it only passes commands on, so nothing breaks. The next start cleans up the
setting and old data.

## 6. Safety and privacy

- seepipe **never starts, stops, approves or refuses** a command of the agent.
- The local server listens only on `127.0.0.1`. The page and the wrapper need a secret that changes at every
  start. Requests from other web pages are refused.
- Nothing is sent to the internet. The page has everything it needs in the package.
- Saved data is in `~/.seepipe/`, never in the project, because a project folder can be copied to a cloud such as
  OneDrive. Only you can read it: at most 1 MB for each step, and the last 50 commands.
- The live page has no Share button, so nothing from it can get into a link.
- Only one seepipe can save at a time. A second one still watches.
- All text is shown as text, never as HTML.

## 7. What is reused, and what is new

**Reused as it is:** the parser, the runner, the links, the descriptions, the log format and the columns.

**New:**

| Part | Job |
|---|---|
| `src/live/cli.ts` | The command `npx seepipe` |
| `src/live/server.ts` | Gives the page its news, and answers the wrapper |
| `src/live/follow.ts` | Follows the logs of a project, also new sessions and subagents |
| `src/live/plan.ts` | Finds the places where the wrapper may add its text |
| `src/live/view.ts` | Decides what is real, what is calculated, and what is not shown |
| `src/live/wrapper.sh` | Adds the fixed text. As small as possible, so that anyone can read it |
| `src/live/settings.ts` | Turns the setting on and off, and touches nothing else |
| `src/ui/LiveApp.tsx` | The page: the list of commands, and the state of saving |

It is one npm package, `seepipe`, with nothing else to install except Node. The website stays, as the demo that
people can try without installing anything.

## 8. Not in the first live version

Other agents, PowerShell commands, history after closing, blocking or approving commands, showing text inside
Claude Code itself, an extension, PyPI, and commands on another computer.

## 9. Steps

Each step ends with evidence, and then I stop.

**L0. Prove the rest of the risk (throwaway code).** Try the wrapper on an agent's everyday commands, not only on
marked ones.

Result so far, on 25 December 2026:

| Check | Result |
|---|---|
| 85 commands, plain and with saving: 25 examples and 60 difficult ones | Same output, errors and exit code in all 85 |
| Everyday work in one session, in auto mode: tests, build, Git, Docker, scripts, a time limit | Nothing refused or broken |
| A hook, run by Claude Code | Works |
| A connected tool and a status line, imitated by hand | Work |
| seepipe stops suddenly | Commands run normally. One in the first 5 seconds can take about 3 seconds |
| Extra time with saving, on a busy Windows laptop | About 0.34 seconds, over the goal of 0.3 |
| Extra time with saving, on Linux | About 0.01 seconds |

Still open:

- [ ] A normal session of about an hour works, with no command that fails or is refused because of seepipe.
- [ ] Connected tools that start in a new session, and the status line in a terminal, still work.
- [ ] Outside auto mode, there are no extra permission prompts.
- [ ] **If one of these fails and cannot be fixed, saving is dropped,** and you decide whether watching alone is
      worth building.

**L1. Watch. Built.**

- [x] A command of an agent is on the page within 2 seconds, with a sentence for each step. (Browser test, and this
      project's own session.)

**L2. Save the data. Built.**

- [x] The real lines after each step of a command that an agent ran in this project's own session.
- [x] A test compares output, errors and exit code, with and without saving, for 25 examples and 59 difficult
      commands. All are the same.
- [x] After closing, after a crash with `--off`, and after a crash with a new start, no setting and no data are left.
- [ ] The extra time is under 0.3 seconds for each command. Measured with the throwaway code: 0.34 seconds on a busy
      Windows laptop, 0.01 on Linux. The page says "up to about half a second on Windows".

**L3. Package. Built, not published.** `npm run package` makes it. CI tests it on Windows, Linux and macOS.

- [ ] CI is green on all three systems. It runs after the next push.
- [ ] A person who was not involved installs it and sees a live command within 2 minutes.

**Then the launch** (Phase 5 of the plan), with a recording of the live version.

## 10. What I do not know yet

- **macOS.** Many people use Claude Code there, and I cannot test it here. CI can test the wrapper on macOS, but
  not together with Claude Code. Somebody with a Mac has to try it before launch.
- **Changes in Claude Code.** The setting is official, but the exact start-up line is not documented. If it changes,
  the wrapper finds nothing and passes commands on, so saving stops working and the agent does not.
- **Whether people will accept a tool that touches their agent's commands.** That is why saving is off at first.

## 11. Choices I made for you to check

1. Saving is **off** until you press the button, and is turned on for each project separately.
2. The launch **waits** for the live version, because it is now the main reason to use seepipe.
3. Saved data is **deleted on closing.** Keeping it would be useful, but it can contain secrets.
4. The live version works with **Claude Code only** at first.
