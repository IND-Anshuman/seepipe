import { open, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { happeningsIn, type Happening } from "../sessions/claude-code.ts";

/** How much of the newest log is read at the start, in bytes. */
const LOOK_BACK = 2_000_000;
/** Longer lines hold pictures or files, never a command worth showing. */
const MAX_LINE = 10_000_000;

/** The size of a file that another program may be writing. Windows only knows it after opening the file. */
export async function sizeOf(path: string): Promise<number> {
  const file = await open(path).catch(() => undefined);
  if (!file) return 0;
  try {
    return (await file.stat()).size;
  } finally {
    await file.close();
  }
}
/** How many logs are opened to see their size. The others have not changed for a while. */
const ACTIVE = 5;

/** Where Claude Code keeps the logs of a project. */
export function folderFor(home: string, project: string, environment: Record<string, string | undefined>): string {
  return join(environment.CLAUDE_CONFIG_DIR || join(home, ".claude"), "projects", project.replace(/[^a-zA-Z0-9]/g, "-"));
}

/** Reads what is new in the logs of a project. Logs that start later, and those of subagents, are followed too. */
export class Follower {
  readonly #folder: string;
  readonly #tell: (happening: Happening) => void;
  readonly #started: number;
  /** The place up to which each log is read, and the start of a line that is not finished yet. */
  readonly #logs = new Map<string, { at: number; rest: Buffer; skip: boolean; old: boolean }>();
  readonly #known = new Set<string>();
  #first = true;

  constructor(folder: string, tell: (happening: Happening) => void, started = Date.now()) {
    this.#folder = folder;
    this.#tell = tell;
    this.#started = started;
  }

  /** Call it again and again. File events are not reliable on every system. */
  async look(): Promise<void> {
    let names: string[];
    try {
      names = (await readdir(this.#folder, { recursive: true })).filter((n) => n.endsWith(".jsonl"));
    } catch {
      this.#first = false;
      return; // no session in this project yet
    }
    const files = (await Promise.all(names.map(async (name) => {
      const { size, mtimeMs } = await stat(join(this.#folder, name)).catch(() => ({ size: 0, mtimeMs: 0 }));
      return { name, size, mtimeMs };
    }))).sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const [i, { name, size: listed }] of files.entries()) {
      const size = i < ACTIVE ? await sizeOf(join(this.#folder, name)) : listed;
      let log = this.#logs.get(name);
      if (!log) {
        // At the start, only the newest log tells what happened just before. The others start at their end.
        const at = !this.#first ? 0 : i ? size : Math.max(0, size - LOOK_BACK);
        log = { at, rest: Buffer.alloc(0), skip: at > 0 && i === 0, old: this.#first };
        this.#logs.set(name, log);
      }
      if (size < log.at) Object.assign(log, { at: 0, rest: Buffer.alloc(0), skip: false });
      if (size > log.at) await this.#read(name, log, size);
    }
    this.#first = false;
  }

  async #read(name: string, log: { at: number; rest: Buffer; skip: boolean; old: boolean }, size: number) {
    const file = await open(join(this.#folder, name)).catch(() => undefined);
    if (!file) return;
    try {
      while (log.at < size) {
        const { bytesRead, buffer } = await file.read(Buffer.alloc(Math.min(size - log.at, 1 << 20)), 0, undefined, log.at);
        if (!bytesRead) break;
        log.at += bytesRead;
        // Pieces are joined before they become text, so that a letter is never cut in half.
        let data = Buffer.concat([log.rest, buffer.subarray(0, bytesRead)]);
        for (let end; (end = data.indexOf(10)) >= 0; data = data.subarray(end + 1)) {
          if (!log.skip) this.#line(data.subarray(0, end).toString(), log.old);
          log.skip = false;
        }
        if (data.length > MAX_LINE) log.skip = true, (data = Buffer.alloc(0));
        log.rest = Buffer.from(data);
      }
    } finally {
      await file.close();
    }
  }

  #line(line: string, old: boolean) {
    for (const happening of happeningsIn(line)) {
      if (happening.kind === "command") {
        // A continued session starts with a copy of the one before.
        if (this.#known.has(happening.id) || (!old && Date.parse(happening.time ?? "") < this.#started)) continue;
        this.#known.add(happening.id);
      } else if (!this.#known.has(happening.id)) continue;
      this.#tell(happening);
    }
  }
}
