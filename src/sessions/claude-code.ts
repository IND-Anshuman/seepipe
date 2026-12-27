// Everything that seepipe knows about the log format of Claude Code is in this file. The format is not documented
// and can change. Each line of a log is one JSON object.

export interface LogCommand {
  command: string;
  /** What the AI wrote about the command. */
  description: string | undefined;
  /** Such as "2026-12-24T10:00:00.000Z". */
  time: string | undefined;
}
export interface Log {
  /** The newest comes first. */
  commands: LogCommand[];
  /** How many PowerShell commands were left out. seepipe only reads the language of Linux and Mac shells. */
  powerShell: number;
  /** How many lines could not be read. */
  damaged: number;
}
export type LogResult<T = Log> = { ok: true; log: T } | { ok: false; message: string };

/** In characters. Pictures make some lines long, but a longer one than this is not worth the memory. */
export const MAX_LINE = 10_000_000;

const no = (message: string) => ({ ok: false, message }) as const;
const UNKNOWN = no("seepipe does not know this format. Claude Code may have changed how it writes its logs, or another program made this file. You can still paste a command.");

export async function readLog(file: ReadableStream<Uint8Array>): Promise<LogResult> {
  const found: (LogCommand & { order: string })[] = [], ids = new Set<unknown>();
  let filled = 0, valid = 0, known = 0, strange = 0, powerShell = 0, damaged = 0, lastTime = "";

  function readLine(line: string) {
    if (!line.trim()) return;
    filled++;
    let entry: unknown;
    try {
      entry = JSON.parse(line);
    } catch {
      damaged++;
      return;
    }
    valid++;
    if (!isObject(entry) || !isObject(entry.message)) return;
    if (entry.type === "assistant" || entry.type === "user") known++;
    // Other types hold copies of the same commands.
    if (entry.type !== "assistant" || !Array.isArray(entry.message.content)) return;
    const time = typeof entry.timestamp === "string" && !Number.isNaN(Date.parse(entry.timestamp)) ? entry.timestamp : undefined;
    lastTime = time ?? lastTime;
    for (const part of entry.message.content as unknown[]) {
      if (!isObject(part) || part.type !== "tool_use" || (part.name !== "Bash" && part.name !== "PowerShell")) continue;
      const input = isObject(part.input) ? part.input : {};
      if (typeof input.command !== "string") strange++;
      else if (part.id === undefined || !ids.has(part.id)) {
        ids.add(part.id);
        if (part.name === "PowerShell") powerShell++;
        else found.push({ command: input.command, description: typeof input.description === "string" ? input.description : undefined, time, order: lastTime });
      }
    }
  }

  try {
    const reader = file.getReader(), decoder = new TextDecoder();
    let rest = "", tooLong = false;
    for (;;) {
      const { done, value } = await reader.read(), pieces = (done ? decoder.decode() : decoder.decode(value, { stream: true })).split("\n");
      for (const [i, piece] of pieces.entries()) {
        if (i) {
          // The line break before this piece ends the line that came before it.
          if (tooLong) filled++, damaged++;
          else readLine(rest);
          rest = "";
          tooLong = false;
        }
        if (rest.length + piece.length > MAX_LINE) tooLong = true;
        rest = tooLong ? "" : rest + piece;
      }
      if (done) break;
    }
    if (tooLong) filled++, damaged++;
    else readLine(rest);
  } catch (error) {
    return no(`This file could not be read. (${(error as Error).message})`);
  }

  if (!filled) return no("This file is empty.");
  if (!valid) return no("This is not a Claude Code log. Look for a file that ends with .jsonl, in the folder .claude/projects in your home folder.");
  if (found.length) {
    // Sorting keeps the order of equal times, so turning it around puts the later of two first.
    const commands = found.sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0)).reverse().map(({ command, description, time }) => ({ command, description, time }));
    return { ok: true, log: { commands, powerShell, damaged } };
  }
  if (strange || !known) return UNKNOWN;
  return no(powerShell ? "This log has only PowerShell commands. seepipe reads the commands of Linux and Mac shells, such as Bash." : "This log has no shell commands.");
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Something that a log tells while the agent works. */
export type Happening =
  | { kind: "command"; id: string; command: string; description: string | undefined; time: string | undefined; background: boolean }
  | { kind: "result"; id: string; failed: boolean };

/** Reads one line of a log that is still growing. Everything that is not a Bash command or its result gives nothing. */
export function happeningsIn(line: string): Happening[] {
  // Most lines have neither, and some are very long.
  if (!line.includes('"tool_use"') && !line.includes('"tool_result"')) return [];
  let entry: unknown;
  try {
    entry = JSON.parse(line);
  } catch {
    return [];
  }
  if (!isObject(entry) || !isObject(entry.message) || !Array.isArray(entry.message.content)) return [];
  const { type, timestamp } = entry, found: Happening[] = [];
  for (const part of entry.message.content as unknown[]) {
    if (!isObject(part)) continue;
    if (type === "assistant" && part.type === "tool_use" && part.name === "Bash" && typeof part.id === "string" && isObject(part.input) && typeof part.input.command === "string") {
      const { command, description, run_in_background } = part.input;
      found.push({ kind: "command", id: part.id, command: command as string, description: typeof description === "string" ? description : undefined, time: typeof timestamp === "string" && !Number.isNaN(Date.parse(timestamp)) ? timestamp : undefined, background: run_in_background === true });
    }
    if (type === "user" && part.type === "tool_result" && typeof part.tool_use_id === "string") found.push({ kind: "result", id: part.tool_use_id, failed: part.is_error === true });
  }
  return found;
}
