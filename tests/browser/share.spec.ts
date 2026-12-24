import { deflateSync } from "node:zlib";
import { readLink } from "../../src/share/link.ts";
import { accessible, command, expect, finished, lines, run, test } from "./helpers.ts";

const status = "[role=status]";
/** Packs anything the way a link is packed, to make links that seepipe itself would never write. */
const pack = (content: unknown) => "/#v1." + deflateSync(JSON.stringify(content)).toString("base64url");

test("a link gives the same result in a fresh browser, after pressing Run", async ({ page, browser }) => {
  await page.locator("summary", { hasText: "access.log" }).click();
  await page.getByLabel("access.log").fill("b é\na 😀\nb é\nc\n");
  await run(page, "sort access.log | grep -v c | tr a-z A-Z | uniq -c");
  await page.getByRole("button", { name: "Skip step 3" }).click();
  await expect(page.getByRole("button", { name: "Put back step 3" })).toBeVisible();
  await finished(page);
  const here = [await lines(page, 1), await lines(page, 2), await lines(page, 4)];
  expect(here[2]).toEqual(["      1 a 😀", "      2 b é"]);

  await page.locator("summary", { hasText: "Share" }).click();
  await expect(page.getByText("Anyone with this link can read your sample data.")).toBeVisible();
  const box = page.getByRole("textbox", { name: "Link" });
  await expect(box).toHaveValue(/#v1\./);
  const link = await box.inputValue();
  // Node can read it too, so all the browsers write the same format.
  expect(await readLink(new URL(link).hash)).toEqual({ ok: true, shared: { command: "sort access.log | grep -v c | tr a-z A-Z | uniq -c", texts: { "access.log": "b é\na 😀\nb é\nc\n" }, skipped: [2] } });

  const context = await browser.newContext(), fresh = await context.newPage(), sent: string[] = [];
  fresh.on("request", (r) => sent.push(r.url() + (r.postData() ?? "") + JSON.stringify(r.headers())));
  await fresh.goto(link);
  await expect(fresh.locator(status).first()).toHaveText("This pipeline came from a link. Read it, then press Run. Step 3 is left out.");
  await expect(command(fresh)).toHaveValue("sort access.log | grep -v c | tr a-z A-Z | uniq -c");
  await fresh.waitForTimeout(500);
  await expect(fresh.locator("[data-line]")).toHaveCount(0); // nothing ran
  await fresh.getByRole("button", { name: "Run" }).click();
  await finished(fresh);
  expect([await lines(fresh, 1), await lines(fresh, 2), await lines(fresh, 4)]).toEqual(here);
  expect(sent.filter((s) => s.includes(link.slice(-20)))).toEqual([]); // the data never leaves the browser
  await context.close();
});

test("a link that was made earlier gives the known result", async ({ blank }) => {
  // Made once and never changed, so this is the same link in every browser.
  await blank.goto("/#v1.eJwdyU0KgCAQBtCrDN_aOsBcJVv4t5BwtJwgMO8e9LZvINRSnEQwer2U3KqP0ku35JOWAANNj3bwwF9geCvOireCadCP3FqK4G2fH_QTGfo");
  await expect(blank.locator(status).first()).toHaveText(/^This pipeline came from a link/);
  await blank.getByRole("button", { name: "Run" }).click();
  await finished(blank);
  expect(await lines(blank, 1)).toEqual(["a", "b", "b"]);
  expect(await lines(blank, 2)).toEqual(["      1 a", "      2 b"]);
});

test("a link shows its pipeline and text before the shell has loaded", async ({ blank }) => {
  let arrive = () => {};
  const shell = new Promise<void>((r) => (arrive = r));
  await blank.route("**/*.wasm", async (route) => { await shell; await route.continue(); });
  await blank.goto(pack({ command: "sort list.txt", texts: { "list.txt": "b\na\n" }, skipped: [] }));
  await expect(command(blank)).toHaveValue("sort list.txt");
  await blank.locator("summary", { hasText: "list.txt" }).click();
  await expect(blank.getByRole("textbox", { name: "list.txt" })).toHaveValue("b\na\n");
  await expect(blank.getByRole("button", { name: "Run" })).toBeDisabled();
  await command(blank).fill("sort -r list.txt"); // what somebody types while waiting must stay
  arrive();
  await expect(blank.locator(status).first()).toHaveText(/^This pipeline came from a link/);
  await expect(command(blank)).toHaveValue("sort -r list.txt");
  await blank.getByRole("button", { name: "Run" }).click();
  await finished(blank);
  expect(await lines(blank, 1)).toEqual(["b", "a"]);
});

test("damaged and oversized links give a message, and the page still works", async ({ blank }) => {
  for (const [link, message] of [
    ["/#v1.eJwdyU0KgCAQBtCrDN", "This link is damaged."],
    ["/#v1.%3Cscript%3E", "This link is damaged."],
    ["/#v9.abc", "This link was made with a newer version of seepipe."],
    [pack({ command: "cat a", texts: { a: "0".repeat(50_000_000) }, skipped: [] }), "This link is too large to open."],
  ] as const) {
    await blank.goto("about:blank");
    await blank.goto(link);
    await expect(blank.locator(status).first(), message).toContainText(message);
    await expect(blank.locator("[data-line]")).toHaveCount(0);
  }
  await run(blank, "seq 3");
  expect(await lines(blank, 1)).toEqual(["1", "2", "3"]);
});

test("scripts in a link stay text", async ({ blank }) => {
  const evil = "<img src=x onerror=document.title=1><script>document.title=2</script>";
  await blank.goto(pack({ command: `cat '${evil}' | sort`, texts: { [evil]: evil + "\n" }, skipped: [] }));
  await expect(blank.locator(status).first()).toHaveText(/^This pipeline came from a link/);
  await expect(command(blank)).toHaveValue(`cat '${evil}' | sort`);
  await blank.getByRole("button", { name: "Run" }).click();
  await finished(blank);
  expect(await lines(blank, 2)).toEqual([evil]);
  await expect(blank).toHaveTitle(/^seepipe/);
  await expect(blank.locator("#app img, #app script")).toHaveCount(0);
});

test("opening a second link in the same tab shows the second one", async ({ blank }) => {
  await blank.goto(pack({ command: "seq 1", texts: {}, skipped: [] }));
  await expect(command(blank)).toHaveValue("seq 1");
  await blank.goto(pack({ command: "seq 2", texts: {}, skipped: [] }));
  await expect(command(blank)).toHaveValue("seq 2");
});

test("the link follows what you type, says when it is long, and can be copied", async ({ page, browserName, context }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const box = page.getByRole("textbox", { name: "Link" }), command = page.getByLabel("Pipeline");
  await page.locator("summary", { hasText: "Share" }).focus();
  await page.keyboard.press("Enter");
  await expect(box).toHaveValue(/#v1\./);
  const first = await box.inputValue();
  // An unfinished command has no link, but the section stays open.
  await command.fill("sort names.txt |");
  await expect(box).toHaveCount(0);
  await expect(page.locator(".share")).toContainText("The link appears here when the pipeline is complete.");
  await command.fill("sort names.txt");
  await expect(box).not.toHaveValue(first);
  // Only the text that this pipeline reads goes into the link.
  await expect.poll(async () => { const read = await readLink(new URL(await box.inputValue()).hash); return read?.ok && Object.keys(read.shared.texts); }).toEqual(["names.txt"]);
  await accessible(page);

  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.locator(".share [aria-live]")).toHaveText(/^(Copied\.|Press Ctrl\+C or ⌘C to copy the link\.)$/);
  if (browserName === "chromium") expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await box.inputValue());

  await expect(page.getByText("Some programs cut long links")).toHaveCount(0);
  await page.locator("summary", { hasText: "names.txt" }).click();
  const names = page.getByRole("textbox", { name: "names.txt" });
  // fill() needs over 10 seconds for this many lines, even in an empty page. A real paste takes 0.1 seconds.
  const paste = (text: string) => names.evaluate((e: HTMLTextAreaElement, text) => {
    e.value = text;
    e.dispatchEvent(new Event("input", { bubbles: true }));
  }, text);
  await paste(Array.from({ length: 4000 }, (_, i) => (i * 7919) % 99991).join("\n"));
  await expect(page.getByText("Some programs cut long links")).toBeVisible();
  await paste(`${"x".repeat(99)}\n`.repeat(10_001));
  await expect(page.locator(".share")).toContainText("This text is too large for a link.");
  await expect(box).toHaveCount(0);
});
