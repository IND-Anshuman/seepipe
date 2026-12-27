import { AxeBuilder } from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

export { expect };

/** Playwright's own code in Firefox (chrome://juggler) reports requests that end because a test leaves the page. */
const notOurs = (message: string) => message.includes("NS_BINDING_ABORTED") && message.includes("chrome://juggler/");

/** Every test also fails if the page logs an error, such as a blocked script. */
export const test = base.extend<{ blank: Page; page: Page }>({
  /** A tab that has not opened seepipe yet. */
  blank: async ({ context }, use) => {
    const page = await context.newPage(), errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(String(e)));
    await use(page);
    expect(errors.filter((e) => !notOurs(e))).toEqual([]);
  },
  page: async ({ blank }, use) => {
    await blank.goto("/");
    await finished(blank);
    await use(blank);
  },
});

export const command = (page: Page) => page.getByLabel("Pipeline", { exact: true });
export async function run(page: Page, pipeline: string) {
  await command(page).fill(pipeline);
  await page.getByRole("button", { name: "Run" }).click();
  await finished(page);
}
export const finished = (page: Page) => expect(page.getByRole("status").first()).toHaveText(/^Finished in/);
export const step = (page: Page, n: number) => page.getByRole("region", { name: `Step ${n}`, exact: true });
/** The lines of a step, without the signs in front of them. */
export const lines = (page: Page, n: number) => step(page, n).locator("button[data-line] > span:not(.hidden)").allTextContents();
export const marked = (page: Page, n: number) => step(page, n).locator("button[aria-pressed=true] > span:not(.hidden)");
export const accessible = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html.slice(0, 200))])).toEqual([]);
