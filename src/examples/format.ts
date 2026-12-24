export interface Example {
  title: string;
  summary: string;
  command: string;
  /** One plain sentence per step. */
  steps: string[];
  files: Record<string, string>;
  notes?: string;
}

/** Reads one file from examples/. See docs/adding-an-example.md for the format. */
export function parseExample(markdown: string): Example {
  const [intro, ...sections] = splitSections(markdown.replaceAll("\r\n", "\n"));
  const title = /^# (.+)$/m.exec(intro!.text)?.[1]?.trim();
  if (!title) throw new Error("An example must start with a title, such as: # Find duplicate lines");
  const summary = intro!.text.split("\n").find((l) => l.trim() && !l.startsWith("#") && !/^\d+\. /.test(l))?.trim();
  if (!summary) throw new Error("Write one sentence under the title that says what the example does.");
  const command = intro!.blocks.find((b) => b.language === "sh")?.content.trim();
  if (!command) throw new Error("Put the command in a block that starts with ```sh");
  const steps = [...intro!.text.matchAll(/^\d+\. (.+)$/gm)].map((m) => m[1]!.trim());
  if (!steps.length) throw new Error("Explain each step in a numbered list under the command.");

  const files: Example["files"] = {};
  let notes: string | undefined;
  for (const { heading, text, blocks } of sections) {
    if (heading === "Notes") notes = text.trim();
    else if (blocks[0]) files[heading] = blocks[0].content;
  }
  if (!Object.keys(files).length) throw new Error("Add a sample file: a heading with the file's name, then its content in a block.");
  return { title, summary, command, steps, files, ...(notes && { notes }) };
}

interface Section {
  heading: string;
  text: string;
  blocks: { language: string; content: string }[];
}

/** Splits at each "## " heading. Headings inside a block are content. */
function splitSections(markdown: string): Section[] {
  const sections: Section[] = [{ heading: "", text: "", blocks: [] }];
  let open: { fence: string; language: string; lines: string[] } | undefined;
  for (const line of markdown.split("\n")) {
    const now = sections.at(-1)!, fence = /^(`{3,})(\w*)$/.exec(line);
    if (open) {
      if (line === open.fence) {
        now.blocks.push({ language: open.language, content: open.lines.map((l) => l + "\n").join("") });
        open = undefined;
      } else open.lines.push(line);
    } else if (fence) open = { fence: fence[1]!, language: fence[2]!, lines: [] };
    else if (line.startsWith("## ")) sections.push({ heading: line.slice(3).trim(), text: "", blocks: [] });
    else now.text += line + "\n";
  }
  if (open) throw new Error("A block that starts with ``` is never closed.");
  return sections;
}
