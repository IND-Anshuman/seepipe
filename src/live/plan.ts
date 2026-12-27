import type { Psh } from "../../engine/psh/psh.mjs";
import { findPipelines, type Pipeline } from "../script/find.ts";

export interface Tapped extends Pipeline {
  /** For each step, the number of the saved copy of what goes into it. undefined for the first step. */
  inputs: (number | undefined)[];
}
export interface Plan {
  pipelines: Tapped[];
  /** Where the lines are saved: the start of each step after the first one. Copy 1 is saved at the first of them. */
  starts: number[];
}

/** The server and the page both use this, so they agree on which copy belongs to which step. */
export function planOf(parser: Psh, command: string): Plan {
  const found = findPipelines(parser, command).map((pipeline) => {
    let from = pipeline.span[0];
    return { pipeline, at: pipeline.steps.map((step) => {
      const start = command.indexOf(step, from);
      from = start + step.length;
      return start;
    }) };
  });
  const starts = [...new Set(found.flatMap(({ at }) => at.slice(1)))].sort((a, b) => a - b);
  return { starts, pipelines: found.map(({ pipeline, at }) => ({ ...pipeline, inputs: at.map((start, i) => (i ? starts.indexOf(start) + 1 : undefined)) })) };
}

/** Commands that would notice the added programs, or that handle a password. They run as they are. */
const LEAVE = [
  /PIPESTATUS|pipestatus|BASH_COMMAND|\bDEBUG\b|xtrace|\bset\s+-\w*[xv]/,
  /(?:^|[|;&({`\n])\s*(?:sudo\s+)?(?:ps|pgrep|pidof|pstree|jobs|top)\b/,
  /--password|passwd|--token|--secret/i,
];
/** Like the text in wrapper.sh. It is only used to check that the steps are still found. */
const ADDED = 'command tee >({ [ -e "x.full" ] || command head -c 1 >> "x"; command cat; } > /dev/null 2>&1) | ';

/** `command` is what the agent wrote, when it could be read. */
export type Positions = { command: string; at: number[] } | { command?: string; why: "not a command of the agent" | "no pipeline" | "left alone" | "unclear" };

/**
 * Claude Code starts a shell with one long line, and the agent's command is the quoted word after `eval` in it.
 * This finds the places in that line, in bytes. On any doubt it gives none, and the command runs as it came.
 */
export function positionsIn(parser: Psh, line: string): Positions {
  const words = line.includes("shell-snapshots") ? [...line.matchAll(/\beval ((?:'[^']*'|\\'|"'")+)/g)] : [];
  if (words.length !== 1) return { why: "not a command of the agent" };
  let command = "", i = words[0]!.index + "eval ".length;
  const end = i + words[0]![1]!.length;
  /** Where each character of the command is in the line. -1 for a quote, which is written as '\'' or '"'"'. */
  const places: number[] = [];
  while (i < end) {
    if (line[i] === "'") {
      for (i++; line[i] !== "'"; i++) {
        command += line[i];
        places.push(i);
      }
      i++;
    } else {
      command += "'";
      places.push(-1);
      i += line[i] === "\\" ? 2 : 3;
    }
  }
  const { starts } = planOf(parser, command);
  if (!starts.length) return { command, why: "no pipeline" };
  if (LEAVE.some((pattern) => pattern.test(command))) return { command, why: "left alone" };
  // The character before a step is a | or a space, never a quote.
  if (starts.some((s) => places[s - 1]! < 0)) return { command, why: "unclear" };
  let changed = command;
  for (const s of [...starts].reverse()) changed = changed.slice(0, s) + ADDED + changed.slice(s);
  if (planOf(parser, changed).starts.length !== starts.length * 2) return { command, why: "unclear" };
  return { command, at: starts.map((s) => Buffer.byteLength(line.slice(0, places[s - 1]! + 1))) };
}
