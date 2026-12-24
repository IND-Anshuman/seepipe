# seepipe

Paste a shell pipeline. Click any line. See where it came from and where it went.

![A pipeline that counts IP addresses in a log. Clicking the first result marks the seven log lines behind it, through every step.](docs/seepipe.gif)

**[Open seepipe](https://ind-anshuman.github.io/seepipe/)** or browse the [examples](https://ind-anshuman.github.io/seepipe/examples/).
There is nothing to install. The commands run in your browser, and your text never leaves it.

## An example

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

## What is supported

One pipeline of simple commands, with up to three files that you paste in:

`awk` `base64` `basename` `cat` `comm` `cut` `diff` `dirname` `echo` `find` `grep` `head` `jq` `ls` `md5sum`
`nl` `paste` `printf` `sed` `seq` `sha256sum` `sort` `tail` `tee` `tr` `uniq` `wc` `xargs`

These are compared with GNU. Some others work too, and seepipe marks them "Not tested".

You can also paste a whole script. seepipe never runs it, but lists its pipelines, also those inside loops,
functions and `$(…)`. When a pipeline starts with another program, such as `git` or `curl`, you paste what that
prints and seepipe runs the rest.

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

To run seepipe on your computer you need Node 24:

```sh
npm install
npm test
npm run build
npm run preview
```

Then open <http://localhost:4174>. The browser tests need `npx playwright install` once, and then
`npm run test:browser`. Asking the real GNU tools (`npm run golden`) and building the shell (`npm run engine`)
need Docker.

## Licence

[Apache-2.0](LICENSE). seepipe includes work by others: see the [licence report](docs/licences.md).
