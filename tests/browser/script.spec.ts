import type { Page } from "@playwright/test";
import { deflateSync } from "node:zlib";
import { accessible, command, expect, finished, lines, step, test } from "./helpers.ts";

const SCRIPT = `cd ~/project && npm run build
for f in a b; do
  git log --oneline | cut -d' ' -f2- | sort
done
printf 'b\\na\\nb\\n' | sort | uniq -c
sort names.txt | uniq -d
cat results.json | python3 report.py | head -5`;

const list = (page: Page) => page.getByRole("region", { name: "Pipelines in this script" });
const item = (page: Page, n: number) => list(page).getByRole("listitem").filter({ has: page.locator("[data-pipeline]") }).nth(n - 1);
const back = (page: Page) => page.getByRole("button", { name: "Back to the script" });

test("a script becomes a list of its pipelines, and nothing runs", async ({ page }) => {
  await command(page).fill(SCRIPT);
  await expect(list(page).getByRole("heading")).toHaveText("4 pipelines in this script");
  await expect(item(page, 1)).toContainText("Line 3, in a loop");
  await expect(item(page, 1)).toContainText("Needs text");
  await expect(item(page, 1)).toContainText("git log --oneline");
  await expect(item(page, 2)).toContainText("Ready");
  await expect(item(page, 3)).toContainText("Needs text");
  await expect(item(page, 4)).toContainText("Cannot run here");
  await expect(page.getByRole("button", { name: "Run", exact: true })).toBeDisabled();
  await expect(command(page)).not.toHaveAttribute("aria-invalid"); // a script is not a mistake
  await expect(page.locator("#problem")).toBeEmpty();
  await expect(step(page, 1)).toHaveCount(0); // the results of the pipeline before would confuse
  await accessible(page);
});

test("a ready pipeline shows its steps, and the script is one click away", async ({ page }) => {
  await command(page).fill(SCRIPT);
  await item(page, 2).getByRole("button", { name: "See every step" }).click();
  await finished(page);
  await expect(command(page)).toHaveValue("printf 'b\\na\\nb\\n' | sort | uniq -c");
  expect(await lines(page, 3)).toEqual(["      1 a", "      2 b"]);
  await expect(back(page)).toBeFocused(); // the button that was used is gone
  await accessible(page);
  await back(page).click();
  await expect(command(page)).toHaveValue(SCRIPT);
  await expect(item(page, 2).getByRole("button")).toBeFocused();
});

test("the output of the first step can be pasted, and the rest runs", async ({ page }) => {
  await command(page).fill(SCRIPT);
  await item(page, 1).getByRole("button", { name: "Paste its text" }).click();
  const box = page.getByRole("textbox", { name: "Output of git log --oneline" });
  await expect(box).toBeFocused();
  await expect(page.getByRole("status").first()).toHaveText("Paste the output of git log --oneline, then press Run.");
  await expect(step(page, 1)).toHaveCount(0); // no results of another pipeline while it waits
  await expect(command(page)).toHaveValue("cut -d' ' -f2- | sort");
  await box.fill("1a2b fix the test\n3c4d add a list");
  await box.press("Control+Enter");
  await finished(page);
  expect(await lines(page, 2)).toEqual(["add a list", "fix the test"]);
  // The text belongs to this pipeline only.
  await back(page).click();
  await item(page, 1).getByRole("button", { name: "Paste its text" }).click();
  await expect(box).toHaveValue("");
  await back(page).click();
  await expect(page.getByRole("status").first()).toBeEmpty(); // nobody is asked to paste anything now
});

test("a file from the script is never replaced by our own sample text", async ({ page }) => {
  await command(page).fill(SCRIPT);
  await item(page, 3).getByRole("button", { name: "Paste its text" }).click();
  await expect(command(page)).toHaveValue("sort names.txt | uniq -d");
  const box = page.getByRole("textbox", { name: "names.txt" });
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("");
  await box.fill("x\ny\nx");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await finished(page);
  expect(await lines(page, 2)).toEqual(["x"]);
});

test("a pipeline that cannot run says why and explains its steps, without any output", async ({ page }) => {
  await command(page).fill(SCRIPT);
  await expect(item(page, 4)).toContainText("seepipe cannot run python3.");
  await expect(item(page, 4).getByRole("button")).toHaveCount(0);
  await item(page, 4).getByText("Read the steps").click();
  await expect(item(page, 4).locator("ol > li")).toHaveText([/^cat results\.json.*Reads results\.json\./, /^python3 report\.py.*Runs the Python program report\.py\.$/, /^head -5.*first 5 lines/]);
  await accessible(page);
});

test("options are explained, and a missing description has a link to add one", async ({ page }) => {
  await command(page).fill("git log --oneline --made-up | frobnicate -x\nls | rev");
  await item(page, 1).getByText("Read the steps").click();
  const steps = item(page, 1).locator("ol > li");
  await expect(steps.nth(0)).toContainText("Lists the commits, newest first.");
  await expect(steps.nth(0)).toContainText("--oneline shows each commit on one line");
  await expect(steps.nth(0)).toContainText("No description yet: --made-up");
  await expect(steps.nth(1)).toContainText("seepipe has no description of this command yet.");
  // The link says nothing about what the person pasted.
  await expect(steps.nth(1).getByRole("link", { name: "Add one" })).toHaveAttribute("href", "https://github.com/IND-Anshuman/seepipe/blob/main/docs/describing-a-command.md");
  await accessible(page);
});

test("a single pipeline that starts with another program can also get its text", async ({ page }) => {
  await command(page).fill("curl -s https://example.com/list | sort | head -2");
  await list(page).getByRole("button", { name: "Paste its text" }).click();
  await page.getByRole("textbox", { name: "Output of curl" }).fill("c\nb\na");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await finished(page);
  expect(await lines(page, 2)).toEqual(["a", "b"]);
  // An ordinary pipeline has no list.
  await command(page).fill("seq 3 | head -2");
  await expect(list(page)).toHaveCount(0);
});

test("a link to one pipeline does not hold the rest of the script", async ({ page }) => {
  await command(page).fill(SCRIPT);
  await expect(page.locator(".share")).toHaveCount(0); // the whole script cannot be shared
  await item(page, 2).getByRole("button").click();
  await finished(page);
  await page.locator("summary", { hasText: "Share" }).click();
  const link = await page.getByRole("textbox", { name: "Link" }).inputValue();
  await page.goto("about:blank");
  await page.goto(link);
  await expect(command(page)).toHaveValue("printf 'b\\na\\nb\\n' | sort | uniq -c");
  await expect(list(page)).toHaveCount(0);
});

test("a script from a link is listed, never run, and stays text", async ({ blank }) => {
  const evil = "<img src=x onerror=document.title=1>";
  const pack = { command: `cd x; echo '${evil}' | cat\npython3 '${evil}' | tac '${evil}'`, texts: {}, skipped: [] };
  await blank.goto(`/#v1.${deflateSync(JSON.stringify(pack)).toString("base64url")}`);
  await expect(blank.getByRole("status").first()).toHaveText("This script came from a link. Choose a pipeline to see its steps.");
  await expect(item(blank, 1)).toContainText(evil);
  await item(blank, 2).getByText("Read the steps").click();
  await expect(blank.locator("img")).toHaveCount(0);
  expect(await blank.title()).toMatch(/^seepipe/);
  await expect(step(blank, 1)).toHaveCount(0);
});

test("a long script leaves room for the list, also on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const long = `git log --format='%h ${"word ".repeat(60)}' | sort | uniq -c`;
  await command(page).fill(`${"echo one more line of a long script\n".repeat(60)}${long}`);
  const box = (await command(page).locator("..").boundingBox())!, code = item(page, 1).locator("pre");
  expect(box.height).toBeLessThan(420);
  // The pipeline itself is never cut off.
  expect(await code.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("a very long script shows its first pipelines, and more on request", async ({ page }) => {
  const paste = (text: string) => command(page).evaluate((e: HTMLTextAreaElement, text) => { e.value = text; e.dispatchEvent(new Event("input", { bubbles: true })); }, text);
  await paste("seq 3 | head -1\n".repeat(500));
  await expect(list(page).getByRole("heading")).toHaveText("500 pipelines in this script");
  await expect(list(page).locator("[data-pipeline]")).toHaveCount(50);
  await list(page).getByRole("button", { name: "Show 50 more" }).click();
  await expect(list(page).locator("[data-pipeline]")).toHaveCount(100);
  await paste("seq 3 | head -1\n".repeat(7000));
  await expect(page.locator("#problem")).toContainText("longer than 100,000 characters");
});
