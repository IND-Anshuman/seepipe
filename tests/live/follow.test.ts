import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";
import { Follower, folderFor } from "../../src/live/follow.ts";
import type { Happening } from "../../src/sessions/claude-code.ts";

let folder: string, seen: Happening[], now: number;
const at = (seconds: number) => new Date(now + seconds * 1000).toISOString();
const command = (id: string, text: string, seconds = 1, more = {}) =>
  JSON.stringify({ type: "assistant", timestamp: at(seconds), message: { content: [{ type: "tool_use", id, name: "Bash", input: { command: text, description: `about ${id}`, ...more } }] } }) + "\n";
const result = (id: string, failed = false) => JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, is_error: failed, content: "x" }] } }) + "\n";
const follower = () => new Follower(folder, (h) => seen.push(h), now);
const ids = () => seen.map((h) => (h.kind === "command" ? h.id : `${h.id} ${h.failed ? "failed" : "ended"}`));
beforeEach(() => {
  folder = join(mkdtempSync(join(tmpdir(), "seepipe-logs-")), "project");
  seen = [];
  now = Date.now();
});

test("the folder of a project, as Claude Code names it", () => {
  expect(folderFor("/home/me", "C:\\Users\\me\\my project_1.0", {})).toBe(join("/home/me", ".claude", "projects", "C--Users-me-my-project-1-0"));
  expect(folderFor("/home/me", "/srv/app", { CLAUDE_CONFIG_DIR: "/etc/c" })).toBe(join("/etc/c", "projects", "-srv-app"));
});

describe("following the logs of a project", () => {
  test("a folder that does not exist yet is no problem", async () => {
    const f = follower();
    await f.look();
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "a.jsonl"), command("1", "ls | wc -l"));
    await f.look();
    expect(seen).toEqual([{ kind: "command", id: "1", command: "ls | wc -l", description: "about 1", time: at(1), background: false }]);
  });
  test("new lines arrive once, also when a line comes in two pieces and a letter is cut in half", async () => {
    mkdirSync(folder, { recursive: true });
    const file = join(folder, "a.jsonl"), line = Buffer.from(command("2", "echo é | cat")), middle = line.indexOf("é") + 1;
    writeFileSync(file, command("1", "a"));
    const f = follower();
    await f.look();
    appendFileSync(file, line.subarray(0, middle));
    await f.look();
    expect(ids()).toEqual(["1"]);
    appendFileSync(file, line.subarray(middle));
    await f.look();
    await f.look();
    appendFileSync(file, result("2") + result("1", true));
    await f.look();
    expect(ids()).toEqual(["1", "2", "2 ended", "1 failed"]);
    expect(seen[1]).toMatchObject({ command: "echo é | cat" });
  });
  test("the newest log shows what happened just before, older logs do not", async () => {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "old.jsonl"), command("old", "a", -9000));
    await new Promise((go) => setTimeout(go, 30));
    writeFileSync(join(folder, "new.jsonl"), command("new", "b", -60));
    await follower().look();
    expect(ids()).toEqual(["new"]);
  });
  test("a log that appears later is followed too, without the old commands that were copied into it", async () => {
    mkdirSync(join(folder, "s/subagents"), { recursive: true });
    const f = follower();
    await f.look();
    writeFileSync(join(folder, "b.jsonl"), command("copied", "a", -9000) + command("3", "b") + command("3", "b"));
    writeFileSync(join(folder, "s/subagents/c.jsonl"), command("4", "c", 2, { run_in_background: true }));
    await f.look();
    expect(ids().sort()).toEqual(["3", "4"]);
    expect(seen.find((h) => h.id === "4")).toMatchObject({ background: true });
  });
  test("a very long log is read from near its end", async () => {
    mkdirSync(folder, { recursive: true });
    const filler = JSON.stringify({ type: "progress", x: "y".repeat(100_000) }) + "\n";
    writeFileSync(join(folder, "a.jsonl"), command("far", "a") + filler.repeat(40) + command("near", "b"));
    await follower().look();
    expect(ids()).toEqual(["near"]);
  });
  test("damaged lines, odd values and other tools are skipped", async () => {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "a.jsonl"), "{ broken\n\nnull\n[1]\n" + JSON.stringify({ type: "assistant", message: { content: [null, { type: "tool_use", name: "Read", id: "r", input: {} }, { type: "tool_use", name: "Bash", id: "b" }, { type: "tool_use", name: "Bash", input: { command: "x" } }] } }) + "\n" + command("1", "ok"));
    await follower().look();
    expect(ids()).toEqual(["1"]);
  });
});
