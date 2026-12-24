// Writes one page per example, with the results already in it. It runs after the page is built: npm run build
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadNodeEngine, loadNodeParser } from "../src/engine/node.ts";
import type { Example } from "../src/examples/format.ts";
import { parsePipeline } from "../src/parser/parse.ts";
import { Session, type Column, type View } from "../src/ui/session.ts";
import { inputsOf, MAX_FILES } from "../src/view/inputs.ts";
import { trace } from "../src/view/trace.ts";
import { visible } from "../src/view/visible.ts";
import { loadExamples } from "./examples.ts";

type Named = Example & { slug: string };

const SIGNS: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => SIGNS[c]!);
/** Text with `code` in it. */
const prose = (text: string) => escape(text).split("`").map((part, i) => (i % 2 ? `<code>${part}</code>` : part)).join("");
const lineCount = (n: number) => `${n.toLocaleString("en")} line${n === 1 ? "" : "s"}`;

/** `template` is the built index.html. The example pages take their styles and security policy from it. */
export async function buildPages(template: string, examples: Named[]): Promise<Map<string, string>> {
  const parser = await loadNodeParser(), engine = await loadNodeEngine(), session = new Session(() => engine), pages = new Map<string, string>();
  /** Runs an example like the page does. Every mistake that somebody can make in the file gets a clear message. */
  async function run({ command, files, steps }: Named): Promise<View> {
    const parsed = parsePipeline(parser, command);
    if (!parsed.ok) throw new Error([parsed.problem.message, parsed.problem.hint].filter(Boolean).join(" "));
    const count = parsed.steps.length;
    if (count !== steps.length) throw new Error(`The command has ${count} step${count === 1 ? "" : "s"}, but the list explains ${steps.length}. Write one sentence for each step.`);
    for (const step of parsed.steps) for (const name of inputsOf([step]).files) if (!Object.hasOwn(files, name)) throw new Error(`Step ${step.index + 1} reads ${name}. Add its content under the heading ## ${name}`);
    const needed = inputsOf(parsed.steps);
    if (needed.files.length > MAX_FILES) throw new Error(`The command reads ${needed.files.length} files. seepipe can use up to ${MAX_FILES}.`);
    if (needed.stdin) throw new Error("The first step must read one of the files, such as: sort names.txt");
    let view: View | undefined;
    const data = Object.fromEntries(Object.entries(files).map(([name, text]) => [name, new TextEncoder().encode(text)]));
    await session.run({ source: command, steps: parsed.steps, skipped: new Set(), stdin: new Uint8Array(), files: data }, (v) => (view = v));
    for (const { step, result } of view!.columns) {
      if (!step || !result) continue;
      const name = `Step ${step.index + 1} (${step.source})`;
      if (result.stderr) throw new Error(`${name} prints an error: ${result.stderr.trim()}`);
      if (result.status !== "ok") throw new Error(`${name} does not work in seepipe: ${result.status}.`);
    }
    if (view!.warning) throw new Error("The whole command gives another result than its steps one by one.");
    return view!;
  }
  try {
    for (const example of examples) {
      let view: View;
      try {
        view = await run(example);
      } catch (error) {
        throw new Error(`examples/${example.slug}.md: ${(error as Error).message}`);
      }
      pages.set(`examples/${example.slug}/index.html`, page(template, "../../", `${example.title} in the shell`, `${example.summary} See what each step of this command does: ${example.command}`, article(example, view)));
    }
  } finally {
    engine.close();
  }
  const list = examples.map((e) => `<li><h2><a href="./${escape(e.slug)}/">${escape(e.title)}</a></h2><p>${prose(e.summary)}</p><code>${escape(e.command)}</code></li>`).join("\n");
  const intro = `<h1>Shell pipeline examples</h1>\n<p>${examples.length} everyday tasks, with the data after every step.</p>`;
  pages.set("examples/index.html", page(template, "../", "Shell pipeline examples", `${examples.length} everyday shell pipelines, from counting errors to reading JSON, with the data after every step.`, `${intro}\n<ul class="examples">\n${list}\n</ul>`));
  return pages;
}

function article({ slug, title, summary, command, steps, notes }: Named, { columns }: View): string {
  // The path of the first result line, back to where it came from.
  const path = trace(columns.slice(1).map((c) => c.links), columns.length - 1, 0), followed = path.filter((p) => p?.length).length > 1;
  const column = ({ step, title, lines }: Column, i: number) => {
    const marked = new Set(followed ? path[i] : []);
    return `<section class="column" aria-label="${step ? `Step ${step.index + 1}` : escape(title)}">
<header>
<h2>${step ? `<span>${step.index + 1}</span> ` : ""}${escape(title)}</h2>
<p>${step ? prose(steps[step.index]!) : "The text that goes in."}</p>
<p class="count">${i ? `${columns[i - 1]!.lines.length.toLocaleString("en")} → ` : ""}${lineCount(lines.length)}</p>
</header>
<ol class="lines" tabindex="0" aria-label="${step ? `Lines after step ${step.index + 1}` : `Lines of ${escape(title)}`}">
${lines.map((line, k) => `<li${marked.has(k) ? ' class="marked"' : ""}><i>${marked.has(k) ? "▶" : ""}</i><span>${escape(visible(line))}</span></li>`).join("\n")}
</ol>
</section>`;
  };
  return `<h1>${escape(title)}</h1>
<p>${prose(summary)}</p>
<pre class="whole"><code>${escape(command)}</code></pre>
<p><a class="open" href="../../#example.${escape(slug)}">Open it in seepipe</a> to follow any line, change the command, or use your own text.</p>
${followed ? '<p class="key"><i>▶</i> marks the first line of the result, and the lines it came from.</p>' : ""}
<div class="scroller"><div class="columns">
${columns.map(column).join("\n")}
</div></div>
${notes ? `<h2>Good to know</h2>\n<p>${prose(notes)}</p>` : ""}`;
}

function page(template: string, root: string, title: string, description: string, main: string): string {
  const body = `<body>
<div id="app" class="still">
<header class="top"><p class="name"><a href="${root}">see<span aria-hidden="true">|</span>pipe</a></p>${root === "../" ? "" : '<a href="../">All examples</a>'}</header>
<main>
${main}
</main>
<footer><a href="${root}licences.txt">Credits and licences</a></footer>
</div>
</body>
</html>
`;
  // The replacements are functions, because $& has a meaning in a replacement text.
  return template
    .replace(/<title>.*?<\/title>/s, () => `<title>${escape(title)} | seepipe</title>`)
    .replace(/<meta name="description".*?>/s, () => `<meta name="description" content="${escape(description)}" />`)
    .replace(/<meta property="og:title".*?>/s, () => `<meta property="og:title" content="${escape(title)}" />`)
    .replace(/<meta property="og:description".*?>/s, () => `<meta property="og:description" content="${escape(description)}" />`)
    .replace(/<script.*?<\/script>/s, () => `<script src="${root}theme.js"></script>`)
    .replaceAll('"./assets/', () => `"${root}assets/`)
    .replace(/<body>.*$/s, () => body);
}

/** Packages from npm that end up in the finished page. Tools that only build or test it are not part of it. */
export const SHIPPED = ["preact", "@fontsource-variable/atkinson-hyperlegible-next", "@fontsource-variable/atkinson-hyperlegible-mono"];

/** Everything that has to travel with the finished page, in one file. */
export function licences(): string {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").trim(), line = "=".repeat(79);
  const parts: [string, string][] = [
    ["seepipe", read("NOTICE")],
    ...SHIPPED.map((name): [string, string] => [name, read(`node_modules/${name}/LICENSE`)]),
    ["psh, the shell that runs the pipelines", `${read("engine/psh/LICENSE-MIT")}\n\n${read("engine/psh/NOTICE")}`],
    ["Packages inside psh", read("engine/psh/THIRD-PARTY")],
    ["Apache License 2.0, the licence of seepipe itself", read("LICENSE")],
  ];
  return parts.map(([title, text]) => `${line}\n${title}\n${line}\n\n${text}\n`).join("\n\n");
}

if (import.meta.main) {
  const dist = new URL("../dist/", import.meta.url), pages = await buildPages(readFileSync(new URL("index.html", dist), "utf8"), loadExamples());
  for (const [path, html] of pages) {
    mkdirSync(new URL(`${path}/..`, dist), { recursive: true });
    writeFileSync(new URL(path, dist), html);
  }
  writeFileSync(new URL("licences.txt", dist), licences());
  console.log(`${pages.size} example pages written`);
}
