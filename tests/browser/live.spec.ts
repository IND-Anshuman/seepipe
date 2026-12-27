import { existsSync } from "node:fs";
import type { Page } from "@playwright/test";
import { startAgent, type Agent } from "../live/agent.ts";
import { bash } from "../live/bash.ts";
import { accessible, command, expect, lines, marked, step, test as base } from "./helpers.ts";

const test = base.extend<{ agent: Agent }>({
  agent: async ({ context: _ }, use) => {
    const agent = await startAgent();
    await use(agent);
    agent.close();
  },
});
const list = (page: Page) => page.getByRole("region", { name: "Commands of the agent" });
const shown = (page: Page) => page.getByRole("region", { name: "The command on show" });
const save = async (page: Page) => {
  await page.getByRole("button", { name: "Save the lines…" }).click();
  await page.getByRole("button", { name: "Yes, save the lines" }).click();
  await expect(page.getByText("Saving the lines between the steps.")).toBeVisible();
};

test("commands appear while the agent works, with what each step does", async ({ blank: page, agent }) => {
  await page.goto(agent.address);
  await expect(page.getByText("Waiting for the first one.")).toBeVisible();
  agent.says("a", "git log --oneline | sort | uniq -c");
  await expect(shown(page).getByRole("heading", { name: "Label a" })).toBeVisible({ timeout: 2000 });
  await expect(list(page).getByRole("listitem")).toContainText("Running");
  await expect(shown(page)).toContainText("Merges equal lines that are next to each other, and counts them.");
  agent.gets("a", true);
  await expect(list(page).getByRole("listitem")).toContainText("Ended with an error");
  await accessible(page);
  // The newest one is shown, until the person chooses another one.
  agent.says("b", "ls");
  await expect(shown(page).getByRole("heading", { name: "Label b" })).toBeVisible();
  await list(page).getByRole("button", { name: "Label a" }).click();
  agent.says("c", "pwd");
  await expect(list(page).getByRole("listitem")).toHaveCount(3);
  await expect(shown(page).getByRole("heading", { name: "Label a" })).toBeVisible();
  await page.getByRole("button", { name: "Follow the newest again" }).click();
  await expect(shown(page).getByRole("heading", { name: "Label c" })).toBeVisible();
});

test("saving asks first, and says exactly what it does", async ({ blank: page, agent }) => {
  await page.goto(agent.address);
  await page.getByRole("button", { name: "Save the lines…" }).click();
  await expect(page.getByRole("heading", { name: "Save the lines between the steps?" })).toBeFocused();
  await expect(page.getByText("its permission check does not see it")).toBeVisible();
  await expect(page.getByText("passwords or private data")).toBeVisible();
  await expect(page.locator(".question")).toContainText("settings.local.json");
  await expect(page.locator(".question")).toContainText("CLAUDE_CODE_SHELL_PREFIX");
  await accessible(page);
  await page.getByRole("button", { name: "No", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save the lines…" })).toBeFocused();
  expect(existsSync(agent.settings)).toBe(false);
});

test("the real lines of every step are there without pasting, and a line can be followed", async ({ blank: page, agent }) => {
  test.skip(!bash, "needs the Bash of Git");
  await page.goto(agent.address);
  await save(page);
  expect(await agent.runs("a", "printf 'b\\na\\nb\\n' | sort | uniq -c | sort -rn")).toBe("      2 b\n      1 a\n");
  await expect(step(page, 4)).toContainText("Calculated by seepipe");
  expect(await lines(page, 1)).toEqual(["b", "a", "b"]);
  await expect(step(page, 1)).toContainText("Real lines");
  expect(await lines(page, 4)).toEqual(["      2 b", "      1 a"]);
  await step(page, 4).getByRole("button").first().click();
  await expect(marked(page, 1)).toHaveText(["b", "b"]);
  await accessible(page);
  await page.getByRole("button", { name: "Stop saving" }).click();
  await expect(page.getByText("Only watching.")).toBeVisible();
  expect(existsSync(agent.settings)).toBe(false);
  expect(await lines(page, 1)).toEqual(["b", "a", "b"]); // until seepipe closes
});

test("lines grow while a command runs, and what is not known is not shown", async ({ blank: page, agent }) => {
  test.skip(!bash, "needs the Bash of Git");
  await page.goto(agent.address);
  await save(page);
  const ran = agent.runs("a", "(echo one; sleep 4; echo two) | cat | python3 -c 'import sys; print(len(sys.stdin.read()))'");
  await expect(step(page, 1).getByRole("listitem")).toHaveText(["one"]);
  await expect(step(page, 3)).toContainText("Shown when the command has ended.");
  await ran;
  await expect(step(page, 1).getByRole("listitem")).toHaveText(["one", "two"]);
  await expect(step(page, 3)).toContainText("Its result is in the agent's own output.");
  await expect(step(page, 3).getByRole("listitem")).toHaveCount(0);
});

test("text of a command is never read as HTML", async ({ blank: page, agent }) => {
  test.skip(!bash, "needs the Bash of Git");
  await page.goto(agent.address);
  await save(page);
  await agent.runs("a", "echo '<img src=x onerror=alert(1)>' | cat | cat");
  await expect(step(page, 3)).toContainText("Calculated by seepipe");
  expect(await lines(page, 1)).toEqual(["<img src=x onerror=alert(1)>"]);
  await expect(page.locator("main img")).toHaveCount(0);
});

test("without saved lines, the text can be pasted by hand", async ({ blank: page, agent }) => {
  await page.goto(agent.address);
  agent.says("a", "git log --oneline | wc -l");
  await page.getByRole("button", { name: "Paste its text yourself" }).click();
  await expect(command(page)).toHaveValue("git log --oneline | wc -l");
  await expect(page.locator(".share")).toHaveCount(0); // a link to this computer would help nobody
  await page.getByRole("button", { name: "Paste its text", exact: true }).click();
  await page.locator("textarea[data-name='']").fill("a\nb\nc\n");
  await page.getByRole("button", { name: "Run" }).click();
  await expect(step(page, 1)).toContainText("3");
  await page.getByRole("button", { name: "Back to the live view" }).click();
  await expect(shown(page).getByRole("heading", { name: "Label a" })).toBeVisible();
});

test("when seepipe closes, the page says so", async ({ browser, agent }) => {
  // Not the usual page, because the browser reports the lost connection as an error.
  const page = await browser.newPage();
  await page.goto(agent.address);
  await expect(page.getByText("Waiting for the first one.")).toBeVisible();
  agent.close();
  await expect(page.getByRole("alert")).toHaveText("seepipe was closed. Start it again to go on.");
  await page.close();
});

test("an address without the right secret shows nothing", async ({ browser, agent }) => {
  const page = await browser.newPage();
  agent.says("a", "echo private | cat");
  await page.goto(agent.address.split("#")[0] + "#wrong");
  await expect(page.getByRole("alert")).toHaveText("This address is from an earlier start. Open the one that seepipe shows now.");
  await expect(page.getByText("private")).toHaveCount(0);
  await page.close();
});
