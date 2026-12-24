import { expect, test } from "vitest";
import { parseExample } from "../src/examples/format.ts";

const good = `# Count fruit

See which fruit is most common.

\`\`\`sh
sort fruit.txt | uniq -c
\`\`\`

1. Puts equal lines together.
2. Counts them.

## fruit.txt

\`\`\`text
pear

fig
\`\`\`

## Notes

\`uniq\` only sees neighbours.
`;
test("reads every part of an example", () =>
  expect(parseExample(good)).toEqual({
    title: "Count fruit",
    summary: "See which fruit is most common.",
    command: "sort fruit.txt | uniq -c",
    steps: ["Puts equal lines together.", "Counts them."],
    files: { "fruit.txt": "pear\n\nfig\n" },
    notes: "`uniq` only sees neighbours.",
  }));
test("Windows line endings make no difference", () => expect(parseExample(good.replaceAll("\n", "\r\n"))).toEqual(parseExample(good)));
test("notes are optional", () => expect(parseExample(good.split("## Notes")[0]!).notes).toBeUndefined());
test.each([
  ["a title", good.replace("# Count fruit", ""), /start with a title/],
  ["a summary", good.replace("See which fruit is most common.", ""), /one sentence under the title/],
  ["a command", good.replace("```sh", "```text"), /```sh/],
  ["steps", good.replace(/\d\. .*\n/g, ""), /numbered list/],
  ["a file", good.replace(/## fruit[\s\S]*?```\n\n(?=## Notes)/, ""), /sample file/],
  ["the end of a block", good.replace("fig\n```", "fig"), /never closed/],
])("says so when %s is missing", (_, text, message) => expect(() => parseExample(text)).toThrow(message));
