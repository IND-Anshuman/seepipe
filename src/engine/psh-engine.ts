import lock from "../../engine/psh.lock.json" with { type: "json" };
import type { Reply, Request, SpawnWorker, WorkerHandle } from "./protocol.ts";
import { MAX_OUTPUT, START_TIME, STEP_TIME, type Engine, type Files, type StepResult } from "./types.ts";

type End = Extract<Reply, { type: "end" }>;
/** Omit, but applied to each kind of request on its own. */
type Job = Request extends infer R ? (R extends Request ? Omit<R, "id" | "module"> : never) : never;
type Outcome = { chunks: Uint8Array[]; reply: End | Extract<Reply, { type: "lines" }> | "full" | "timeout" };

export class PshEngine implements Engine {
  readonly name = "psh";
  readonly version = lock.commit.slice(0, 10);
  readonly #module: WebAssembly.Module;
  readonly #spawn: SpawnWorker;
  readonly #time: number;
  readonly #startTime: number;
  #worker: WorkerHandle | undefined;
  #onReply: (reply: Reply) => void = () => {};
  #onCrash: (message: string) => void = () => {};
  #last: Promise<unknown> = Promise.resolve();
  #id = 0;
  #closed = false;

  /** The module is compiled once and shared, so replacing a stopped Worker is quick. */
  constructor(module: WebAssembly.Module, spawn: SpawnWorker, time = STEP_TIME, startTime = START_TIME) {
    this.#module = module;
    this.#spawn = spawn;
    this.#time = time;
    this.#startTime = startTime;
  }

  async run(command: string, stdin: Uint8Array, files: Files): Promise<StepResult> {
    return toResult(await this.#send({ job: "step", command, stdin, files }));
  }

  async runWhole(command: string, stdin: Uint8Array, files: Files) {
    const outcome = await this.#send({ job: "whole", command, stdin, files });
    const { reply } = outcome;
    return { ...toResult(outcome), exitCodes: typeof reply === "object" && reply.type === "end" ? reply.exitCodes : [] };
  }

  async runLines(command: string, lines: Uint8Array[], files: Files, asFile?: string) {
    const { reply } = await this.#send({ job: "lines", command, lines, files, asFile });
    return typeof reply === "object" && reply.type === "lines" ? reply.lines : "too-slow";
  }

  /** Ends the work in progress and refuses new work. */
  close(): void {
    this.#closed = true;
    this.#onCrash("closed");
    this.#stop();
  }

  #stop(): void {
    this.#worker?.stop();
    this.#worker = undefined;
  }

  /** One job at a time: a stopped Worker must not take another job down with it. */
  #send(job: Job): Promise<Outcome> {
    const next = this.#last.then(() => this.#start(job));
    this.#last = next.catch(() => {});
    return next;
  }

  #start(job: Job): Promise<Outcome> {
    if (this.#closed) return Promise.reject(new Error("The engine is closed."));
    const id = ++this.#id, chunks: Uint8Array[] = [];
    const worker = (this.#worker ??= this.#spawn((reply) => this.#onReply(reply), (message) => this.#onCrash(message)));
    return new Promise((resolve, reject) => {
      const end = (reply: Outcome["reply"]) => {
        clearTimeout(timer);
        if (typeof reply === "string") this.#stop();
        resolve({ chunks, reply });
      };
      const crash = (message: string) => {
        clearTimeout(timer);
        this.#stop();
        reject(new Error(`The engine stopped working: ${message}`));
      };
      // Starting a Worker and the shell can take seconds on a slow computer. That is not the step's fault.
      let timer = setTimeout(() => crash("It did not start in time."), this.#startTime);
      this.#onCrash = crash;
      this.#onReply = (reply) => {
        if (reply.id !== id) return;
        if (reply.type === "started") {
          clearTimeout(timer);
          timer = setTimeout(() => end("timeout"), this.#time);
        } else if (reply.type === "output") chunks.push(reply.chunk);
        else if (reply.type === "full") end("full");
        else if (reply.type === "crash") crash(reply.message);
        else end(reply);
      };
      worker.post({ ...job, id, module: this.#module } as Request);
    });
  }
}

function toResult({ chunks, reply }: Outcome): StepResult {
  const all = join(chunks);
  if (reply === "full") return { stdout: wholeLines(all.subarray(0, MAX_OUTPUT)), stderr: "", exitCode: null, status: "truncated" };
  if (reply === "timeout") return { stdout: all, stderr: "", exitCode: null, status: "timeout" };
  const { exitCode, stderr, missing } = reply as End;
  // psh marks options it lacks with this text and exit code 2. The user's command may be fine.
  const unsupported = (exitCode === 127 && missing.length > 0) || (exitCode === 2 && /\(psh built-in [^)]+\)/.test(stderr));
  return { stdout: all, stderr, exitCode, status: unsupported ? "unsupported" : "ok" };
}

export function join(chunks: Uint8Array[]): Uint8Array {
  const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  return all;
}

/** Drops a half-printed last line, unless it is the only one. */
function wholeLines(data: Uint8Array): Uint8Array {
  const end = data.lastIndexOf(10) + 1;
  return data.slice(0, end || data.length);
}
