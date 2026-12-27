/** What the server tells the page. */

export interface LiveCommand {
  id: string;
  text: string;
  description: string | undefined;
  /** In milliseconds. */
  time: number;
  /** unknown: the command was seen by the wrapper, but is not in a log. */
  state: "running" | "background" | "ended" | "failed" | "unknown";
  /** The size of each saved copy in bytes, by its number, or undefined when nothing was saved. */
  saved?: Record<number, number>;
  /** Why a command was not changed while saving was on. */
  why?: string;
}

export interface Saving {
  state: "off" | "on" | "stopping";
  /** Why it could not be turned on. */
  problem?: string;
  /** The settings file that is changed. */
  file: string;
  /** What is written there. */
  setting: string;
  /** False when Git would add that file to a commit. */
  ignored: boolean;
}

export interface Message {
  project: string;
  saving: Saving;
  /** New and changed commands. */
  commands: LiveCommand[];
}

/** The wrapper stops saving a step after this many bytes. */
export const MAX_SAVED = 1_000_000;
