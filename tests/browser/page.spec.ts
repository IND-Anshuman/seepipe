import type { Locator } from "@playwright/test";
import { accessible, command, expect, finished, lines, marked, run, step, test } from "./helpers.ts";

test("starts with an example, and follows its first result back to the log", async ({ page }) => {
  expect((await lines(page, 6))[0]).toMatch(/^ +7 203\.0\.113\.7$/);
  await expect(marked(page, 1)).toHaveCount(7);
  await expect(page.locator(".ribbons path").first()).toBeAttached();
  await expect(page.locator(".followed")).toContainText("7 203.0.113.7");
});

test("the result fits in its column on a laptop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const list = page.locator("ol[data-column='5']");
  expect(await list.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
});

test("each of the first four test pipelines runs with sample text and a sentence per step", async ({ page }) => {
  const last: Record<string, RegExp> = {
    "cat access.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -5": /7 203\.0\.113\.7/,
    "grep -i error app.log | sed 's/^\\[[^]]*\\] //' | sort | uniq -c | sort -rn": /3 ERROR database timeout/,
    "awk -F, '$3 > 100 {print $1}' orders.csv | sort -u | wc -l": /^4$/,
    "tr -cs 'A-Za-z' '\\n' < book.txt | tr 'A-Z' 'a-z' | sort | uniq -c | sort -rn | head": /6 (the|was|of|it)/,
  };
  for (const [pipeline, result] of Object.entries(last)) {
    await run(page, pipeline);
    const steps = page.getByRole("region", { name: /^Step \d$/ });
    expect((await lines(page, await steps.count()))[0]).toMatch(result);
    await expect(page.getByText("no description")).toHaveCount(0);
    await expect(page.locator(".columns").getByText("? Not tested")).toHaveCount(0);
    await expect(page.locator(".error")).toHaveCount(0);
  }
});

test("clicking a line follows it both ways, and Escape stops", async ({ page }) => {
  await run(page, "grep -i error app.log | sed 's/^\\[[^]]*\\] //' | sort | uniq -c");
  await step(page, 2).getByRole("button", { name: /disk full/ }).first().click();
  await expect(marked(page, 1)).toHaveCount(1);
  await expect(marked(page, 3)).toHaveCount(1);
  await expect(marked(page, 4)).toHaveText(/2 ERROR disk full/);
  await page.keyboard.press("Escape");
  await expect(page.locator("button[aria-pressed=true]")).toHaveCount(0);
});

test("everything works with the keyboard alone", async ({ page }) => {
  await command(page).focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("sort names.txt | uniq -c");
  await page.keyboard.press("ControlOrMeta+Enter");
  await finished(page);
  // Tab reaches each control once, and each list once, however many lines it has.
  const stops: string[] = [];
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    const name = await page.evaluate(() => { const e = document.activeElement!; return e.matches("[data-line]") ? `list ${e.closest("ol")!.dataset.column}` : e.getAttribute("aria-label") ?? e.id ?? ""; });
    if (stops.push(name) && name === "list 2") break;
  }
  expect(stops.filter((s) => /list|Skip|wanted/.test(s))).toEqual(["wanted", "list 0", "Skip step 1", "list 1", "Skip step 2", "list 2"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(marked(page, 2)).toHaveText(/2 Ben Okafor/);
  await expect(marked(page, 1)).toHaveCount(2);
  await page.keyboard.press("ArrowLeft"); // goes to the followed line, not to the same height
  await expect(page.locator(":focus")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter"); // Skip step 1
  await expect(page.getByText("Skipped.")).toBeVisible();
});

test("the other controls can be reached with Tab and used with the keyboard", async ({ page }) => {
  /** Presses Tab until the control has the focus, as a person without a mouse would. */
  const tabTo = async (control: Locator) => {
    for (let i = 0; i < 60; i++) {
      if (await control.evaluate((e) => e === document.activeElement)) return;
      await page.keyboard.press("Tab");
    }
    throw new Error(`Tab never reaches ${control}`);
  };
  await run(page, "sort names.txt | cut -d' ' -f1");
  await command(page).focus();
  await tabTo(page.locator("summary", { hasText: "Open to use your own" }));
  await page.keyboard.press("Enter");
  await tabTo(page.getByRole("textbox", { name: "names.txt" }));
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Zoe Last");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect.poll(() => lines(page, 2)).toEqual(["Zoe"]);

  await tabTo(page.getByLabel("Where did it go?"));
  await page.keyboard.type("Last");
  await expect(page.getByText("It disappears in step 2, cut.")).toBeVisible();

  await tabTo(page.locator("summary", { hasText: "What the signs mean" }));
  await page.keyboard.press("Enter");
  await expect(page.locator("details[open]", { hasText: "What the signs mean" })).toBeVisible();

  await command(page).focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("seq 300 | cat");
  await tabTo(page.getByRole("button", { name: "Run" }));
  await page.keyboard.press("Enter");
  await tabTo(step(page, 1).getByRole("button", { name: /^Show 100 more/ }));
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await lines(page, 1)).length).toBe(300);

  await command(page).focus();
  await tabTo(step(page, 1).locator("[data-line='0']"));
  await page.keyboard.press("Enter");
  await expect(marked(page, 2)).toHaveText("1");
  await command(page).focus();
  await tabTo(page.getByRole("button", { name: "Stop following" }));
  await page.keyboard.press("Enter");
  await expect(page.locator("button[aria-pressed=true]")).toHaveCount(0);

  const theme = page.getByRole("combobox");
  await command(page).focus();
  await page.keyboard.press("Shift+Tab"); // it is above the command box
  await expect(theme).toBeFocused();
  const before = await theme.inputValue();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter"); // some browsers open a list first
  await expect(theme).not.toHaveValue(before);
});

test("says where some text disappears", async ({ page }) => {
  const search = page.getByLabel("Where did it go?");
  await search.fill("22/Dec");
  await expect(page.getByText("It disappears in step 2, cut.")).toBeVisible();
  await search.fill("192.0.2.101");
  await expect(page.getByText("It disappears in step 6, head.")).toBeVisible();
  await search.fill("no such text");
  await expect(page.getByText("It is not in any step.")).toBeVisible();
});

test("a step can be skipped and put back", async ({ page }) => {
  await page.getByRole("button", { name: "Skip step 3" }).click();
  await expect(page.getByText("Skipped. The lines pass by unchanged.")).toBeVisible();
  await finished(page);
  expect((await lines(page, 4)).length).toBeGreaterThan(7); // uniq needs sorted lines
  await page.getByRole("button", { name: "Put back step 3" }).click();
  await finished(page);
  expect(await lines(page, 4)).toHaveLength(7);
});

test("skipping a step keeps the keyboard focus and does not blank the page", async ({ page }) => {
  // Counts how often the columns are missing, even for one moment.
  await page.evaluate(() => {
    const w = window as unknown as { blanks: number };
    w.blanks = 0;
    new MutationObserver(() => { if (!document.querySelector("[data-line]")) w.blanks++; }).observe(document.querySelector("main")!, { childList: true, subtree: true });
  });
  await page.getByRole("button", { name: "Skip step 3" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Put back step 3" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Skip step 3" })).toBeFocused();
  await finished(page);
  expect(await page.evaluate(() => (window as unknown as { blanks: number }).blanks)).toBe(0);
});

test("the focus also waits for a step that comes after a slow one", async ({ page }) => {
  await run(page, "awk 'BEGIN { while (1) n++ }' < names.txt | cat");
  await page.getByRole("button", { name: "Skip step 2" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Put back step 2" })).toBeFocused();
  await finished(page);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Skip step 2" })).toBeFocused({ timeout: 10_000 });
});

test("explains options that the sentence leaves out", async ({ page }) => {
  await run(page, "grep -nE '1|2' access.log | sort -t: -k1,1n");
  await expect(step(page, 1)).toContainText("-n shows line numbers");
  await expect(step(page, 2).locator(".options")).toHaveText(["-t splits each line at this character"]); // the sentence covers -k
  await accessible(page);
});

test("points at the part that cannot be shown", async ({ page }) => {
  await command(page).fill("sort '🙂.txt' | uniq > out.txt");
  await expect(page.locator(".copy mark")).toHaveText("> out.txt");
  await expect(page.locator("#problem")).toContainText("cannot send output to a file");
  await expect(page.getByRole("button", { name: "Run" })).toBeDisabled();
  await accessible(page);
});

test("asks for text when it has none", async ({ page }) => {
  await command(page).fill("sort my-list.txt | uniq");
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByText("Paste some text for my-list.txt.")).toBeVisible();
  await expect(page.getByLabel("my-list.txt")).toBeFocused();
  await page.keyboard.type("b\na\nb"); // no line break at the end
  await expect(page.getByLabel("my-list.txt")).toBeVisible(); // the box stays open while typing
  await expect(page.getByLabel("my-list.txt")).toHaveValue("b\na\nb");
  await page.getByRole("button", { name: "Run" }).click();
  await finished(page);
  expect(await lines(page, 2)).toEqual(["a", "b"]);
});

test("output that looks like HTML stays text", async ({ page }) => {
  await run(page, "echo '<script>document.title=1</script><img src=x onerror=document.title=2>' | cat");
  expect(await lines(page, 2)).toEqual(["<script>document.title=1</script><img src=x onerror=document.title=2>"]);
  await expect(page).toHaveTitle(/^seepipe/);
  await expect(page.locator(".columns img, .columns script")).toHaveCount(0);
});

test("an endless step does not freeze the page", async ({ page }) => {
  await command(page).fill("yes | awk '{ while (1) n++ }' | wc -l");
  await page.getByRole("button", { name: "Run" }).click();
  // Measures the longest time in which the page could not react.
  const freeze = await page.evaluate(async () => {
    let last = performance.now(), longest = 0;
    for (const end = last + 3000; last < end; ) {
      await new Promise((r) => setTimeout(r, 10));
      longest = Math.max(longest, performance.now() - last);
      last = performance.now();
    }
    return longest;
  });
  expect(freeze).toBeLessThan(1000);
  await finished(page);
  await expect(step(page, 1)).toContainText("Stopped after 1 MB");
  await expect(step(page, 2)).toContainText("Stopped after 3 seconds");
  await run(page, "yes | head -3");
  await expect(step(page, 1)).toContainText("This step never stops by itself. In a real shell, the next step stops it.");
  expect(await lines(page, 2)).toEqual(["y", "y", "y"]);
});

test("a slow connection or computer does not make a step look empty", async ({ blank }) => {
  // Longer than a step may take. The shell starts in a separate file, which arrives late here.
  await blank.route("**/worker-browser*.js", async (route) => { await new Promise((r) => setTimeout(r, 4000)); await route.continue(); });
  await blank.goto("/");
  await finished(blank);
  expect(await lines(blank, 1)).toHaveLength(21);
  expect((await lines(blank, 6))[0]).toMatch(/7 203\.0\.113\.7$/);
});

test("shows an error on the step that caused it, and what the later steps did", async ({ page }) => {
  await run(page, "sort names.txt | grep '[' | wc -l");
  await expect(step(page, 2).locator(".error")).toHaveText(/^Error: grep:/);
  expect(await lines(page, 3)).toEqual(["0"]);
  await run(page, "sort names.txt | tac | wc -l");
  await expect(step(page, 2)).toContainText("seepipe does not have tac");
  await expect(step(page, 3)).toContainText("Not run");
});

test("shows 200 lines, and more on request", async ({ page }) => {
  await run(page, "seq 1000 | cat");
  expect(await lines(page, 1)).toHaveLength(200);
  await step(page, 1).getByRole("button", { name: "Show 200 more of 1,000 lines" }).click();
  expect(await lines(page, 1)).toHaveLength(400);
  // Following a line opens the other lists far enough to show it.
  await step(page, 1).locator("[data-line='350']").click();
  await expect(marked(page, 2)).toHaveText("351");
  await expect(marked(page, 2)).toBeInViewport();
});

for (const colorScheme of ["light", "dark"] as const)
  test(`has no accessibility errors in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.getByLabel("Where did it go?").fill("203");
    await page.getByText("What the signs mean").click();
    await accessible(page);
  });

test("fits on a phone, with the followed line always in sight", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await step(page, 6).scrollIntoViewIfNeeded();
  await expect(page.locator(".followed")).toBeInViewport();
  // It may not cover the lines that the person is reading.
  expect((await page.locator(".followed").boundingBox())!.height).toBeLessThan(740 / 6);
  await accessible(page);
});
