import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, resolve } from "node:path";
import { loadPsh } from "../../engine/psh/psh.mjs";
import { cleanUp, hasSessions, Live } from "./server.ts";

const HELP = `seepipe: see what every step of your AI agent's shell commands does

  npx seepipe [folder]          follow Claude Code in this folder, or in another one
  npx seepipe [folder] --off    remove the setting that saves the lines, if seepipe stopped suddenly

  --no-open    do not open the browser
  --version    show the version
  --help       show this help

seepipe only listens on this computer and sends nothing to the internet.`;

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".wasm": "application/wasm", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8" };

// This file is built into the package, next to the wrapper and the page. See scripts/package.ts
const here = import.meta.dirname;

async function main() {
  const words = process.argv.slice(2), options = words.filter((w) => w.startsWith("-")), folders = words.filter((w) => !w.startsWith("-"));
  const wrong = options.find((o) => !["--off", "--no-open", "--version", "-v", "--help", "-h"].includes(o));
  if (wrong || folders.length > 1) return fail(`${wrong ? `seepipe does not know ${wrong}.` : "Name one folder."}\n\n${HELP}`);
  if (options.includes("--help") || options.includes("-h")) return console.log(HELP);
  if (options.includes("--version") || options.includes("-v")) return console.log(JSON.parse(readFileSync(join(here, "..", "package.json"), "utf8")).version);

  const project = resolve(folders[0] ?? "."), home = homedir(), environment = process.env;
  if (!existsSync(project) || !statSync(project).isDirectory()) return fail(`There is no folder ${project}`);
  const cleaned = await cleanUp({ home, project, environment });
  if (options.includes("--off")) return cleaned === "busy" ? fail("seepipe is still running and saving. Press Ctrl+C in its window. It cleans up by itself.") : console.log("Nothing is saved any more, and the saved lines are gone.");

  const files = join(here, "page"), page = new Map(readdirSync(files, { recursive: true, encoding: "utf8" }).filter((f) => TYPES[extname(f)]).map((f) => [`/${f.replaceAll("\\", "/")}`, { type: TYPES[extname(f)]!, body: readFileSync(join(files, f)) }]));
  // The server reads commands with the same shell as the page.
  const [, shell] = [...page].find(([path]) => path.endsWith(".wasm"))!, parser = await loadPsh(await WebAssembly.compile(shell.body));
  const live = new Live({ home, project, environment, parser, page, wrapper: readFileSync(join(here, "wrapper.sh"), "utf8") }), address = await live.start();
  console.log(`Following Claude Code in ${project}\n${hasSessions({ home, project, environment }) ? "" : "There is no session in this folder yet. Start Claude Code here, and its commands appear.\n"}\n  ${address}\n\nThe address holds a secret, so do not share it. Press Ctrl+C to stop.`);
  if (!options.includes("--no-open")) openBrowser(address);

  let stopping = false;
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"] as const)
    process.on(signal, () => {
      if (stopping) process.exit(1); // pressed twice: the next start cleans up
      stopping = true;
      console.log("\nStopping. If lines were saved, this takes 5 seconds.");
      void live.stop().then(() => process.exit());
    });
}

function openBrowser(address: string) {
  const [program, ...words] = process.platform === "win32" ? ["rundll32", "url.dll,FileProtocolHandler", address] : [process.platform === "darwin" ? "open" : "xdg-open", address];
  // Without a browser, as on a server, the address is still on the screen.
  spawn(program!, words as string[], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

function fail(message: string) {
  console.error(message);
  process.exitCode = 1;
}

await main();
