import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

// Runs on its own, after the other tests, because they would make it slower. See test:browser in package.json.

test("the page is under 150 KB and the engine under 2 MB, compressed", async ({ page }) => {
  const files = new Set<string>();
  page.on("request", (r) => files.add(new URL(r.url()).pathname));
  await page.goto("/");
  await expect(page.getByRole("status").first()).toHaveText(/^Finished in/);
  let engine = 0, rest = 0;
  for (const path of files) {
    const data = readFileSync(`dist${path === "/" ? "/index.html" : path}`), size = path.endsWith(".woff2") ? data.length : gzipSync(data).length;
    if (path.endsWith(".wasm")) engine += size;
    else rest += size;
  }
  console.log(`page ${(rest / 1000).toFixed(0)} KB, engine ${(engine / 1000).toFixed(0)} KB, ${files.size} files`);
  expect(engine).toBeGreaterThan(1_000_000); // it was really counted
  expect(engine).toBeLessThan(2_000_000);
  expect(rest).toBeLessThan(150_000);
});

test("six steps on 1,000 lines take less than a second, with links", async ({ page }) => {
  await page.goto("/");
  const status = page.getByRole("status").first();
  await expect(status).toHaveText(/^Finished in/);
  await page.getByText("Open to use your own").click();
  const log = Array.from({ length: 1000 }, (_, i) => `10.0.${i % 7}.${(i * 37) % 50} - - [22/Dec/2026:10:00:00 +0000] "GET /page/${i} HTTP/1.1" 200 ${i}`).join("\n");
  await page.getByLabel("access.log").fill(log);
  const times: number[] = [];
  for (let i = 0; i < 5; i++)
    times.push(await page.evaluate(async () => {
      const status = document.querySelector("[role=status]")!, started = performance.now();
      document.querySelector<HTMLButtonElement>(".command button")!.click();
      const wait = async (done: () => boolean) => { while (!done()) await new Promise(requestAnimationFrame); };
      await wait(() => status.textContent === "Running…");
      await wait(() => status.textContent!.startsWith("Finished"));
      return performance.now() - started;
    }));
  await expect(page.getByRole("region", { name: "Step 1" })).toContainText("1,000 lines");
  await expect(page.getByRole("region", { name: "Step 2" })).toContainText("1,000 changed"); // the links are there
  times.sort((a, b) => a - b);
  console.log(`six steps on 1,000 lines, with links: ${times.map((t) => t.toFixed(0)).join(", ")} ms; without links: ${await status.textContent()}`);
  expect(times[2]).toBeLessThan(1000); // the middle one, so that one slow moment does not decide
});
