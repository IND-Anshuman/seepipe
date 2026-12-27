import { useMemo, useRef, useState } from "preact/hooks";
import type { Label } from "../script/find.ts";
import type { Command, OpenedLog } from "../sessions/open.ts";

const PAGE = 50;
type Filter = "all" | "ready" | "needs-text";
const COUNTED: [Label, (n: number) => string][] = [
  ["ready", (n) => `✓ ${n} ready`],
  ["needs-text", (n) => `✎ ${n} need${n === 1 ? "s" : ""} text`],
  ["cannot-run", (n) => `✕ ${n} cannot run here`],
];
const number = (n: number) => n.toLocaleString("en");
const plural = (n: number, one: string, more = `${one}s`) => `${number(n)} ${n === 1 ? one : more}`;

const SHOWN = 3;
/** The first pipelines, or else the first line. All of the command is shown when it is opened. */
function short({ command, pipelines }: Command): string {
  const cut = (text: string) => {
    const line = text.trim().split("\n")[0]!.slice(0, 160);
    return line === text.trim() ? line : `${line.trimEnd()} …`;
  };
  if (!pipelines.length) return cut(command);
  return [...pipelines.slice(0, SHOWN).map(cut), ...(pipelines.length > SHOWN ? [`and ${number(pipelines.length - SHOWN)} more`] : [])].join("\n");
}

interface Props {
  log: OpenedLog & { name: string };
  /** The list stays where it was while one of its commands is open. */
  hidden: boolean;
  onOpen(index: number): void;
  onClose(): void;
}

export function LogView({ log, hidden, onOpen, onClose }: Props) {
  const [filter, setFilter] = useState<Filter>("all"), [limit, setLimit] = useState(PAGE);
  const lists = useMemo(() => {
    const all = log.commands.map((command, index) => ({ command, index })), having = (label: Label) => all.filter(({ command }) => command.counts[label]);
    return { all, ready: having("ready"), "needs-text": having("needs-text") };
  }, [log]);
  const list = lists[filter], more = Math.min(PAGE, list.length - limit);
  const option = (value: Filter, text: string) => (
    <label><input type="radio" name="filter" checked={filter === value} onChange={() => (setFilter(value), setLimit(PAGE))} /> {text} ({number(lists[value].length)})</label>
  );
  return (
    <section class="pipelines log" aria-label="Commands in this log" hidden={hidden}>
      <h2 tabIndex={-1} data-log-title>{plural(log.commands.length, "shell command")} in {log.name}</h2>
      <p>
        The newest comes first. None of them runs before you choose it.
        {log.powerShell > 0 && ` ${plural(log.powerShell, "PowerShell command is", "PowerShell commands are")} left out.`}
        {log.damaged > 0 && ` ${plural(log.damaged, "damaged line was", "damaged lines were")} skipped.`}
      </p>
      <div class="tools">
        <fieldset><legend class="hidden">Show</legend>{option("all", "All")}{option("ready", "Ready")}{option("needs-text", "Needs text")}</fieldset>
        <button type="button" onClick={onClose}>Close the log</button>
      </div>
      {!list.length && <p>No command has a pipeline like this.</p>}
      <ol>
        {list.slice(0, limit).map(({ command, index }) => (
          <li key={index}>
            <p class="place">{command.time && <time dateTime={command.time}>{when(command)}</time>}</p>
            {command.description && <p class="said">{command.description}</p>}
            <pre><code>{short(command)}</code></pre>
            <p class="label">{COUNTED.filter(([label]) => command.counts[label]).map(([label, say]) => say(command.counts[label])).join(", ") || "No pipeline"}</p>
            {Object.values(command.counts).some((n) => n) && <button type="button" data-log={index} onClick={() => onOpen(index)}>See its pipelines</button>}
          </li>
        ))}
      </ol>
      {more > 0 && <button type="button" onClick={() => setLimit(limit + PAGE)}>Show {more} more</button>}
    </section>
  );
}

export const when = ({ time }: Command) => (time ? new Date(time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "");

interface OpenerProps {
  /** From 0 to 1 while a log is being read. */
  progress: number | undefined;
  error: string | undefined;
  another: boolean;
  onFile(file: File): void;
}

export function LogOpener({ progress, error, another, onFile }: OpenerProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div class="opener">
      <p>
        <button type="button" data-open-log disabled={progress !== undefined} onClick={() => input.current!.click()}>Open {another ? "another" : "a Claude Code"} log</button>{" "}
        {progress === undefined ? <>seepipe reads it in your browser. It is never uploaded or saved. Logs are in the folder <code>.claude/projects</code>, in your home folder.</> : <label>Reading the log… <progress value={progress} /></label>}
      </p>
      <input ref={input} type="file" accept=".jsonl" hidden onChange={(e) => {
        const [file] = e.currentTarget.files!;
        e.currentTarget.value = ""; // so that the same file can be chosen again
        if (file) onFile(file);
      }} />
      {error && <p class="bad" role="alert">{error}</p>}
    </div>
  );
}
