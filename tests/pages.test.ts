import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { loadExamples } from "../scripts/examples.ts";
import { buildPages, licences, SHIPPED } from "../scripts/pages.ts";
import { parseExample } from "../src/examples/format.ts";

const template = `<!doctype html>
<html lang="en">
  <head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'">
    <title>seepipe: old title</title>
    <meta name="description" content="Old description." />
    <link rel="icon" href="./assets/icon.svg" />
    <script type="module" crossorigin src="./assets/index.js"></script>
    <link rel="stylesheet" crossorigin href="./assets/index.css">
  </head>
  <body>
    <div id="app"></div>
  </body>
</html>`;
const examples = loadExamples(), pages = await buildPages(template, examples);
const one = (pattern: RegExp, html: string) => { const all = [...html.matchAll(new RegExp(pattern, "g"))]; expect(all).toHaveLength(1); return all[0]![1]!; };

test("every example has its own address, title and description in the page source", () => {
  expect([...pages.keys()].sort()).toEqual(["examples/index.html", ...examples.map((e) => `examples/${e.slug}/index.html`)].sort());
  const titles = [...pages.values()].map((p) => one(/<title>(.*)<\/title>/, p)), descriptions = [...pages.values()].map((p) => one(/<meta name="description" content="(.*?)" \/>/, p));
  expect(new Set(titles).size).toBe(pages.size);
  expect(new Set(descriptions).size).toBe(pages.size);
  expect(pages.get("examples/find-duplicate-lines/index.html")).toContain("<title>Find duplicate lines in the shell | seepipe</title>");
  expect(titles.concat(descriptions).filter((t) => /old/i.test(t))).toEqual([]);
});

test("the results are in the page source, so it can be read without its script", () => {
  const page = pages.get("examples/top-ip-addresses/index.html")!;
  expect(page).toContain("cat access.log | cut -d&#39; &#39; -f1 | sort | uniq -c | sort -rn | head -5");
  expect(page).toMatch(/7 203\.0\.113\.7</);
  expect(page).toContain("<code>uniq</code> only merges lines"); // `code` in the notes
  for (const [path, html] of pages) {
    // The only script applies the chosen theme.
    expect(html.match(/<script[^>]*>/g), path).toEqual([`<script src="${path === "examples/index.html" ? "../" : "../../"}theme.js">`]);
    expect(html, path).toContain("Content-Security-Policy");
    expect(html, path).toContain(path === "examples/index.html" ? 'href="../assets/index.css"' : 'href="../../assets/index.css"');
  }
});

test("the list links to every example", () => {
  const list = pages.get("examples/index.html")!;
  for (const e of examples) expect(list).toContain(`<a href="./${e.slug}/">${e.title}</a>`);
});

test("text from an example stays text", async () => {
  const evil = `<script>alert("1")</script>&amp;$&`;
  const [, page] = [...(await buildPages(template, [{ slug: "evil", title: evil, summary: evil, notes: evil, steps: [evil], command: "cat f", files: { f: evil + "\n" } }]))].find(([p]) => p.includes("evil"))!;
  expect(page.match(/<script/g)).toHaveLength(1); // our own
  expect(page.split("&lt;script&gt;alert(&quot;1&quot;)&lt;/script&gt;&amp;amp;$&amp;").length - 1).toBeGreaterThanOrEqual(6);
});

test("the example in the guide for contributors works", async () => {
  const guide = readFileSync(new URL("../docs/adding-an-example.md", import.meta.url), "utf8").replaceAll("\r\n", "\n"), example = parseExample(/^````markdown\n(.*?)^````$/ms.exec(guide)![1]!);
  const page = (await buildPages(template, [{ slug: "longest-lines", ...example }])).get("examples/longest-lines/index.html")!;
  expect(page).toContain("17 The boat is small");
  expect(page).toContain("3 → 2 lines");
});

test("a mistake in an example names the file and says what to do", async () => {
  const good = { slug: "my-example", title: "T", summary: "S", steps: ["One."], command: "cat f", files: { f: "a\n" } };
  const fails = (change: object) => expect(buildPages(template, [{ ...good, ...change }])).rejects;
  await fails({ steps: ["One.", "Two."] }).toThrow("examples/my-example.md: The command has 1 step, but the list explains 2. Write one sentence for each step.");
  await fails({ command: "cat f > g" }).toThrow(/^examples\/my-example\.md: seepipe cannot/);
  await fails({ command: "cat other" }).toThrow("examples/my-example.md: Step 1 reads other. Add its content under the heading ## other");
  await fails({ command: "grep '[' f" }).toThrow(/^examples\/my-example\.md: Step 1 \(grep '\[' f\) prints an error: /);
  await fails({ command: "cat a b c d", files: { a: "", b: "", c: "", d: "" } }).toThrow("examples/my-example.md: The command reads 4 files. seepipe can use up to 3.");
  await fails({ command: "sort" }).toThrow(/first step must read one of the files/);
});

test("everything that is part of the page is credited", () => {
  const text = licences();
  const src = new URL("../src/", import.meta.url), used = new Set<string>();
  for (const file of readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f)))
    for (const [, name] of readFileSync(new URL(file.replaceAll("\\", "/"), src), "utf8").matchAll(/(?:from|import) "((?:@[\w-]+\/)?[\w-]+)[^":]*"/g)) used.add(name!);
  expect([...used].sort()).toEqual([...SHIPPED].sort()); // a new package needs a credit
  for (const credit of ["Jason Miller", "The Atkinson Hyperlegible Next Project Authors", "The Atkinson Hyperlegible Mono Project Authors", "SIL OPEN FONT LICENSE", "Earendil Inc.", "reuben olinsky", "Stephen Dolan", "Andrew Gallant", "The Rust Project Developers", "Unicode, Inc", "hashbrown-0.17.1", "dlmalloc-0.2.14", "Apache License"])
    expect(text, credit).toContain(credit);
});
test("each package inside the engine comes with a licence text", () => {
  const parts = readFileSync(new URL("../engine/psh/THIRD-PARTY", import.meta.url), "utf8").split(/^-{79}\n(.+)\n-{79}$/m).slice(1);
  expect(parts.length / 2).toBeGreaterThan(40);
  for (let i = 0; i < parts.length; i += 2) expect(parts[i + 1], parts[i]).toMatch(/Permission is hereby granted|Apache License|Redistribution and use|Its licence is in psh's NOTICE|Permission to use, copy/);
});
