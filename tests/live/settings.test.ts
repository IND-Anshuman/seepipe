import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";
import { Setting, NAME } from "../../src/live/settings.ts";

let home: string, project: string, file: string, waits: string[];
const wrapper = "/home/me/.seepipe/wrapper.sh";
const setting = (environment: Record<string, string> = {}) => new Setting({ home, project, wrapper, environment, wait: async () => void waits.push(readFileSync(file, "utf8")) });
const json = () => JSON.parse(readFileSync(file, "utf8"));
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "seepipe-home-"));
  project = mkdtempSync(join(tmpdir(), "seepipe-project-"));
  file = join(project, ".claude/settings.local.json");
  waits = [];
});
const write = (path: string, text: string) => (mkdirSync(join(path, ".."), { recursive: true }), writeFileSync(path, text));

describe("turning saving on and off", () => {
  test("a file that did not exist is gone again", async () => {
    expect(setting().on()).toBeUndefined();
    expect(json()).toEqual({ env: { [NAME]: wrapper } });
    await setting().off();
    expect(existsSync(file)).toBe(false);
  });
  test("an existing file comes back byte for byte", async () => {
    const before = '{\n   "permissions": {"allow": ["Bash(ls:*)"]},  "env": {"A": "1"}\n}';
    write(file, before);
    setting().on();
    expect(json()).toEqual({ permissions: { allow: ["Bash(ls:*)"] }, env: { A: "1", [NAME]: wrapper } });
    await setting().off();
    expect(readFileSync(file, "utf8")).toBe(before);
  });
  test("open sessions see an empty value first, because they keep the old one otherwise", async () => {
    setting().on();
    await setting().off();
    expect(waits.map((t) => JSON.parse(t).env[NAME])).toEqual([""]);
  });
  test("a change that was made in the meantime stays", async () => {
    write(file, '{"env":{"A":"1"}}');
    setting().on();
    writeFileSync(file, JSON.stringify({ ...json(), model: "x" }));
    await setting().off();
    expect(json()).toEqual({ env: { A: "1" }, model: "x" });
  });
  test("a change that is made while turning off stays", async () => {
    setting().on();
    await new Setting({ home, project, wrapper, environment: {}, wait: async () => writeFileSync(file, JSON.stringify({ ...json(), model: "y" })) }).off();
    expect(json()).toEqual({ model: "y" });
  });
  test("turning on twice still brings the first file back", async () => {
    write(file, "{}");
    setting().on();
    setting().on();
    await setting().off();
    expect(readFileSync(file, "utf8")).toBe("{}");
  });
  test("turning off without turning on changes nothing", async () => {
    await setting().off();
    expect(existsSync(file)).toBe(false);
    write(file, '{"env":{"CLAUDE_CODE_SHELL_PREFIX":"/other.sh"}}');
    await setting().off();
    expect(readFileSync(file, "utf8")).toContain("/other.sh");
    expect(waits).toEqual([]);
  });
});

describe("when nothing may be changed", () => {
  test.each(["{ broken", "[1]", "null", '"x"', '{"env":[]}'])("a file with %s stays as it is", async (text) => {
    write(file, text);
    expect(setting().on()).toMatch(/settings\.local\.json/);
    await setting().off();
    expect(readFileSync(file, "utf8")).toBe(text);
  });
  test("another wrapper is never replaced, wherever it is set", () => {
    const other = JSON.stringify({ env: { [NAME]: "/usr/bin/logger" } });
    expect(setting({ [NAME]: "/usr/bin/logger" }).on()).toMatch(/already/);
    for (const path of [join(home, ".claude/settings.json"), join(project, ".claude/settings.json"), file]) {
      write(path, other);
      expect(setting().on()).toMatch(/already/);
      expect(readFileSync(path, "utf8")).toBe(other);
      writeFileSync(path, "{}");
    }
    expect(setting().on()).toBeUndefined();
  });
});
