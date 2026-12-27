import { spawn, type ChildProcess } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { folderFor } from "../../src/live/follow.ts";
import { run, startLine } from "./bash.ts";

/** The finished package, following a pretended session of Claude Code in a new folder. */
export interface Agent {
  address: string;
  home: string;
  project: string;
  settings: string;
  says(id: string, command: string, description?: string): void;
  gets(id: string, failed?: boolean): void;
  /** Runs a command like Claude Code does: through the wrapper, when the setting is there. */
  runs(id: string, command: string, description?: string): Promise<string>;
  /** The same, for a command that the log already has. */
  starts(id: string, command: string): Promise<string>;
  close(): void;
}

export async function startAgent(): Promise<Agent> {
  const home = mkdtempSync(join(tmpdir(), "seepipe-home-")), project = mkdtempSync(join(tmpdir(), "seepipe-project-")), log = join(folderFor(home, project, {}), "s.jsonl"), settings = join(project, ".claude/settings.local.json");
  mkdirSync(dirname(log), { recursive: true });
  const program: ChildProcess = spawn(process.execPath, ["package/dist/seepipe.js", project, "--no-open"], { env: { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: "", CLAUDE_CODE_SHELL_PREFIX: "" } });
  const address = await new Promise<string>((done, fail) => {
    let out = "";
    const read = (data: Buffer) => { out += data; const found = /http:\S+/.exec(out); if (found) done(found[0]); };
    program.stdout!.on("data", read);
    program.stderr!.on("data", read);
    program.on("exit", () => fail(new Error(out)));
  });
  const add = (type: string, part: object) => appendFileSync(log, JSON.stringify({ type, timestamp: new Date().toISOString(), message: { content: [part] } }) + "\n");
  const agent: Agent = {
    address, home, project, settings,
    says: (id, command, description = `Label ${id}`) => add("assistant", { type: "tool_use", id, name: "Bash", input: { command, description } }),
    gets: (id, failed = false) => add("user", { type: "tool_result", tool_use_id: id, is_error: failed }),
    runs: (id, command, description) => (agent.says(id, command, description), agent.starts(id, command)),
    starts: async (id, command) => {
      const wrapper = existsSync(settings) ? JSON.parse(readFileSync(settings, "utf8")).env.CLAUDE_CODE_SHELL_PREFIX : undefined;
      const { out, code } = await run(project, wrapper ? [wrapper, startLine(command)] : ["-c", startLine(command)]);
      agent.gets(id, code !== 0);
      return out;
    },
    close: () => void program.kill("SIGKILL"),
  };
  return agent;
}
