# seepipe

Your AI wrote this command. See what every step really does.

seepipe shows the shell commands that Claude Code runs in a folder, while it works, and says what each part
does and which parts change something. If you want, it also shows the real lines between the steps.

```sh
npx seepipe
```

Run it in the folder where you use Claude Code. A page opens in your browser. You need Node 22 or newer.

## What it does to your computer

**At first it only reads** the logs that Claude Code writes in your home folder. It never starts, stops or approves a
command, and sends nothing to the internet.

**If you press "Save the lines…",** it adds one setting to `.claude/settings.local.json` in that folder. Claude Code
then starts commands through a [small script](https://github.com/IND-Anshuman/seepipe/blob/main/src/live/wrapper.sh),
which adds `tee` between the steps to save a copy of the lines. You should know that:

- Claude Code checks a command before `tee` is added, so its permission check does not see it.
- The copies can contain passwords or private data. They are in `~/.seepipe` on your computer: at most 1 MB for each
  step, and only for the last 50 commands. They are deleted when you close seepipe.
- Commands that would notice the change, such as those with `PIPESTATUS` or `set -x`, are left alone.

Press Ctrl+C to stop. That removes the setting and the copies. If seepipe was stopped suddenly:

```sh
npx seepipe --off
```

## What it cannot do

- It follows Claude Code only, and only Bash commands.
- The last step is not saved, because that would hide its exit code. seepipe calculates it from the real lines, says
  so, and shows nothing when it cannot.
- Nobody has tried it with Claude Code on macOS yet.

[Try a pipeline without installing anything](https://ind-anshuman.github.io/seepipe/), or read the
[source code](https://github.com/IND-Anshuman/seepipe). Licence: Apache-2.0.
