# seepipe

**Your AI wrote this command. See what every step really does.**

![An AI agent runs a command with six steps. seepipe explains each step, then shows its real lines. Clicking the first result marks the four lines behind it, through every step.](docs/seepipe.gif)

**While your agent works:** run this in the folder where you use Claude Code. It needs Node 22 or newer.

```sh
npx seepipe
```

**Without installing anything:** [open seepipe in your browser](https://ind-anshuman.github.io/seepipe/) and paste a command, or browse
the [examples](https://ind-anshuman.github.io/seepipe/examples/). Your text never leaves the browser.

## While your agent works

A page opens and lists each Bash command that Claude Code runs. Every part of it gets one sentence, also inside loops,
conditions and `$(…)`, and parts that change something, use the network or have an unknown effect are marked. The marks
come from the text of the command, and a program can do more than its name says. At first seepipe only reads the logs
that Claude Code writes.

If you press **Save the lines…**, you also see the real lines between the steps while the command runs, and can click
one to follow it. For this, seepipe adds `tee` between the steps, through a setting of Claude Code in that one folder.
Please know what that means before you turn it on:

- Claude Code checks a command **before** `tee` is added, so its permission check does not see it. The
  [script that adds it](src/live/wrapper.sh) is short, and can only add that fixed text.
- The copies can contain passwords or private data. They stay in `~/.seepipe` on your computer, and are deleted when
  you close seepipe with Ctrl+C. After a sudden stop, run `npx seepipe --off`.
- The last step is not saved, because that would hide its exit code. seepipe calculates it from the real lines and says
  so. When it cannot, it shows nothing.

seepipe never starts, stops or approves a command, and sends nothing to the internet. The tests run on Windows, Linux and
macOS. Nobody has tried it with Claude Code on macOS yet. [How it works](docs/live.md).

**Similar tools:** [WTFlag](https://github.com/Samsong1018/WTFlag),
[claude-explain-bash](https://github.com/Yam-Arieli/claude-explain-bash) and
[shellcards](https://github.com/gracegqy/shellcards) explain the commands of Claude Code in words, and
claude-explain-bash does it right where you approve them. They do not show the data after each step.

## In the browser: an example

Which addresses send the most requests to a web server?

```sh
cat access.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -5
```

seepipe shows the lines after each of the six steps, with one sentence about what the step does. Then you can:

- **Follow a line.** Click `7 203.0.113.7` in the result to see the seven log lines behind it. It works in the
  other direction too.
- **Ask "Where did it go?"** Type some text, and seepipe names the step where it disappears.
- **Skip a step** and see what changes. Without the first `sort`, `uniq -c` counts wrongly.
- **Share it.** The link holds the pipeline and its text, so anyone with the link can read them. A shared
  pipeline never runs until the person who opened it presses Run.

Links between lines are never guessed. seepipe runs a step again on each line alone, or rebuilds its result in
another way, and shows a link only if that gives exactly the real output. Otherwise it says that the step has
no links.

## What the browser version supports

One pipeline of simple commands, with up to three files that you paste in:

`awk` `base64` `basename` `cat` `comm` `cut` `diff` `dirname` `echo` `find` `grep` `head` `jq` `ls` `md5sum`
`nl` `paste` `printf` `sed` `seq` `sha256sum` `sort` `tail` `tee` `tr` `uniq` `wc` `xargs`

These are compared with GNU. Some others work too, and seepipe marks them "Not tested".

You can also paste a whole script. seepipe never runs it, but lists its pipelines, also those inside loops,
functions and `$(…)`. When a pipeline starts with another program, such as `git` or `curl`, you paste what that
prints and seepipe runs the rest.

To look back at what an AI ran for you, open a log of Claude Code. seepipe lists its shell commands. It reads the
log in your browser, never uploads or saves it, and asks before anything from it goes into a link.

A pipeline itself cannot use `&&`, `;`, `>`, `$(…)`, loops or functions. seepipe underlines the part it cannot show
and says what to do instead. Each step stops after 3 seconds or 1 MB of output, and lines can be followed in steps with
up to 1,000 lines.

The page is tested in Chromium, Firefox and WebKit, and works with the keyboard alone.

## Known differences

The commands come from [psh](https://github.com/earendil-works/psh), a shell written in Rust, not from GNU.
The tests run hundreds of steps in both and compare every byte. [Every known difference is listed](docs/differences.md),
and each step says whether its options were compared.

## How to contribute

The easiest start is [an example](docs/adding-an-example.md): one Markdown file, no code. There are also
[issues for a first contribution](https://github.com/IND-Anshuman/seepipe/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

To work on seepipe you need Node 24:

```sh
npm install
npm test
npm run build
npm run preview
```

Then open <http://localhost:4174>. The browser tests need `npx playwright install` once, and then
`npm run test:browser`. `npm run package` makes the npm package in the folder `package/`.
Asking the real GNU tools (`npm run golden`) and building the shell (`npm run engine`) need Docker.

## Licence

[Apache-2.0](LICENSE). seepipe includes work by others: see the [licence report](docs/licences.md).
