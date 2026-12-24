import wasmUrl from "../../engine/psh/psh.wasm?url";
import { loadPsh } from "../../engine/psh/psh.mjs";
import type { SpawnWorker } from "./protocol.ts";
import { PshEngine } from "./psh-engine.ts";

const spawn: SpawnWorker = (onReply, onCrash) => {
  const worker = new Worker(new URL("./worker-browser.ts", import.meta.url), { type: "module" });
  worker.onmessage = (event) => onReply(event.data);
  worker.onerror = (event) => onCrash(event.message);
  return { post: (request) => worker.postMessage(request), stop: () => worker.terminate() };
};

/** Downloads the engine once. The page uses it to parse, and Workers use the same module to run. */
export async function loadBrowserEngine() {
  const module = await WebAssembly.compileStreaming(fetch(wasmUrl));
  return { parser: await loadPsh(module), createEngine: () => new PshEngine(module, spawn) };
}
