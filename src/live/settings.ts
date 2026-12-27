import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Claude Code starts every shell command through the program with this name. */
export const NAME = "CLAUDE_CODE_SHELL_PREFIX";

interface Options {
  home: string;
  project: string;
  /** The path of the wrapper, as Bash writes it. */
  wrapper: string;
  environment: Record<string, string | undefined>;
  /** Gives open sessions the time to see an empty value. */
  wait(): Promise<void>;
}
type Json = Record<string, unknown>;

/** Turns the wrapper on and off for one project. Everything else in the file stays as it is. */
export class Setting {
  readonly #options: Options;
  readonly file: string;
  /** What the file was before, in case seepipe stops suddenly. */
  readonly #note: string;

  constructor(options: Options) {
    this.#options = options;
    this.file = join(options.project, ".claude", "settings.local.json");
    this.#note = join(options.home, ".seepipe", "settings-before.json");
  }

  /** Returns why it could not be turned on, or undefined. */
  on(): string | undefined {
    const { home, project, wrapper, environment } = this.#options;
    if (environment[NAME] && environment[NAME] !== wrapper) return `Your environment already sets ${NAME}. seepipe does not replace it.`;
    for (const file of [join(home, ".claude", "settings.json"), join(project, ".claude", "settings.json"), this.file]) {
      const json = readJson(file);
      if (!json) return `${file} cannot be read as settings, so nothing was changed.`;
      const other = valueIn(json);
      if (other && other !== wrapper) return `${file} already sets ${NAME}. seepipe does not replace it.`;
    }
    if (this.isOn()) return undefined;
    mkdirSync(dirname(this.#note), { recursive: true });
    writeFileSync(this.#note, JSON.stringify({ file: this.file, text: read(this.file) }), { mode: 0o600 });
    this.#write(wrapper);
    return undefined;
  }

  isOn(): boolean {
    const json = readJson(this.file);
    return !!json && valueIn(json) === this.#options.wrapper;
  }

  /**
   * An open session keeps the value when it is only removed. So it becomes empty first, and is removed after that.
   * Also cleans up when seepipe was stopped between the two.
   */
  async off(): Promise<void> {
    const json = readJson(this.file), note = this.#before();
    if (!json || !(this.isOn() || (note && valueIn(json) === ""))) return;
    const ours = this.#write("");
    await this.#options.wait();

    const text = read(this.file), after = readJson(this.file);
    if (after && valueIn(after) === "") {
      const env = { ...(after.env as Json) };
      delete env[NAME];
      const rest: Json = { ...after, env };
      if (!Object.keys(env).length) delete rest.env;
      const before = note?.text === undefined ? {} : (JSON.parse(note.text || "{}") as Json);
      // Only if nothing else changed the file, it can go back to exactly what it was.
      if (note && text === ours && same(rest, before)) note.text === undefined ? rmSync(this.file) : writeFileSync(this.file, note.text);
      else if (Object.keys(rest).length) writeFileSync(this.file, format(rest));
      else rmSync(this.file);
    }
    rmSync(this.#note, { force: true });
  }

  #write(value: string): string {
    const json = readJson(this.file)!, text = format({ ...json, env: { ...(json.env as Json | undefined), [NAME]: value } });
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, text);
    return text;
  }

  #before(): { text: string | undefined } | undefined {
    const note = readJson(this.#note);
    return note?.file === this.file ? { text: note.text as string | undefined } : undefined;
  }
}

/** The project whose setting was not turned off, because seepipe stopped suddenly. */
export function forgotten(home: string): string | undefined {
  const file = readJson(join(home, ".seepipe", "settings-before.json"))?.file;
  return typeof file === "string" ? dirname(dirname(file)) : undefined;
}

const format = (json: Json) => JSON.stringify(json, null, 2) + "\n";
const read = (file: string) => (existsSync(file) ? readFileSync(file, "utf8") : undefined);
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const valueIn = (json: Json) => (json.env as Json | undefined)?.[NAME];
/** The order of the names does not matter. An empty `env` is the same as none. */
function same(a: Json, b: Json): boolean {
  const sorted = (value: unknown): unknown => (isObject(value) ? Object.keys(value).sort().map((k) => [k, sorted(value[k])]) : value);
  const clean = ({ env, ...rest }: Json) => (isObject(env) && Object.keys(env).length ? { ...rest, env } : rest);
  return JSON.stringify(sorted(clean(a))) === JSON.stringify(sorted(clean(b)));
}

/** undefined when it is not valid. A file that does not exist, or is empty, has no settings. */
function readJson(file: string): Json | undefined {
  try {
    const text = read(file), json: unknown = text?.trim() ? JSON.parse(text) : {};
    return isObject(json) && (json.env === undefined || isObject(json.env)) ? json : undefined;
  } catch {
    return undefined;
  }
}
