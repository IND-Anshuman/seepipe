// Runs inside the Worker. A step that never ends blocks this thread, so nothing here can stop it:
// PshEngine ends the whole Worker instead.
import { loadPsh, MemHost, type CommandContext } from "../../engine/psh/psh.mjs";
import type { Reply, Request } from "./protocol.ts";
import { MAX_OUTPUT, type Files } from "./types.ts";

const HOME = "/work/";
const CODES = "/tmp/codes";
// Letters work as in most people's terminals. Sorting is by byte value, as with LC_ALL=C.
const ENV = { LC_ALL: "C.UTF-8", PATH: "/usr/bin:/bin" };

const pathOf = (name: string) => (name.startsWith("/") ? name : HOME + name);

/** psh has no `yes`. It ends when the next step stops reading, because write() then fails. */
async function yes({ args, stdout }: CommandContext): Promise<number> {
  const lines = `${args.join(" ") || "y"}\n`.repeat(512);
  for (;;) await stdout.write(lines);
}

async function start(module: WebAssembly.Module, files: Files) {
  const host = new MemHost();
  host.command("yes", yes);
  host.fs.mkdir(HOME); // must exist even when there are no sample files
  for (const [name, data] of Object.entries(files)) host.fs.writeFile(pathOf(name), data);
  return { host, psh: await loadPsh(module, { host }) };
}

export async function handle(request: Request, post: (reply: Reply) => void): Promise<void> {
  const { id, job, command } = request;
  try {
    const { host, psh } = await start(request.module, request.files);
    post({ id, type: "started" });
    if (job === "lines") {
      const lines: Uint8Array[] = [];
      for (const line of request.lines) {
        if (request.asFile !== undefined) host.fs.writeFile(pathOf(request.asFile), line);
        const { stderr, stdoutBytes } = await psh.run(command, { cwd: HOME, env: ENV, stdin: request.asFile === undefined ? line : "" });
        if (stderr) return post({ id, type: "lines", lines: "failed" });
        lines.push(stdoutBytes);
      }
      return post({ id, type: "lines", lines });
    }
    let size = 0;
    const onStdout = (chunk: Uint8Array) => {
      if (size > MAX_OUTPUT) return;
      size += chunk.length;
      // Sent at once, so that a step which is stopped later keeps its output.
      post({ id, type: "output", chunk });
      if (size > MAX_OUTPUT) post({ id, type: "full" });
    };
    // A command such as `exit 3` ends the shell before the codes are saved. It is always the only step.
    host.fs.writeFile(CODES, "");
    const script = job === "whole" ? `${command}\nprintf '%s ' "\${PIPESTATUS[@]}" > ${CODES}` : command;
    const { status, stderr } = await psh.run(script, { cwd: HOME, env: ENV, stdin: request.stdin, onStdout });
    const codes = new TextDecoder().decode(host.fs.readFile(CODES)).trim();
    const exitCodes = codes ? codes.split(" ").map(Number) : [status];
    post({ id, type: "end", exitCode: status, stderr, missing: [...new Set(host.missing)], exitCodes });
  } catch (error) {
    post({ id, type: "crash", message: String(error) });
  }
}
