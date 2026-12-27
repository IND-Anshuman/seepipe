import { execFile } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { createServer as createHttp, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as createNet, type AddressInfo, type Server } from "node:net";
import { join } from "node:path";
import type { Psh } from "../../engine/psh/psh.mjs";
import type { Happening } from "../sessions/claude-code.ts";
import { Follower, folderFor, sizeOf } from "./follow.ts";
import { MAX_SAVED, type LiveCommand, type Message, type Saving } from "./messages.ts";
import { positionsIn } from "./plan.ts";
import { forgotten, NAME, Setting } from "./settings.ts";

/** How often the logs and the saved lines are looked at, in milliseconds. */
const LOOK = 250;
/** How many commands keep their saved lines, and how many are listed. */
const MAX_WITH_LINES = 50, MAX_LISTED = 300;
/** Open sessions need a moment to notice the empty setting. */
const LET_GO = 5000;

export interface LiveOptions {
  home: string;
  project: string;
  environment: Record<string, string | undefined>;
  parser: Psh;
  /** The text of wrapper.sh. */
  wrapper: string;
  /** The files of the page, by their path. */
  page: Map<string, { type: string; body: Uint8Array }>;
  letGo?: number;
}

/** Such as /c/Users/me, which is how Bash writes C:\Users\me. */
const forBash = (path: string) => path.replaceAll("\\", "/").replace(/^([A-Za-z]):/, (_, drive: string) => `/${drive.toLowerCase()}`);
const wrapperFor = (home: string) => forBash(join(home, ".seepipe", "wrapper.sh"));
const settingFor = ({ home, project, environment, letGo = LET_GO }: Pick<LiveOptions, "home" | "project" | "environment" | "letGo">) =>
  new Setting({ home, project, environment, wrapper: wrapperFor(home), wait: () => new Promise((go) => setTimeout(go, letGo)) });

/** Is another seepipe saving at this moment? */
function busy(home: string): boolean {
  try {
    return Date.now() / 1000 - Number(readFileSync(join(home, ".seepipe", "running"), "utf8").split(" ")[0]) < 4;
  } catch {
    return false;
  }
}

/** Removes what a seepipe that stopped suddenly has left behind. */
export async function cleanUp(options: Pick<LiveOptions, "home" | "project" | "environment" | "letGo">): Promise<"clean" | "busy"> {
  if (busy(options.home)) return "busy";
  rmSync(join(options.home, ".seepipe", "running"), { force: true });
  rmSync(join(options.home, ".seepipe", "data"), { recursive: true, force: true });
  for (const project of new Set([forgotten(options.home), options.project])) if (project) await settingFor({ ...options, project }).off();
  return "clean";
}

export class Live {
  readonly #options: LiveOptions;
  readonly #setting: Setting;
  readonly #own: string;
  readonly #key = randomBytes(24).toString("base64url");
  readonly #commands = new Map<string, LiveCommand>();
  /** The folder with the saved lines of a command, by the command's ID. */
  readonly #folders = new Map<string, string>();
  readonly #pages = new Set<ServerResponse>();
  readonly #changed = new Set<string>();
  /** When a command ended. Its last lines can arrive a little later. */
  readonly #ended = new Map<string, number>();
  readonly #http = createHttp((request, response) => void this.#answer(request, response).catch(() => response.destroy()));
  #tap: Server | undefined;
  #beat: ReturnType<typeof setInterval> | undefined;
  #look: ReturnType<typeof setTimeout> | undefined;
  #saving: Saving;
  #next = Date.now();
  #closed = false;

  constructor(options: LiveOptions) {
    this.#options = options;
    this.#setting = settingFor(options);
    this.#own = join(options.home, ".seepipe");
    this.#saving = { state: "off", file: this.#setting.file, setting: `"env": { "${NAME}": "${wrapperFor(options.home)}" }`, ignored: true };
  }

  /** Returns the address of the page. The part after # is a secret, and browsers never send it anywhere. */
  async start(): Promise<string> {
    await new Promise<void>((ready) => this.#http.listen(0, "127.0.0.1", ready));
    this.#saving.ignored = await this.#isIgnored();
    const follower = new Follower(folderFor(this.#options.home, this.#options.project, this.#options.environment), (h) => this.#happened(h));
    const look = async () => {
      await follower.look().catch(() => {});
      await this.#measure();
      this.#tell();
      if (!this.#closed) this.#look = setTimeout(look, LOOK);
    };
    await look();
    return `http://127.0.0.1:${this.#port}/#${this.#key}`;
  }

  async stop(): Promise<void> {
    this.#closed = true;
    clearTimeout(this.#look);
    await this.save(false);
    // Only the seepipe that saved the lines may remove them.
    if (this.#tap) rmSync(join(this.#own, "data"), { recursive: true, force: true });
    for (const page of this.#pages) page.end();
    this.#http.closeAllConnections();
    await new Promise((done) => this.#http.close(done));
  }

  /** Turns saving on or off. */
  async save(on: boolean): Promise<void> {
    if (on ? this.#saving.state !== "off" : this.#saving.state !== "on") return;
    if (!on) {
      // From here on nothing is saved any more, also in sessions that still use the wrapper.
      clearInterval(this.#beat);
      this.#tap?.close();
      rmSync(join(this.#own, "running"), { force: true });
      this.#setSaving({ state: "stopping" });
      await this.#setting.off();
      this.#setSaving({ state: "off" });
      return;
    }
    if (busy(this.#options.home)) return this.#setSaving({ state: "off", problem: "Another seepipe is already saving. Only one can do that at a time." });
    if (!/^[A-Za-z0-9/._~ -]+$/.test(wrapperFor(this.#options.home))) return this.#setSaving({ state: "off", problem: "The path of your home folder has a character that seepipe does not handle safely, so it does not save here." });
    mkdirSync(join(this.#own, "data"), { recursive: true, mode: 0o700 });
    chmodSync(this.#own, 0o700);
    writeFileSync(join(this.#own, "wrapper.sh"), this.#options.wrapper);
    chmodSync(join(this.#own, "wrapper.sh"), 0o755);
    const key = randomBytes(24).toString("base64url"), tap = (this.#tap = this.#createTap(key));
    await new Promise<void>((ready) => tap.listen(0, "127.0.0.1", ready));
    const beat = () => {
      try {
        writeFileSync(join(this.#own, "running"), `${Math.floor(Date.now() / 1000)} ${(tap.address() as AddressInfo).port} ${key}\n`, { mode: 0o600 });
      } catch { /* The next one comes in a second. Until then commands run without saving. */ }
    };
    beat();
    const problem = this.#setting.on();
    if (problem) {
      tap.close();
      this.#tap = undefined;
      rmSync(join(this.#own, "running"), { force: true });
      return this.#setSaving({ state: "off", problem });
    }
    this.#beat = setInterval(beat, 1000);
    this.#setSaving({ state: "on" });
  }

  get #port() {
    return (this.#http.address() as AddressInfo).port;
  }

  #setSaving(saving: Pick<Saving, "state" | "problem">) {
    this.#saving = { ...this.#saving, problem: undefined, ...saving };
    this.#tell(true);
  }

  #isIgnored(): Promise<boolean> {
    return new Promise((done) => {
      execFile("git", ["-C", this.#options.project, "check-ignore", "-q", this.#setting.file], { windowsHide: true }, (error) => done(error?.code !== 1)); // 1: not ignored. Others: no Git here.
    });
  }

  // ---- The agent's commands

  #happened(h: Happening) {
    if (h.kind === "result") {
      const command = this.#commands.get(h.id);
      if (!command) return;
      // A command in the background gives its result at once, while it is still running.
      if (command.state !== "background" || h.failed) command.state = h.failed ? "failed" : "ended";
      this.#ended.set(h.id, Date.now());
      this.#changed.add(h.id);
      return;
    }
    const time = h.time ? Date.parse(h.time) : Date.now();
    const command: LiveCommand = { id: h.id, text: h.command, description: h.description, time, state: h.background ? "background" : "running" };
    // The wrapper can be faster than the log.
    const early = this.#latest((c) => c.state === "unknown" && c.text.trim() === h.command.trim() && c.time >= time - 2000 && c.time < time + 60_000);
    if (early) {
      command.saved = early.saved;
      command.why = early.why;
      const folder = this.#folders.get(early.id);
      this.#folders.delete(early.id);
      if (folder) this.#folders.set(h.id, folder);
      this.#commands.delete(early.id);
      this.#commands.set(early.id, { ...early, text: "" }); // tells the page to remove it
      this.#changed.add(early.id);
    }
    this.#commands.set(h.id, command);
    this.#changed.add(h.id);
  }

  /** The wrapper asked about a command. */
  #wrapped(text: string, folder: string | undefined, why: string | undefined, id: string) {
    const waiting = this.#latest((c) => (c.state === "running" || c.state === "background") && !c.saved && !c.why && c.text.trim() === text.trim());
    const command = waiting ?? { id: `w${id}`, text, description: undefined, time: Date.now(), state: "unknown" as const };
    command.saved = folder ? {} : undefined;
    command.why = why;
    if (folder) this.#folders.set(command.id, folder);
    this.#commands.set(command.id, command);
    this.#changed.add(command.id);
  }

  #latest(fits: (command: LiveCommand) => boolean): LiveCommand | undefined {
    return [...this.#commands.values()].filter((c) => c.text && fits(c)).sort((a, b) => b.time - a.time)[0];
  }

  /** Looks how much was saved. Only the numbers go to the page, which then asks for the lines it needs. */
  async #measure() {
    const now = Date.now();
    for (const [id, folder] of this.#folders) {
      const command = this.#commands.get(id)!, ended = this.#ended.get(id);
      if (command.state !== "background" && ended !== undefined && now - ended > 3000) continue;
      const names = (await readdir(folder).catch(() => [])).filter((n) => /^\d+$/.test(n));
      const saved = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await this.#sizeOf(join(folder, n))])));
      if (JSON.stringify(saved) === JSON.stringify(command.saved)) continue;
      command.saved = saved;
      this.#changed.add(id);
    }
    const oldest = [...this.#folders.keys()].slice(0, Math.max(0, this.#folders.size - MAX_WITH_LINES));
    for (const id of oldest) {
      rmSync(this.#folders.get(id)!, { recursive: true, force: true });
      this.#folders.delete(id);
      this.#commands.get(id)!.saved = undefined;
      this.#changed.add(id);
    }
    for (const id of [...this.#commands.keys()].slice(0, Math.max(0, this.#commands.size - MAX_LISTED))) if (!this.#folders.has(id)) this.#commands.delete(id);
  }

  /** The wrapper stops after 1 MB, but a loop can start it many times. A second file tells it that this is enough. */
  async #sizeOf(copy: string): Promise<number> {
    const size = await sizeOf(copy);
    if (size >= MAX_SAVED && !existsSync(`${copy}.full`)) writeFileSync(`${copy}.full`, "");
    return Math.min(size, MAX_SAVED);
  }

  // ---- The wrapper

  /** The first line has the secret and the length, and the rest is the line to look at. The answer is numbers only. */
  #createTap(key: string): Server {
    return createNet((socket) => {
      let got = Buffer.alloc(0), done = false;
      socket.on("error", () => {});
      socket.on("data", (data) => {
        if (done) return;
        got = Buffer.concat([got, data]);
        const end = got.indexOf(10);
        if (end < 0) return void (got.length > 100 && socket.destroy());
        const [given = "", size] = got.subarray(0, end).toString().split(" ");
        if (!equal(given, key) || !(Number(size) < 10_000_000)) return void socket.destroy();
        if (got.length - end - 1 < Number(size)) return;
        done = true;
        socket.end(`${this.#positions(got.subarray(end + 1).toString())}\n`);
      });
    });
  }

  #positions(line: string): string {
    try {
      const found = positionsIn(this.#options.parser, line), id = String(this.#next++);
      if ("why" in found) {
        if (found.command !== undefined && found.why !== "no pipeline") this.#wrapped(found.command, undefined, found.why, id);
        return "no";
      }
      const folder = join(this.#own, "data", id);
      mkdirSync(folder, { recursive: true });
      this.#wrapped(found.command, folder, undefined, id);
      return `ok ${id} ${found.at.join(" ")}`;
    } catch {
      return "no";
    }
  }

  // ---- The page

  #message(ids: Iterable<string>): string {
    const message: Message = { project: this.#options.project, saving: this.#saving, commands: [...ids].map((id) => this.#commands.get(id)).filter((c) => c !== undefined) };
    return JSON.stringify(message) + "\n";
  }

  #tell(always = false) {
    if (!always && !this.#changed.size) return;
    const text = this.#message(this.#changed);
    for (const id of this.#changed) if (this.#commands.get(id)?.text === "") this.#commands.delete(id);
    this.#changed.clear();
    for (const page of this.#pages) page.write(text);
  }

  async #answer(request: IncomingMessage, response: ServerResponse) {
    const end = (status: number, body: string | Uint8Array = "", type = "text/plain; charset=utf-8") => {
      response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cross-Origin-Resource-Policy": "same-origin", "X-Frame-Options": "DENY" });
      response.end(body);
    };
    // Another page could reach this server under a name of its own. It cannot fake these two.
    const own = `127.0.0.1:${this.#port}`, { host, origin, authorization = "" } = request.headers;
    if (host !== own || (origin !== undefined && origin !== `http://${own}`)) return end(403);
    const path = new URL(request.url ?? "/", `http://${own}`).pathname;

    const file = request.method === "GET" && this.#options.page.get(path === "/" ? "/index.html" : path);
    if (file) return end(200, file.body, file.type);
    if (!equal(authorization, `Bearer ${this.#key}`)) return end(401);

    if (request.method === "GET" && path === "/events") {
      response.writeHead(200, { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      this.#tell(); // so that this page does not get the same news twice
      response.write(this.#message(this.#commands.keys()));
      this.#pages.add(response);
      response.on("close", () => this.#pages.delete(response));
      return;
    }
    const wanted = /^\/lines\/([\w-]+)\/(\d+)$/.exec(path);
    if (request.method === "GET" && wanted) {
      const folder = this.#folders.get(wanted[1]!), data = folder && (await readFile(join(folder, wanted[2]!)).catch(() => undefined));
      return data ? end(200, data.subarray(0, MAX_SAVED), "application/octet-stream") : end(404);
    }
    if (request.method === "POST" && (path === "/save/on" || path === "/save/off")) {
      await this.save(path === "/save/on");
      return end(204);
    }
    end(404);
  }
}

function equal(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Has a project any session yet? */
export const hasSessions = (options: Pick<LiveOptions, "home" | "project" | "environment">) => existsSync(folderFor(options.home, options.project, options.environment));
