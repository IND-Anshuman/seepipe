import type { Page } from "@playwright/test";
import { readLink } from "../../src/share/link.ts";
import { accessible, command, expect, finished, lines, step, test } from "./helpers.ts";

const SECRET = "hunter2-token";
const entry = (command: string, description: string, minute: number, name = "Bash") => ({
  type: "assistant", timestamp: `2026-12-24T10:${String(minute).padStart(2, "0")}:00.000Z`,
  message: { role: "assistant", content: [{ type: "tool_use", id: `${name}-${minute}`, name, input: { command, description } }] },
});
const LOG = [
  entry("npm ci", "Install the packages", 1),
  entry(`curl -s -H 'Auth: ${SECRET}' https://example.com/a | sort | uniq -c; git log --oneline | cut -d' ' -f2- | sort`, "Count the answers", 2),
  entry("seq 5 | tail -2", "Try something small", 3),
  entry("sort names.txt | uniq -d", "Find repeated names", 4),
  entry("Get-Item x", "Look at a file", 5, "PowerShell"),
  entry("python3 - <<'E'\nprint('a very long program')\nE\nls | wc -l; ls | head; cat b | uniq; cat a.json | python3 x.py", "Make a report", 6),
];
const text = (entries: unknown[]) => entries.map((e) => JSON.stringify(e)).join("\n") + "\n";
const file = (content: string, name = "session.jsonl") => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from(content) });
const choose = (page: Page, content = text(LOG)) => page.locator("input[type=file]").setInputFiles(file(content));

const list = (page: Page) => page.getByRole("region", { name: "Commands in this log" });
const item = (page: Page, label: string) => list(page).getByRole("listitem").filter({ hasText: label });
const open = (page: Page, label: string) => item(page, label).getByRole("button", { name: "See its pipelines" }).click();
const back = (page: Page) => page.getByRole("button", { name: "Back to the log" });
const share = (page: Page) => page.locator(".share");

test("a log becomes a list of its commands, and nothing leaves the browser", async ({ page }) => {
  await expect(page.getByText("It is never uploaded or saved.")).toBeVisible(); // said beside the button, before anybody uses it
  const sent: string[] = [];
  page.on("request", (r) => sent.push(r.url() + (r.postData() ?? "")));
  await choose(page);
  await expect(list(page).getByRole("heading")).toHaveText("5 shell commands in session.jsonl");
  await expect(list(page).getByRole("heading")).toBeFocused();
  await expect(list(page).getByRole("listitem").first()).toContainText("Make a report"); // the newest
  // The pipelines are what people look for, not the first lines of a long script.
  await expect(item(page, "Make a report").locator("pre")).toHaveText("ls | wc -l\nls | head\ncat b | uniq\nand 1 more");
  await expect(page.getByText(".claude/projects")).toBeVisible();
  await expect(item(page, "Count the answers")).toContainText("2 need text");
  await expect(item(page, "Count the answers").locator("time")).toHaveAttribute("datetime", "2026-12-24T10:02:00.000Z");
  await expect(item(page, "Install the packages")).toContainText("No pipeline");
  await expect(item(page, "Install the packages").getByRole("button")).toHaveCount(0);
  await expect(list(page)).toContainText("1 PowerShell command is left out.");
  await expect(command(page)).toHaveCount(0); // one thing at a time
  await accessible(page);
  expect(sent).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href]))).not.toContain("example.com");
});

test("from a log to every step: filter, open, paste, run, and back", async ({ page }) => {
  await choose(page);
  await list(page).getByRole("radio", { name: "Ready (1)" }).check();
  await expect(list(page).getByRole("listitem")).toHaveCount(1);
  await list(page).getByRole("radio", { name: "Needs text (3)" }).check();
  await expect(list(page).getByRole("listitem")).toHaveCount(3);
  await open(page, "Count the answers");
  await expect(back(page)).toBeFocused();
  await expect(page.locator("p.chosen", { hasText: "Count the answers" })).toBeVisible();
  await page.getByRole("button", { name: "Paste its text" }).nth(1).click();
  await page.getByRole("textbox", { name: "Output of git log --oneline" }).fill("1a2b b\n3c4d a");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await finished(page);
  expect(await lines(page, 2)).toEqual(["a", "b"]);
  await accessible(page);
  await back(page).click();
  // The list is as it was.
  await expect(list(page).getByRole("radio", { name: "Needs text (3)" })).toBeChecked();
  await expect(item(page, "Count the answers").getByRole("button")).toBeFocused();
  await expect(step(page, 1)).toHaveCount(0);
  // Text and samples of ours never stand in for a file of the next command.
  await open(page, "Find repeated names");
  await expect(command(page)).toHaveValue("sort names.txt | uniq -d");
  await expect(page.getByRole("textbox", { name: "names.txt" })).toHaveValue("");
});

test("nothing from a log enters a link without a clear yes", async ({ page }) => {
  // Even when Share was used before.
  await page.locator("summary", { hasText: "Share" }).click();
  await expect(page.getByRole("textbox", { name: "Link" })).toBeVisible();
  await choose(page);
  await open(page, "Count the answers");
  await expect(share(page)).toHaveCount(0); // a whole script cannot be shared
  await page.getByRole("button", { name: "Paste its text" }).nth(1).click();
  const box = page.getByRole("textbox", { name: "Output of git log --oneline" });
  await box.fill("1a2b b");
  await page.locator("summary", { hasText: "Share" }).click();
  await expect(share(page)).toContainText("Commands can contain passwords and private file names.");
  await expect(page.getByRole("textbox", { name: "Link", exact: true })).toHaveCount(0);
  // It shows exactly what the link would hold.
  await expect(share(page).getByRole("textbox", { name: "Pipeline in the link" })).toHaveValue("cut -d' ' -f2- | sort");
  await expect(share(page).getByRole("textbox", { name: "Text for the first step in the link" })).toHaveValue("1a2b b");
  await accessible(page);

  await share(page).getByRole("button", { name: "Yes, make a link with this" }).click();
  const link = page.getByRole("textbox", { name: "Link", exact: true });
  await expect(link).toHaveValue(/#v1\./);
  expect(await readLink(new URL(await link.inputValue()).hash)).toEqual({ ok: true, shared: { command: "cut -d' ' -f2- | sort", texts: { "": "1a2b b" }, skipped: [] } });

  // The yes was for that text only.
  await box.fill(`1a2b ${SECRET}`);
  await expect(link).toHaveCount(0);
  await expect(share(page).getByRole("button", { name: "Yes, make a link with this" })).toBeVisible();
  expect(page.url()).not.toContain("#v1"); // and the address of the page never holds it
});

test("a command that was typed while a log is open is also asked about, until the log is closed", async ({ page }) => {
  await choose(page);
  await open(page, "Try something small");
  await expect(page.getByRole("button", { name: "Run", exact: true })).toBeEnabled();
  await command(page).fill("sort private.txt");
  await page.getByRole("textbox", { name: "private.txt" }).fill(SECRET);
  await page.locator("summary", { hasText: "Share" }).click();
  await expect(share(page).getByRole("button", { name: "Yes, make a link with this" })).toBeVisible();

  await back(page).click();
  await page.getByRole("button", { name: "Close the log" }).click();
  await expect(list(page)).toHaveCount(0);
  await expect(command(page)).toHaveValue(/^cat access\.log/);
  // Nothing of it is left behind.
  await command(page).fill("sort private.txt");
  await expect(page.getByRole("textbox", { name: "private.txt" })).toHaveValue("");
  await command(page).fill("cut -c1-3 | sort");
  await expect(page.getByRole("textbox", { name: "Text for the first step" })).toHaveValue("");
});

test("a log can be dropped anywhere on the page", async ({ page }) => {
  const data = await page.evaluateHandle((content) => {
    const data = new DataTransfer();
    data.items.add(new File([content], "dropped.jsonl"));
    return data;
  }, text(LOG));
  await page.dispatchEvent("footer", "dragover", { dataTransfer: data });
  await page.dispatchEvent("footer", "drop", { dataTransfer: data });
  await expect(list(page).getByRole("heading")).toHaveText("5 shell commands in dropped.jsonl");
});

test("damaged and unknown files get a message, and the page still works", async ({ page }) => {
  await choose(page, "just some text\n");
  await expect(page.getByRole("alert")).toContainText("This is not a Claude Code log.");
  await choose(page, '{"kind":"tool","cmd":"ls"}\n');
  await expect(page.getByRole("alert")).toContainText("seepipe does not know this format.");
  await accessible(page);
  await choose(page, `${text(LOG)}{"type":"assis`);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(list(page)).toContainText("1 damaged line was skipped.");
});

test("text in a log stays text, and a long log shows its commands in parts", async ({ page }) => {
  const evil = "<img src=x onerror=document.title=1>";
  await choose(page, text(Array.from({ length: 59 }, (_, i) => entry(`echo '${evil}' | cat`, `${evil} ${i}`, i))));
  await expect(list(page).getByRole("listitem")).toHaveCount(50);
  await expect(list(page).getByRole("listitem").first()).toContainText(evil);
  await list(page).getByRole("button", { name: "Show 9 more" }).click();
  await expect(list(page).getByRole("listitem")).toHaveCount(59);
  await expect(page.locator("img")).toHaveCount(0);
  expect(await page.title()).toMatch(/^seepipe/);
});
