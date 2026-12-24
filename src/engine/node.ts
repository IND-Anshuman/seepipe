import { readFileSync } from "node:fs";
import { Worker } from "node:worker_threads";
import { loadPsh } from "../../engine/psh/psh.mjs";
import type { SpawnWorker } from "./protocol.ts";
import { PshEngine } from "./psh-engine.ts";

// Everything here is for tests and scripts. The page has its own version.

export const spawnNodeWorker: SpawnWorker = (onReply, onCrash) => {
  const worker = new Worker(new URL("./worker-node.ts", import.meta.url));
  worker.on("message", onReply);
  worker.on("error", (error) => onCrash(String(error)));
  return { post: (request) => worker.postMessage(request), stop: () => void worker.terminate() };
};

const module = await WebAssembly.compile(readFileSync(new URL("../../engine/psh/psh.wasm", import.meta.url)));

export const loadNodeParser = () => loadPsh(module);
export const loadNodeEngine = async (time?: number) => new PshEngine(module, spawnNodeWorker, time);
