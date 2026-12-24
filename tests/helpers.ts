import { loadNodeEngine, loadNodeParser } from "../src/engine/node.ts";

export const parser = await loadNodeParser();
/** Pass a shorter time limit for tests that must reach it. */
export const startEngine = loadNodeEngine;

export const bytes = (text: string) => new TextEncoder().encode(text);
export const text = (data: Uint8Array) => new TextDecoder().decode(data);
