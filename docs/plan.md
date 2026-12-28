# seepipe: plan

Status: **approved on 22 December 2026, updated on 24 December 2026** with commands from an AI. Section 6 shows what is done. Evidence is in [research.md](research.md).

> **Pitch:** Your AI wrote this command. See what every step really does.
>
> **Second pitch:** See what every step of a shell command does to your data.

**Success:** a stranger understands a confusing pipeline within 15 seconds, with nothing to install.

---

## 1. What changes from the brief

| # | Brief | This plan | Why |
|---|---|---|---|
| 1 | wasi-sh first, psh later | **psh first**, rebuilt wasi-sh as the fallback | wasi-sh gave 15 silent wrong answers in 108 steps; psh gave 6, mostly edge cases |
| 2 | sh-syntax parser | **psh's own parser** | One-eighth the size, and it cannot disagree with the engine |
| 3 | Guess links per command, by line count | **Prove links by replaying lines** | It refuses `sed '2d'`, the case the brief warns about |
| 4 | Gate: four pipelines must match | **About 100 steps, with zero unexplained silent errors** | wasi-sh passes the old gate and is still wrong on `sort -k` |
| 5 | Self-check catches wrong output | Keep it, and add a **"checked against GNU" mark** per option | An engine agrees with its own mistakes |
| 6 | Compare with Ubuntu | **Debian, pinned by digest** | Ubuntu 26.04 no longer uses GNU tools by default |
| 7 | lz-string for links | **The browser's built-in compression** | No dependency, and unpacking can stop at 1 MB; lz-string unpacks everything first |
| 8 | First load under 2 MB | **Page under 150 KB; engine under 2 MB, loaded after** | psh alone is 1.96 MB. Example pages show saved results at once |
| 9 | jq excluded | **jq included** | It is already inside psh |
| 10 | "Do not add features" | Adds the features in section 3 | You asked for a broader scope |

Everything else in the brief still applies, including asking you before any publish, push, deploy, post or
paid service.

## 2. Decisions for you

| Decision | My recommendation |
|---|---|
| Name | **seepipe.** It matches this repository and is free on npm. Check domains and trademarks yourself |
| Licence | **Keep Apache-2.0,** already in the repository. The brief says MIT; either works with psh |
| Engine | **psh,** if it passes Phase 0 |

Approving this plan accepts all three unless you say otherwise.

## 3. Scope

### Version 1: the smallest thing worth launching

| Feature | Why it earns its place |
|---|---|
| Paste a pipeline and see every step | The base. Not enough alone: Stream Editor has it |
| **Follow a line** forwards and backwards | The main difference, and the demo |
| **"Where did it go?" search:** type text, see the step where it disappears | Answers the most common debugging question directly |
| **Safety label per step:** reads only, changes files, uses the network | Supports the second pitch; psh already provides it |
| **"Checked against GNU" mark** per command and option | Trust. No tool I found does this |
| Turn a step off and see the effect | Cheap once steps run separately |
| Share links, and 20 example pages | How it spreads, and how search engines find it |

### Added on 24 December 2026: commands from an AI

In one Claude Code log, 275 shell commands held 533 pipelines, but only 7 were a single pipeline, which is
all that seepipe accepted. With pasted text, 454 of the 533 can run. It is one session, so the numbers are a hint.

| Feature | Rules |
|---|---|
| **Paste a whole script** and get a list of its pipelines, with their place in the script | Found with the parsed tree, also inside loops, conditions and `$(…)`. The script itself never runs |
| **A label for each pipeline** | See below |
| **Paste the output of the first step,** then run the rest | Output is never invented |
| **Open a Claude Code log** and list its shell commands by time, with the AI's own descriptions | Read in the browser, never uploaded or saved, and the page says so. Unknown formats are refused with a message |

| Label | When |
|---|---|
| Ready | Every step is supported, and the text is included |
| Needs text | Only the first step is an outside program or a missing file |
| Cannot run here | Another step is an outside program, or uses unknown shell variables. Only the step list is shown |

Decisions made with this update:

- `jq` stays supported, because it is inside psh.
- The 39 description files in `descriptions/` stay. `data/tools/` holds reviewed descriptions for missing
  options and for outside programs such as `git`. Otherwise the page says "no description yet", with a link to
  add one.
- "Ready" will be rare, because most commands read a file that is not in the paste. Both labels are listed.
- Nothing from a log enters a share link by default. The page shows exactly what would be shared, and asks.
- PowerShell commands in a log are skipped, and the page says how many.
- Five examples in the style of an AI are added to the 20, which makes 25.
- The rule about refusing `&&`, `;` and loops applies only to the one pipeline that is run.

### After launch, in this order, only if people come

| Version | Feature | Who it attracts | Start when |
|---|---|---|---|
| 1.1 | Running `>`, `&&`, `;` and `$(…)` in the browser version. The live version [explains them](whole-command.md) since 28 December 2026 | People checking AI-written commands | The refusal message is a common complaint |
| 1.2 | **Portability warnings:** "this `sed -i` fails on macOS" | Anyone who writes scripts; one rule per file, so easy to contribute | 5 or more outside contributors, or repeated requests |
| 1.3 | **Embed on other sites:** `<see-pipe>` in blogs, docs and courses | Teachers and writers, who bring readers | Someone asks to embed it |
| ~~2.0~~ | ~~Command-line version in Rust~~ | | Replaced by the live version, Phase 4b |
| 2.1 | `@seepipe/core` on npm, and a documented trace file format | Tool and agent builders | Two separate requests |

Portability warnings are the strongest growth idea: useful daily, easy to contribute to, and not covered
by any project I found.

### Not planned

Accounts, a server, saved history, AI explanations, running full scripts, a session viewer, logs from other
agents, lessons or games, a VS Code extension,
and running commands on the user's computer from the web page.

## 4. What the user sees

```text
┌ seepipe ─────────────────────────────────────────── [Examples] [Share] [◐] ┐
│ cat access.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -5       │
│ Files: access.log (120 lines) [edit]    Where did it go? [10.0.0.12    ]   │
├───────────────┬──────────────┬──────────────┬──────────────┬───────────────┤
│ 1 cat         │ 2 cut        │ 3 sort       │ 4 uniq -c    │ 5 sort -rn    │
│ Reads a file  │ Keeps field 1│ Puts lines in│ Counts equal │ Largest number│
│               │ of each line │ order        │ neighbours   │ first         │
│ ✓ GNU · reads │ ✓ GNU · reads│ ✓ GNU · reads│ ✓ GNU · reads│ ✓ GNU · reads │
│ 120 out       │ 120 → 120    │ 120 → 120    │ 120 → 7      │ 7 → 7         │
│               │ ~ changed    │ ↕ moved      │ ⊕ merged     │ ↕ moved       │
│▶10.0.0.12 - - │▶10.0.0.12    │▶10.0.0.12    │▶  15 10.0.0. │▶  15 10.0.0.12│
│ 8.8.8.8 - -   │ 8.8.8.8      │▶10.0.0.12    │    8 8.8.8.8 │    8 8.8.8.8  │
└───────────────┴──────────────┴──────────────┴──────────────┴───────────────┘
```

- Selecting a line marks its whole path (▶) across every column. Escape clears it.
- Every state has a symbol and a word, never colour alone.
- On a phone the columns stack, and the selected path stays pinned at the top.
- A step with no proved links says "Rewritten: links not available for this step".
- Sort steps note: "Sorted in byte order. Your computer may order capital letters differently."

## 5. Design

```text
command ─► parser ─► steps ─► runner (Worker) ─► output per step ─► view
                       │            ▲                   │             ▲
                       ▼            │                   ▼             │
                 safety label   sample files       link finder ───────┘
                 GNU mark                          (background)
```

**Tools:** TypeScript, Vite, Preact, Vitest, Playwright. The parser, runner and link finder contain no
interface code, so they can be tested in Node.

*Why TypeScript:* it catches mismatches between these parts before the code runs, much like Rust's
compiler, though its checks disappear at run time. Turn on `strict` from the first commit.

### 5.1 Core types

```ts
// "status" lists every possible outcome, like a Rust enum.
type StepStatus = "ok" | "timeout" | "truncated" | "unsupported" | "not-run";

interface Step {
  index: number;
  source: string;            // exact text the user typed
  span: [number, number];    // positions in the JavaScript string, not bytes
  command: string;           // "sort"
  safety: "reads" | "changes-files" | "network" | "unknown";
  check: "checked" | "unchecked" | "known-difference";
}

interface StepResult {
  stdout: Uint8Array;        // bytes, so invalid text survives
  stderr: string;
  exitCode: number;
  status: StepStatus;
}

interface Engine {
  name: string;
  version: string;           // psh commit
  run(step: string, stdin: Uint8Array, files: Record<string, Uint8Array>): Promise<StepResult>;
}

interface Links {
  method: "filter" | "reorder" | "group" | "replayed" | "none";
  // For each output line, the input lines it came from.
  from: number[][];
  dropped: number[];         // input lines that produced nothing
}
```

### 5.2 Parser

- Use the parser inside `psh.wasm`, and read the top-level pipeline from its outline. A separate parser file
  would be 0.16 MB more to download.
- Convert its byte positions to JavaScript string positions in one tested function.
- Accept one pipeline of simple commands, with quotes, leading variables and `<`.
- Refuse `&&`, `||`, `;`, `&`, `|&`, `>`, loops, functions and `$(…)`, underlining the exact characters and
  saying what to do instead.
- Limit commands to 10,000 characters.

### 5.3 Runner

- Run in our own Web Worker. Compile the engine once and pass the compiled module to each new Worker, so
  replacing a stuck one is cheap.
- Give each step a fresh shell and the exact bytes from the previous step.
- Limits: 3 seconds and 1 MB of output per step. At the limit, end the Worker, keep the output collected so
  far, and mark the step.
- The Worker must post output in chunks as it arrives. Otherwise a killed step loses everything.
- Add `yes` as a small JavaScript command. Consider `tac`, `fold`, `rev` and `column` only if examples need
  them. Each needs its own GNU tests.
- Report unknown commands from the engine's missing-command list. In a pipeline, exit codes can hide them.
- After all steps, run the whole pipeline once. Warn if the result differs. Skip this for steps that hit a
  limit, and for `date`, `$RANDOM` and `shuf`.
- An endless step says: "This step never stops by itself." If the whole-pipeline run shows the next step
  closed the pipe (exit code 141), add: "In a real shell, the next step stops it."

### 5.4 Link finder

It runs after the output is visible and tries these methods in order. The first that is **confirmed** wins.

| Method | Commands | Confirmed when |
|---|---|---|
| Position | `cat`, `head`, `tail` | Output is exactly the start or end of the input |
| Filter | `grep` without `-o`, `-c`, `-n` or context options | Output lines appear in the input in order; equal lines share one fate |
| Reorder | `sort` without `-u` | Input and output hold the same lines, the same number of times |
| Group | `uniq`, `uniq -c`, plain `sort -u` | Rebuilding the groups gives exactly the real output |
| Replay | Everything else | Running each line alone and joining the results gives exactly the real output |
| None | Anything not confirmed | Show "Rewritten" |

Rules:

- **Never draw an unconfirmed link.** "None" is a correct answer.
- Replay is limited to 1,000 lines and 3 seconds. Above that, show "Too large to link".
- Never replay a step that changes files or gives different output each time.
- Handle a missing final newline, Windows line endings, blank lines and zero bytes. The quick test used a
  shell loop, which loses some of these, so the real version must pass each line from JavaScript.
- Highlight changed characters only when one input line made one output line.
- Replay shows that the links reproduce the output. It is strong evidence, not a mathematical proof, so the
  interface says "linked", and the documentation explains how.

### 5.5 "Checked against GNU" mark

- Every golden test records its command and options, such as `sort -k -n`.
- A build script writes those combinations to `coverage.json`.
- The page shows ✓ when all of a step's options are covered, **?** when some are not, and **≠** with an
  explanation when `differences.md` lists a known difference.
- This makes each new test visible to users, which rewards contributors.

### 5.6 Share links and safety

- Format: `#v1.` followed by compressed command, files and options. Nothing after `#` reaches a server.
- Stop unpacking at 1 MB. Warn above 8 KB. A damaged link shows a message, never a blank page.
- Show the warning: "Anyone with this link can read your sample data."
- **Never run a shared command automatically.** Show it, then wait for Run.
- Insert output as text only. A strict Content-Security-Policy blocks inline scripts.
- No analytics in version 1. The privacy claim must be easy to verify.

### 5.7 Example pages

- One file per example: command, files, title, one sentence per step, and notes.
- The build runs the engine and writes a normal HTML page with the results already in it. It is readable
  before the engine loads, and by search engines.

### 5.8 Repository

```text
src/parser   src/engine   src/link   src/share   src/ui
engine/psh.lock          pinned commit and checksums
scripts/build-engine     builds psh from that commit
examples/                one file per example
descriptions/            one file per command: plain-English sentences
tests/golden/            expected output from GNU tools
tests/browser/           the finished page in Chromium, Firefox and WebKit
docs/differences.md      docs/adding-an-example.md
NOTICE                   credits required by psh and the code it includes
```

## 6. Phases

Work stops at the end of each phase. You get the evidence for each "done when" item, then decide.

### Phase 0: prove it (throwaway code)

1. Start Docker. Build a Debian image pinned by digest, with GNU coreutils, grep, sed, gawk and jq.
2. Build psh from a pinned commit. Record the commit, sizes and checksums.
3. Turn the research pipelines into a repeatable comparison, about 100 steps, with `LC_ALL=C`.
4. Build one unstyled page: five pipelines, every step's output, and click-to-follow on pipeline 1.
5. Draft a message to psh's author about release plans, a stable interface, and `yes`, `tac` and `fold`.
   **You send it.**

**Done when**

- [ ] Pipelines 1 to 4 match GNU at every step.
- [ ] Every other step matches, fails with a clear error, or has a written explanation. Research found 88%
      matching so far, and all 6 silent differences are explained.
- [ ] `yes | head -3` shows three lines, and `yes` alone does not freeze the page.
- [ ] Following a line works on pipeline 1.
- [ ] Three people outside the project can explain pipeline 1 from the page. You arrange this.
- [ ] At least two of those three say, unprompted, that they would use it or name a use for it.

**Stop if** pipelines 1 to 4 fail on psh and also on a rebuilt wasi-sh, or if nobody sees a use for it. The
second result is worth having before the real work starts.

### Phase 1: core library, no interface

| Order | Build | Main tests |
|---|---|---|
| 1 | Project setup, CI on Linux, engine build script | A clean checkout builds and passes |
| 2 | Parser and position conversion | Quotes, escapes, `grep 'a\|b'`, emoji, Hindi, empty input, open quotes, every refused feature |
| 3 | Worker, limits, engine adapter | Endless output, endless loop, one huge line, unknown command, invalid UTF-8 |
| 4 | Golden tests and `coverage.json` | All 20 examples, every step, byte for byte |
| 5 | Link finder | Duplicates, blank lines, no final newline, Windows endings, `sed '2d'` must be refused |
| 6 | Safety labels | `rm`, `tee`, `sed -i`, `find -delete`, `curl`, plain readers |

For the link finder, also generate random inputs and commands, then check that no confirmed link points to a
line that could not have produced it.

**Done when**

- [x] All 20 examples pass in Node.
- [x] Every known difference is in `differences.md`. There is no hidden skip list.

Changes made while building it:

- `awk`, `sed`, `grep` and similar have a fourth mark, "options-only": the options are tested, but not this program or pattern.
- Links are also refused when a step prints an error message, or prints something without any input (`echo b`).
- `Links` also says which file the lines came from, and why there are no links.

### Phase 2: a page people can use

1. Command box, up to three sample files, a Run button, and error underlining.
2. Columns with descriptions, counts, labels and the first 200 lines.
3. Follow a line, "Where did it go?" and turning a step off.
4. Phone layout, light and dark themes, keyboard control and screen-reader text.
5. Errors shown on the step that caused them. Later steps show "not run" or their real result.

**Done when**

- [ ] You can paste the first four pipelines and understand each without help.
- [x] Every action works with the keyboard alone, and an automated accessibility check reports no errors.
- [x] Page under 150 KB and engine under 2 MB, compressed. Six steps on 1,000 lines in under one second.
      Real numbers reported. Page 100 KB, engine 1,958 KB. About 0.2 seconds on a quiet laptop, up to 1.2 on a busy one.

### Phase 3: sharing and examples

1. Share links with the safety rules above.
2. Twenty example pages, built in advance.
3. `docs/adding-an-example.md`: a newcomer adds an example by creating one file.
4. Licence report: what psh and the code it includes require us to credit.

**The 20 examples**

| Logs | Text | Data and files |
|---|---|---|
| Top IP addresses | Most common words | Sum a CSV column |
| Count errors by type | Find duplicate lines | Total per customer |
| Requests per hour | Remove duplicates, keep order | Rows above a value |
| Slowest requests | Extract email addresses | Sort CSV by a column |
| Status code totals | Remove blank lines | Compare two columns |
| Lines around an error | Change upper to lower case | Largest files from saved `du` output |
| | Replace text on matching lines | Read fields from JSON with jq |

**Done when**

- [x] A link opened in a fresh browser gives the same result in Chromium, Firefox and WebKit.
- [x] Damaged, oversized and script-containing links are handled safely.
- [x] Every example has its own address, title and description in the page source.

Changes made while building it:

- An example page is plain HTML. Its only script applies the chosen theme. A link on it opens the example in seepipe, where it runs at
  once, because the command comes from this repository and not from the link.
- The "options" in a share link are the steps that are left out.
- psh's notice does not cover the packages compiled into it, so the engine build also writes `THIRD-PARTY`.
- A new example passes the tests without GNU's answers. The `golden` job in CI fails until they are saved.

### Phase 4: commands from an AI

1. First check: five real AI commands, chosen by you and cleaned of private data. **Nothing is built unless the
   parser finds the right pipelines in at least four.**
2. Paste a whole script: the list, the three labels, and pasting the first step's output. **Built.**
3. Descriptions in `data/tools/`, and five new examples. **Built.** Programs come first that were most common in one
   real log.
4. Open a log. The reader is separate from the other code, in `src/sessions/`. **Built.**
5. Sharing asks first when the text came from a log. **Built.** It asks as long as a log is open, and shows
   everything that the link would hold.

Tests also cover heredocs, `|` inside quoted Python code, very long scripts, damaged logs, an unknown log
format, and that nothing from a log enters a link without a clear yes.

**Done when**

- [x] The parser finds the right pipelines in at least four of the five commands. It was right in all five.
- [x] You can open one of your own logs, find a "Needs text" pipeline, paste its input and see every step.
  You confirmed this on 25 December 2026.

If logs take more than two days, launch with pasted scripts only, and say so.

### Phase 4b: the live version

Decided on 25 December 2026: seepipe shows an agent's commands while it works, as the npm package `seepipe`. The
website stays as the demo. The design, the evidence and the open points are in [live.md](live.md). This replaces
version 2.0 in the table above.

### Phase 5: launch files

1. README in this order: recording, link, one example, what is supported, known differences, how to
   contribute.
2. A new 15-second recording: a long AI command goes in, and one confusing pipeline becomes clear.
3. Eight to ten starter issues, each with the file to change and how to test it.
4. Draft posts for you to send.
5. The new pitch in the README, page, preview picture and posts. The README mentions WTFlag, claude-explain-bash
   and shellcards fairly: they explain commands in words, but do not show the data after each step.

**Done when**

- [ ] CI is green.
- [ ] You approve the README and the posts.

## 7. Launch

| Where | Rule found | What it means |
|---|---|---|
| [Hacker News](https://news.ycombinator.com/showhn.html) | Must be something people can try. No quickly generated one-offs. Do not ask friends to vote | Explain how links are proved. Be there to answer |
| [Lobsters](https://lobste.rs/about) | By invitation. No self-promotion in your first 70 days, and then under a quarter of your activity | Skip it unless you already have an account |
| Reddit | Rules differ by community; I have not checked a specific one | Check on the day |

- Lead with the unusual part: "Show HN: Click a line in a shell pipeline and see where it went."
- Tell teachers and authors of shell tutorials directly. Pandas Tutor suggests teaching is a real audience.
- Also ask the uutils team whether they plan a step-by-step view. I draft it, you send it.

**Stop rule,** unchanged: 30 days after launch, archive or hand over the project if it has both fewer than 50
stars and fewer than three issues or pull requests from strangers.

## 8. Main risks

| Risk | Chance | Response |
|---|---|---|
| Few people care | High | Ask about use in Phase 0; keep version 1 small; stop rule |
| psh changes or is abandoned | Medium | Pin a commit and build it ourselves; the licence allows a fork; keep `Engine` replaceable |
| Wrong output with no error | Medium | Golden tests, the GNU mark, public differences |
| psh grows past 2 MB | Medium | Ask for a build without `rg` and `fd`; load it after the page |
| Links are slow on large input | Medium | Background work with line and time limits |
| A larger project copies the idea | Low to medium | Examples, tested accuracy and portability rules are harder to copy than the view |

## 9. Next step

The live version is built. What is left before the launch is in [live.md](live.md), section 9, and in Phase 5.
