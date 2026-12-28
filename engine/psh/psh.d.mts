// Types for the parts of psh.mjs that seepipe uses. Written by hand; psh ships none.
export interface OutlineRow {
  depth: number;
  role: string;
  kind: string;
  info: string;
  text: string;
  /** Start and end as UTF-8 byte positions. */
  span: [number, number];
}
export type Outline =
  | { ok: true; rows: OutlineRow[] }
  | { ok: false; error: { message: string; span: [number, number]; incomplete: boolean } };
export interface Classified {
  span: [number, number];
  /** Set when the command is inside another one, such as `find -exec rm`. */
  parent: number | null;
  /** Set when the command comes from another text, such as the string of `bash -c`. Its spans are in that text. */
  source: number | null;
  via: string;
  name: string | null;
  categories: string[];
  words: { span: [number, number]; text: string; value: string | null }[];
}
export interface Classification {
  commands: Classified[];
  reads: { path: string | null; span: [number, number] }[];
  /** null when no command writes it, such as `done > f`. */
  writes: { path: string | null; span: [number, number]; command: number | null }[];
}
export interface CommandContext {
  args: string[];
  stdout: { write(data: string | Uint8Array): Promise<void> };
}
export interface RunOptions {
  cwd?: string;
  env?: Record<string, string>;
  stdin?: string | Uint8Array;
  onStdout?: (chunk: Uint8Array) => void;
}
export class MemHost {
  missing: string[];
  fs: { mkdir(path: string): void; writeFile(path: string, data: string | Uint8Array): void; readFile(path: string): Uint8Array };
  command(name: string, run: (ctx: CommandContext) => Promise<number>): void;
}
export class Psh {
  parse(source: string, options: { outline: true }): { ok: boolean; json: Outline };
  classify(source: string): { ok: boolean; json: Classification };
  run(source: string, options?: RunOptions): Promise<{ status: number; stdoutBytes: Uint8Array; stderrBytes: Uint8Array; stderr: string }>;
}
export function loadPsh(source: WebAssembly.Module, options?: { host?: MemHost }): Promise<Psh>;
