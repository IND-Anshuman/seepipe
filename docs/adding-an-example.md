# Adding an example

An example is one Markdown file in [`examples/`](../examples). You do not need to change any other file.

1. Copy the example below into a new file, such as `examples/longest-lines.md`. Its name becomes the address
   of the page, so use small letters and hyphens.
2. Change it to show your own pipeline.
3. Run `npm install` once, then `npm test`. If something is wrong, the message names your file and says what
   to do.
4. Run `npm run build` and `npm run preview`, then open <http://localhost:4174/examples/> to see your page.
5. Open a pull request.

## What the file looks like

````markdown
# Longest lines

Find the longest lines in a text.

```sh
awk '{ print length($0), $0 }' poem.txt | sort -rn | head -2
```

1. Writes the length in front of each line.
2. Puts the longest line first.
3. Keeps the first two lines.

## poem.txt

```text
The sea is wide
The boat is small
Row on
```

## Notes

awk counts letters, not bytes, so é counts as one.
````

| Part | Rule |
|---|---|
| Title | Says what the reader wants to do, not which command does it |
| Sentence under the title | One line. Search engines show it |
| Command | One pipeline, in a block that starts with ` ```sh `. Its first step reads one of your files |
| Numbered list | One short sentence for each step |
| `## file name` | The content of a file that the command reads. You can add up to three |
| `## Notes` | Optional. A common mistake, or something that surprises people |

Please keep the sample text short, about 5 to 25 lines, and make it up. Never use real names, addresses or
logs. For IP addresses, use the ones reserved for documentation: 192.0.2.x, 198.51.100.x and 203.0.113.x.

## The comparison with GNU

seepipe compares every step of every example with the real GNU tools. That needs Docker, so you can leave it
to us: the `golden` check on your pull request stays red until a maintainer has done it.

If you have Docker, run `npm run golden` and `npm run docs`, and add the files they change to your pull
request.
