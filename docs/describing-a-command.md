# Describing a command

seepipe explains every step in plain words. No AI writes them: they come from files in this repository, and
somebody has read each one.

- [`data/tools/`](../data/tools) has one file per program, such as `git.json`. This is where you add a program or
  an option.
- [`descriptions/`](../descriptions) has small functions for commands whose sentence depends on their words, such
  as "Keeps the first 5 lines." Options that such a sentence does not mention come from `data/tools/`.

## Add an option

Open the file of the program and add a line under `options`:

```json
{
  "options": {
    "-n": "shows line numbers",
    "-m <number>": "stops after this many matches in a file"
  }
}
```

The text follows the name of the option, so write it to read as "-n shows line numbers". Start with a small
letter and leave out the full stop. If the option takes a value, say so in angle brackets. Otherwise seepipe
takes the value for something else.

## Add a program

Make a new file, such as `data/tools/rsync.json`:

```json
{
  "does": "Copies files, and skips what is already there.",
  "options": {
    "-a": "keeps dates, owners and folders"
  }
}
```

| Part | Meaning |
|---|---|
| `does` | One sentence that is always true, whatever the options are |
| `with` | Optional. Used when a word follows. `` `{1}` `` stands for that word, as in "Runs the Python program \`{1}\`." |
| `options` | A few words for each option |
| `commands` | For programs such as `git log`: the same parts again, for each subcommand |
| `wraps` | `true` if the rest of the line is another command, as in `timeout 5 sort f` |

## Before you open a pull request

1. Check every sentence with the program's own help or manual. A missing description is better than a wrong one.
2. Use plain words that a beginner knows.
3. Run `npm install` once, then `npm test`. If something is wrong, the message names the file and the option.
