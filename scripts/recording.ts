// Records docs/seepipe.gif and docs/seepipe.mp4, and takes public/preview.png, from the built page. Needs ffmpeg: npm run build && npm run recording
// Every frame is a picture taken after one small step, so the result is the same on a fast and a slow computer.
import { chromium, type Locator } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { preview } from "vite";

const FPS = 20, SIZE = { width: 1380, height: 860 }; // wide enough for six columns
const PIPELINE = "cat access.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -5";
const server = await preview({ preview: { port: 4175 } }), browser = await chromium.launch();
const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1.5, colorScheme: "light" });
const folder = mkdtempSync(join(tmpdir(), "seepipe-")), done = () => page.waitForFunction(() => /^Finished/.test(document.querySelector("[role=status]")!.textContent!));
let frames = 0, x = 700, y = 420, last: Buffer;

await page.goto(server.resolvedUrls!.local[0]!);
await done();
const box = page.getByLabel("Pipeline"), run = page.getByRole("button", { name: "Run" });
await box.fill("cat access.log");
await run.click();
await done();
await page.getByRole("region", { name: "Step 2" }).waitFor({ state: "detached" });
await page.evaluate(() => {
  (document.activeElement as HTMLElement).blur();
  const pointer = document.createElement("div");
  pointer.id = "pointer";
  pointer.innerHTML = '<svg width="26" height="32" viewBox="0 0 13 16"><path d="M1 1v12l3-3 2 5 2-1-2-5h4z" fill="#000" stroke="#fff"/></svg>';
  Object.assign(pointer.style, { position: "fixed", left: "0", top: "0", zIndex: "9", pointerEvents: "none" });
  document.body.append(pointer);
});

const save = (picture: Buffer) => writeFileSync(join(folder, `${String(frames++).padStart(4, "0")}.png`), (last = picture));
async function picture() {
  await page.evaluate(([x, y]) => { document.getElementById("pointer")!.style.transform = `translate(${x}px, ${y}px)`; }, [x, y] as const);
  save(await page.screenshot());
}
async function hold(seconds: number) {
  await picture();
  for (let i = 1; i < seconds * FPS; i++) save(last);
}
async function moveTo(target: Locator, seconds: number, dx = 0.5) {
  const to = (await target.boundingBox())!, from = [x, y] as const, steps = Math.round(seconds * FPS);
  const end = [to.x + to.width * dx, to.y + to.height / 2] as const;
  for (let i = 1; i <= steps; i++) {
    const part = (1 - Math.cos((Math.PI * i) / steps)) / 2; // starts and stops gently
    x = from[0] + (end[0] - from[0]) * part;
    y = from[1] + (end[1] - from[1]) * part;
    await page.mouse.move(x, y);
    await picture();
  }
}
const click = () => page.mouse.click(x, y);
const line = (step: number, text: string) => page.getByRole("region", { name: `Step ${step}` }).locator("button[data-line]", { hasText: text }).first();

await hold(0.8);
await moveTo(box, 0.7, 0.3);
await click();
await box.selectText();
await hold(0.4);
await box.fill(PIPELINE);
await hold(1.3);
await moveTo(run, 0.7);
await click();
await done();
await page.getByRole("region", { name: "Step 6" }).waitFor();
await hold(1.6);
await moveTo(line(6, "203.0.113.7"), 0.9, 0.6);
await click();
// The shape that other sites use for previews.
await page.screenshot({ path: fileURLToPath(new URL("../public/preview.png", import.meta.url)), clip: { x: 0, y: 0, width: SIZE.width, height: Math.round(SIZE.width / 1.905) } });
await hold(3.6);
await moveTo(line(1, "198.51.100.23"), 1.2, 0.1); // the line is wider than its column
await click();
await hold(3.6);

await browser.close();
await server.close();
const input = ["-loglevel", "error", "-y", "-framerate", String(FPS), "-i", join(folder, "%04d.png")], out = (name: string) => fileURLToPath(new URL(`../docs/${name}`, import.meta.url));
execFileSync("ffmpeg", [...input, "-vf", "format=yuv420p", "-c:v", "libx264", "-crf", "18", "-movflags", "+faststart", out("seepipe.mp4")]);
execFileSync("ffmpeg", [...input, "-vf", `scale=${SIZE.width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, out("seepipe.gif")]);
rmSync(folder, { recursive: true });
console.log(`${(frames / FPS).toFixed(1)} seconds`);
process.exit(); // Vite keeps a watcher open
