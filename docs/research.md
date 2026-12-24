# Research: is this worth building?

Checked on 22 December 2026. Star counts and versions will age; recheck before relying on them.
The plan that follows from this is in [plan.md](plan.md).

## Verdict

**Build it, but not as first described.** A page that shows the output after every step already
exists and has stayed small. The version worth building does two things nobody found here does:

1. **Follow a line.** Click a line and see where it came from and where it went, with links that are
   proved rather than guessed.
2. **Paste any pipeline and trust the answer.** It runs in the browser, uploads nothing, and says
   plainly when a result has not been checked against the GNU tools.

As a learning and portfolio project it is a clear yes. As a popular open-source project it is a
gamble: my judgement, not a measurement, is about a 1 in 5 chance of passing 500 stars. The plan is
arranged so that you find out cheaply.

## Demand

| Signal | Number | What it suggests |
|---|---|---|
| [explainshell](https://github.com/idank/explainshell) | 14,402 stars; [1,372 points](https://news.ycombinator.com/item?id=6834791) on Hacker News in 2013, [775](https://news.ycombinator.com/item?id=13989215) in 2017 | People want help reading shell commands, and share it repeatedly |
| [up, the Ultimate Plumber](https://github.com/akavel/up) | 8,855 stars; [484 points](https://news.ycombinator.com/item?id=18291302) | People want live feedback on pipelines |
| [Pandas Tutor and Tidy Data Tutor](https://lau.ucsd.edu/pubs/Pandas_R_SQL_Tutors-DataEd_2023.pdf) | 61,000 users from over 160 countries | The same idea, for data tables, worked in teaching |
| [Stream Editor](https://github.com/liddiard/stream-editor) | 32 stars since 2015 | **Against:** step-by-step output alone does not spread |
| [pipespy](https://github.com/junyu-w/pipespy) | 3 stars, [3 points](https://news.ycombinator.com/item?id=50635215), launched last month | **Against:** a good terminal version did not take off at launch |
| [sandbox.bio awk/sed/grep playgrounds](https://news.ycombinator.com/item?id=32181011) | 12 points | **Against:** a playground alone is not news |
| Stack Exchange questions on intermediate pipeline output | [About 1,000 views](https://unix.stackexchange.com/questions/586570/how-to-print-intermediate-result-of-commands-in-a-pipeline) on the closest one | Weak search traffic for the exact problem |

I found no direct evidence for the second pitch ("understand the command your AI just wrote"). It is
plausible, but treat it as something to test.

## Competitors

| Project | Where | Shows each step | Paste a whole command | Data stays local | Follows a line |
|---|---|---|---|---|---|
| [Stream Editor](https://streameditor.io) | Web, live | Yes, with diff and share link | No, you add blocks one at a time | **No, a server runs it** | No |
| [Visual Shell Pipeline](https://github.com/matthewfriedrichs/visual_shell_pipeline) | Web, 0 stars | Builder with preview | Yes, 9 commands imitated in JavaScript | Yes | No |
| [seeShell](https://github.com/bhancock4/visual-shell-tutorial) | Web, 1 star | Yes, inside lessons | Not its purpose | Yes | No |
| [uutils playground](https://uutils.org/playground/) | Web | No, final output only | Yes, no awk | Yes | No |
| [pipespy](https://github.com/junyu-w/pipespy) | Terminal | Yes, with diff and an AI-agent mode | Yes | Yes | Partly: `trace` finds where matching text is lost |
| tapper, glue, pipevision, pipeviz, picle, piper, PipeScope, arb, pipe-explorer | Installed on your computer, 0 to 1 stars each | Mostly | Mostly | Yes | No |

"Follows a line" is from their READMEs, not from using every tool. The terminal space is crowded, so
a command-line version should not come first.

## Facts in the brief, rechecked

| Brief says | Now |
|---|---|
| `pipexray` unused on npm | Still free. So is `seepipe`, the name of this repository. Neither has another GitHub project |
| wasi-sh 0.11.0, ISC, 0.8 MB | Correct, but the BusyBox file inside is GPL-2.0. 7 stars, one author |
| Example 5, `yes \| head -3` | **Cannot run in wasi-sh:** it has no `yes`. Its README also says endless producers never finish |
| psh is a possible second engine | **It should be the first.** See below |
| uutils playground has no awk | Correct. It now has grep, sed, find and diff |
| sh-syntax 0.8.7, byte offsets | Correct. 1.2 MB compressed, against 0.16 MB for psh's own parser |
| MIT licence for our code | **Conflict:** this repository already contains Apache-2.0 |
| Compare against an Ubuntu container | **Trap:** Ubuntu 26.04 [uses the Rust uutils tools by default](https://linuxize.com/post/rust-coreutils-on-ubuntu-26-04/), not GNU |
| Self-check by running the whole pipeline | Useful, but it cannot catch an engine bug: the same engine is wrong both times |

## Engine test

> **Updated in Phase 0.** Against current GNU tools in Debian, psh matches **102 of 111** steps, gives an error
> on 6, and differs silently on 3. The `wc -w` difference below was caused by the old GNU version in Git Bash,
> not by psh. Details are in [the Phase 0 results](../spike/phase0/README.md). wasi-sh and just-bash were not retested.

70 pipelines, 111 steps, compared byte for byte with GNU tools. Three steps were left out because the
reference machine lacked the tool or had a path clash (`rev`, `jq`, `tee`), leaving 108.

| Engine | Same as GNU | Wrong, with an error | **Wrong, with no error** | Compressed size |
|---|---:|---:|---:|---:|
| wasi-sh 0.11.0 | 71 | 22 | **15** | 0.15 MB |
| just-bash 3.6.5 | 72 | 11 | **25** | 0.37 MB |
| **psh** (build on its website) | **95** | 5 | **6** | 1.96 MB |

For psh, two more steps differed only because they received the output of an earlier difference.

**wasi-sh** matches GNU on your first four pipelines, so it would have passed the Phase 0 gate. It then
fails on everyday commands without any error:

```text
$ sort -k2 du.txt                 # -k is ignored; sorts the whole line
$ tr '[:lower:]' '[:upper:]'      # "Contact" becomes "Cpntact"
```

These features are switched off in its BusyBox build (`FEATURE_SORT_BIG`, `FEATURE_TR_CLASSES`,
`FEATURE_AWK_LIBM`, `FEATURE_GREP_CONTEXT` and others), so a custom build could fix them.

**just-bash** (4,553 stars, by Vercel) fails all four main pipelines: it ignores `LC_ALL=C` when sorting
and pads `uniq -c` differently ([known issue](https://github.com/vercel-labs/just-bash/issues/777)).

**[psh](https://github.com/earendil-works/psh)** is by Armin Ronacher, who created Flask, and is licensed
MIT or Apache-2.0. All four main pipelines match at every step. Its remaining differences:

- Missing, with an error: `tac`, `fold`, `shuf`, `column`, and `grep -P`.
- Different, with no error: `wc -w` on non-English text, `cut -c` (counts characters, GNU counts
  bytes), and the order of awk's `for (k in a)`, which awk does not define anyway (2 steps).
- `yes` is missing, and a pipeline hides that error. Adding it took a few lines of JavaScript.

**Risk:** psh is unreleased, is not on npm, was created in November 2026, and was last pushed on
22 November 2026. We would build a pinned commit ourselves. It builds on this PC with the
installed GNU version of Rust, but not with the default one, which needs Microsoft's linker.

### Other results from psh in a real browser

| Test | Result |
|---|---|
| Six steps on 1,000 lines | 17 ms, after the engine had loaded |
| `yes \| head -3` | Correct, and `yes` ends with code 141, as on Linux |
| `yes` alone, or an endless shell loop | Never stops by itself; ending the Worker at 3 s works |
| The same on the main page | **Froze the tab.** A Worker is required, not optional |
| Invalid UTF-8 and zero bytes | Pass through unchanged |
| Emoji and Hindi before a pipe, `grep 'a\|b'` | Split correctly, with byte positions |
| Built-in safety check | `rm`, `tee out.txt`, `find -delete` and `sed -i` flagged as changing files; `grep \| sort` as read-only |

### Proving the links between lines

The idea: run the step again on one line at a time and join the results. If they equal the real output
exactly, each output line is linked to the input line that made it. If not, draw nothing.

| Step, on 1,000 lines | Result |
|---|---|
| `cut`, `grep -v`, `grep -o`, `tr a-z A-Z`, `sed 's/…/…/'`, `sed '/^$/d'`, `awk '$3>100{print $1}'` | Proved, in 0.2 to 1.8 s |
| `sed '2d'`, `awk '{print NR}'`, `awk '!s[$0]++'`, awk totals, `sort`, `head`, `tac` | Correctly refused |

`sort`, `uniq` and `head` need their own methods, which are in the plan. The cost is 1 to 2 ms per line,
so this must run in the background after the output is already on screen.

## Limits of this research

- The GNU reference was Git Bash on Windows (coreutils 8.32, gawk 5.4.1), because Docker was not
  running. Phase 0 must repeat it in a Linux container.
- psh was tested as published on its own website, not built from source.
- The uutils engine was ruled out on size (4.6 MB compressed for coreutils alone) and missing awk. I did not
  test its accuracy.
- Searches find public projects only, and I did not check domain names or trademarks.
- The test scripts were throwaway. Phase 0 recreates them as real tests.
