import type { Psh } from "../../engine/psh/psh.mjs";
import { findPipelines, type Label } from "../script/find.ts";
import { readLog, type Log, type LogCommand, type LogResult } from "./claude-code.ts";

export interface Command extends LogCommand {
  /** How many of its pipelines have each label. */
  counts: Record<Label, number>;
  /** The text of its pipelines, in the order of the script. */
  pipelines: string[];
}
export type OpenedLog = Omit<Log, "commands"> & { commands: Command[] };

/** How long to work before the page may react to a click, in milliseconds. */
const TURN = 30;

/** Reads a log and counts the pipelines of every command. Nothing is run, saved or sent. `onProgress` gets a number from 0 to 1. */
export async function openLog(file: Blob, parser: Psh, onProgress: (done: number) => void): Promise<LogResult<OpenedLog>> {
  let bytes = 0, turn = performance.now();
  const pause = async (done: number) => {
    if (performance.now() - turn < TURN) return;
    onProgress(done);
    await new Promise((go) => setTimeout(go));
    turn = performance.now();
  };
  // Reading and finding take about the same time, so each is one half.
  const counted = new TransformStream<Uint8Array, Uint8Array>({
    async transform(piece, to) {
      to.enqueue(piece);
      bytes += piece.length;
      await pause(bytes / file.size / 2);
    },
  });
  const result = await readLog((file.stream() as ReadableStream<Uint8Array<ArrayBuffer>>).pipeThrough(counted));
  if (!result.ok) return result;

  const commands: Command[] = [];
  for (const [i, command] of result.log.commands.entries()) {
    const counts: Command["counts"] = { ready: 0, "needs-text": 0, "cannot-run": 0 };
    const pipelines = findPipelines(parser, command.command);
    for (const { label } of pipelines) counts[label]++;
    commands.push({ ...command, counts, pipelines: pipelines.map((p) => p.source) });
    await pause(0.5 + i / result.log.commands.length / 2);
  }
  onProgress(1);
  return { ok: true, log: { ...result.log, commands } };
}
