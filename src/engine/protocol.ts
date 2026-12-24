import type { Files } from "./types.ts";

/** Messages between PshEngine and its Worker. */
export type Request = { id: number; module: WebAssembly.Module; command: string; files: Files } & (
  | { job: "step" | "whole"; stdin: Uint8Array }
  | { job: "lines"; lines: Uint8Array[]; asFile?: string }
);
export type Reply = { id: number } & (
  /** The shell is ready, and the job begins now. */
  | { type: "started" }
  | { type: "output"; chunk: Uint8Array }
  | { type: "full" }
  | { type: "end"; exitCode: number; stderr: string; missing: string[]; exitCodes: number[] }
  | { type: "lines"; lines: Uint8Array[] | "failed" }
  | { type: "crash"; message: string }
);

/** The parts of a Worker that browsers and Node have in common. */
export interface WorkerHandle {
  post(request: Request): void;
  stop(): void;
}
export type SpawnWorker = (onReply: (reply: Reply) => void, onCrash: (message: string) => void) => WorkerHandle;
