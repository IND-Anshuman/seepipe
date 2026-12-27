import { execFile } from "node:child_process";
import { existsSync } from "node:fs";

/** On Windows, `bash` can also be the one of WSL, which has other paths. Claude Code uses the one of Git. */
export const bash = process.platform === "win32" ? ["C:/Program Files/Git/bin/bash.exe", "C:/Program Files/Git/usr/bin/bash.exe"].find((p) => existsSync(p)) : "bash";
export const unix = (path: string) => path.replaceAll("\\", "/").replace(/^([A-Za-z]):/, (_, d: string) => `/${d.toLowerCase()}`);
export const startLine = (command: string, quote = `'\\''`) => `source /c/none/.claude/shell-snapshots/snapshot-bash-1.sh 2>/dev/null || true && { eval '${command.replaceAll("'", quote)}' < /dev/null; }`;

export interface Ran { code: unknown; out: string; err: string }
export const run = (cwd: string, args: string[]) =>
  new Promise<Ran>((done) => {
    execFile(bash!, args, { cwd, encoding: "buffer", timeout: 30_000, maxBuffer: 1e8 }, (error, out, err) => done({ code: error?.killed ? "too slow" : (error?.code ?? 0), out: out.toString("latin1"), err: err.toString("latin1") }));
  });
