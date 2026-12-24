import { accessible, command, expect, finished, lines, marked, test } from "./helpers.ts";

test("the examples can be found from the page, read, and opened", async ({ page }) => {
  await page.getByRole("link", { name: "Examples", exact: true }).click();
  await expect(page).toHaveTitle("Shell pipeline examples | seepipe");
  await expect(page.locator(".examples li")).toHaveCount(await page.locator(".examples a").count());
  await accessible(page);
  await page.getByRole("link", { name: "Count errors by type" }).click();
  await expect(page).toHaveTitle("Count errors by type in the shell | seepipe");
  await expect(page).toHaveURL(/\/examples\/count-errors-by-type\/$/);
  await expect(page.locator("meta[name=description]")).toHaveAttribute("content", /^See which error happens most often/);
  await accessible(page);
  const shown = await page.locator(".column").last().locator("li span").allTextContents(), path = await page.locator(".column").first().locator(".marked span").allTextContents();
  expect(path.length).toBeGreaterThan(1);

  // Our own example may run at once. The page then shows the same as the example page did.
  await page.getByRole("link", { name: "Open it in seepipe" }).click();
  await finished(page);
  await expect(command(page)).toHaveValue(/^grep ERROR app\.log/);
  expect(await lines(page, 5)).toEqual(shown);
  await expect(marked(page, 1)).toHaveCount(path.length);
});

test("the chosen theme also counts on the example pages", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  await page.goto("/examples/find-duplicate-lines/");
  expect(await scheme()).toBe("light dark"); // nothing chosen yet, so the device decides
  await page.goto("/");
  await page.getByRole("combobox", { name: "Theme" }).selectOption("dark");
  await expect.poll(scheme).toBe("dark"); // applied and saved in the same moment
  await page.goto("/examples/find-duplicate-lines/");
  expect(await scheme()).toBe("dark");
});

test("a link to any page comes with a title, a text and a picture", async ({ blank }) => {
  for (const [path, title] of [["/", /^seepipe: /], ["/examples/find-duplicate-lines/", /^Find duplicate lines/]] as const) {
    await blank.goto(path);
    const meta = (name: string) => blank.locator(`meta[property="og:${name}"]`).getAttribute("content");
    expect(await meta("title")).toMatch(title);
    expect(await meta("description")).toBe(await blank.locator("meta[name=description]").getAttribute("content"));
    // Other sites need the full address. The file itself is part of this page.
    const picture = (await meta("image"))!, home = "https://ind-anshuman.github.io/seepipe/";
    expect(picture.startsWith(home)).toBe(true);
    const response = await blank.request.get(`/${picture.slice(home.length)}`);
    expect(response.headers()["content-type"]).toBe("image/png");
    const data = await response.body();
    expect([data.readUInt32BE(16) >= 1200, (data.readUInt32BE(16) / data.readUInt32BE(20)).toFixed(1), data.length < 1_000_000]).toEqual([true, "1.9", true]);
  }
});

test("an unknown example shows the first one", async ({ blank }) => {
  await blank.goto("/#example.no-such-example");
  await finished(blank);
  await expect(command(blank)).toHaveValue(/^cat access\.log/);
});

test("an example page can be read without JavaScript, also on a phone and in the dark", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 375, height: 740 }, colorScheme: "dark" }), page = await context.newPage();
  await page.goto("/examples/top-ip-addresses/");
  await expect(page.getByRole("region", { name: "Step 6" })).toContainText("7 203.0.113.7");
  expect((await page.locator("main").boundingBox())!.width).toBeLessThanOrEqual(375);
  await context.close();
});

test("no example page is wider than a phone", async ({ blank }) => {
  await blank.setViewportSize({ width: 375, height: 740 });
  await blank.goto("/examples/");
  const links = await blank.locator(".examples a").evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href));
  for (const link of [blank.url(), ...links]) {
    await blank.goto(link);
    expect(await blank.evaluate(() => document.documentElement.scrollWidth), link).toBeLessThanOrEqual(375);
  }
});
