// Records docs/seepipe.gif and docs/seepipe.mp4 from the finished package, and takes public/preview.png from the website.
// Needs ffmpeg and Bash: npm run build && npm run package && npm run recording
// The agent is pretended, but seepipe, the command and its lines are real. Every frame is a picture taken after one small step,
// so the result is the same on a fast and a slow computer.
import { chromium, type Locator } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { preview } from "vite";
import { startAgent } from "../tests/live/agent.ts";

const FPS = 20, SIZE = { width: 1380, height: 860 };
const browser = await chromium.launch(), folder = mkdtempSync(join(tmpdir(), "seepipe-"));

// The preview that other sites show.
const server = await preview({ preview: { port: 4175 } }), site = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1.5, colorScheme: "light" });
await site.goto(server.resolvedUrls!.local[0]!);
await site.waitForFunction(() => /^Finished/.test(document.querySelector("[role=status]")!.textContent!));
await site.waitForTimeout(300);
await site.screenshot({ path: fileURLToPath(new URL("../public/preview.png", import.meta.url)), clip: { x: 0, y: 0, width: SIZE.width, height: Math.round(SIZE.width / 1.905) } });
await site.close();
await server.close();

const LOG = ["cart.ts(8,14): error TS2339", "app.ts(12,5): error TS2322", "menu.ts(16,7): error TS7006", "cart.ts(19,3): error TS2322", "note: 6 files checked", "user.ts(22,18): error TS2339", "cart.ts(27,21): error TS2322", "app.ts(31,9): error TS7006", "user.ts(40,3): error TS2322", "menu.ts(4,10): error TS2305"];
const COMMAND = "grep 'error TS' build.log | sed 's/.*error //' | sort | uniq -c | sort -rn | head -3";
const agent = await startAgent();
writeFileSync(join(agent.project, "build.log"), LOG.join("\n") + "\n");
const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1.5, colorScheme: "light" });
let frames = 0, x = 900, y = 560, last: Buffer;
await page.goto(agent.address);
await page.getByRole("button", { name: "Save the lines…" }).click();
await page.getByRole("button", { name: "Yes, save the lines" }).click();
await page.getByText("Saving the lines between the steps.").waitFor();
await agent.runs("1", "ls", "List the files");
await agent.runs("2", "wc -l < build.log", "Count the lines of the build log");
await agent.runs("3", "head -c 300 build.log", "Look at the build log");
await page.getByRole("heading", { name: "Look at the build log" }).waitFor();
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

await hold(1.4);
agent.says("4", COMMAND, "Find the most common type errors");
await page.getByRole("heading", { name: "Find the most common type errors" }).waitFor();
await hold(1.6);
await agent.starts("4", COMMAND);
await page.getByText("Calculated by seepipe").waitFor();
await page.waitForTimeout(500);
await hold(3);
await moveTo(line(6, "TS2322"), 1, 0.4);
await click();
await hold(3.8);
await moveTo(line(1, "cart.ts(8,14)"), 1.2, 0.3);
await click();
await hold(3.4);

await browser.close();
agent.close();
const input = ["-loglevel", "error", "-y", "-framerate", String(FPS), "-i", join(folder, "%04d.png")], out = (name: string) => fileURLToPath(new URL(`../docs/${name}`, import.meta.url));
execFileSync("ffmpeg", [...input, "-vf", "format=yuv420p", "-c:v", "libx264", "-crf", "18", "-movflags", "+faststart", out("seepipe.mp4")]);
execFileSync("ffmpeg", [...input, "-vf", `scale=${SIZE.width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, out("seepipe.gif")]);
rmSync(folder, { recursive: true });
console.log(`${(frames / FPS).toFixed(1)} seconds`);
process.exit(); // Vite keeps a watcher open
