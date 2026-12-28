import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Psh } from "../../engine/psh/psh.mjs";
import { loadBrowserEngine } from "../engine/browser.ts";
import type { Engine } from "../engine/types.ts";
import type { LiveCommand, Saving } from "../live/messages.ts";
import { planOf, type Tapped } from "../live/plan.ts";
import { viewOf } from "../live/view.ts";
import type { Step } from "../parser/types.ts";
import { outlineOf } from "../script/outline.ts";
import { trace } from "../view/trace.ts";
import { visible } from "../view/visible.ts";
import { App } from "./App.tsx";
import { Columns } from "./Columns.tsx";
import { FollowedPath, type Selection } from "./FollowedPath.tsx";
import type { View } from "./session.ts";
import { ThemeChoice } from "./ThemeChoice.tsx";
import { setSaving, useLines, useLive } from "./useLive.ts";
import { WholeCommand } from "./WholeCommand.tsx";

const PAGE = 30;
const STATES: Record<LiveCommand["state"], string> = { running: "● Running", background: "● In the background", ended: "✓ Ended", failed: "✕ Ended with an error", unknown: "" };

interface Tools { parser: Psh; engine: Engine }

export function LiveApp() {
  const { news, lost } = useLive(), [tools, setTools] = useState<Tools>(), [failed, setFailed] = useState<string>();
  /** The command that the person chose. Without one, the newest is on show. */
  const [chosen, setChosen] = useState<string>(), [pasting, setPasting] = useState<string>(), [limit, setLimit] = useState(PAGE);
  useEffect(() => {
    loadBrowserEngine().then(({ parser, createEngine }) => setTools({ parser, engine: createEngine() }), (error) => setFailed(`The shell could not be loaded. Reload the page. (${error})`));
  }, []);

  const commands = news?.commands ?? [], shown = commands.find((c) => c.id === chosen) ?? commands[0];
  if (pasting !== undefined) return <App paste={{ command: pasting, onBack: () => setPasting(undefined) }} />;
  const more = Math.min(PAGE, commands.length - limit);
  return (
    <>
      <header class="top">
        <h1>see<span aria-hidden="true">|</span>pipe</h1>
        <p>See what every step of your agent's commands does, while it works.</p>
        <ThemeChoice />
      </header>
      <main class="live">
        {(lost || failed) && <p class="warning" role="alert">{lost ?? failed}</p>}
        {news && (
          <>
            <SavingBar saving={news.saving} project={news.project} lost={!!lost} />
            <section class="pipelines" aria-label="Commands of the agent">
              <div class="tools">
                <h2>Shell commands</h2>
                {chosen && shown?.id === chosen && <button type="button" onClick={() => setChosen(undefined)}>Follow the newest again</button>}
              </div>
              {!commands.length && <p>Waiting for the first one. seepipe shows the Bash commands that Claude Code runs in <code>{visible(news.project)}</code>.</p>}
              <ol class="commands">
                {commands.slice(0, limit).map((c) => (
                  <li key={c.id}>
                    <button type="button" aria-pressed={c.id === shown?.id} onClick={() => setChosen(c.id)}>
                      <time dateTime={new Date(c.time).toISOString()}>{new Date(c.time).toLocaleTimeString(undefined, { timeStyle: "medium" })}</time>
                      <span>{c.description ? visible(c.description) : "A command"}</span>
                      <code>{visible(c.text.trim().split("\n")[0]!.slice(0, 200))}</code>
                      <span class={c.state === "failed" ? "careful" : undefined}>{STATES[c.state]}</span>
                    </button>
                  </li>
                ))}
              </ol>
              {more > 0 && <button type="button" onClick={() => setLimit(limit + PAGE)}>Show {more} more</button>}
            </section>
            {shown && tools && <Shown key={shown.id} command={shown} saving={news.saving} tools={tools} onPaste={() => setPasting(shown.text)} />}
          </>
        )}
      </main>
      <footer>
        <p>seepipe never starts, stops or approves a command, and sends nothing to the internet.</p>
      </footer>
    </>
  );
}

/** Whether the lines are saved, and the question before it. */
function SavingBar({ saving, project, lost }: { saving: Saving; project: string; lost: boolean }) {
  const [asking, setAsking] = useState(false), title = useRef<HTMLHeadingElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (asking) title.current?.focus(); }, [asking]);
  const cancel = () => (setAsking(false), setTimeout(() => button.current?.focus()));
  return (
    <section class="saving" aria-label="Saving">
      <p>
        <strong role="status">{saving.state === "on" ? "Saving the lines between the steps." : saving.state === "stopping" ? "Turning off. This takes 5 seconds…" : "Only watching. The lines between the steps are not saved."}</strong>{" "}
        {saving.state === "off" && !asking && <button ref={button} type="button" disabled={lost} onClick={() => setAsking(true)}>Save the lines…</button>}
        {saving.state === "on" && <button type="button" disabled={lost} onClick={() => void setSaving(false)}>Stop saving</button>}
      </p>
      {saving.problem && <p class="careful" role="alert">{saving.problem}</p>}
      {asking && saving.state === "off" && (
        <div class="question">
          <h2 ref={title} tabIndex={-1}>Save the lines between the steps?</h2>
          <p>seepipe will add <code>tee</code> between the steps of the commands that your agent runs in this project, to save a copy of the lines.</p>
          <ul>
            <li>Claude Code checks a command <strong>before</strong> this is added, so its permission check does not see it.</li>
            <li>The copies can contain <strong>passwords or private data</strong>. They stay on this computer, and are deleted when you close seepipe.</li>
            <li>Each command takes a little longer, up to about half a second on Windows.</li>
          </ul>
          <p>This is written to <code>{visible(saving.file)}</code>, and removed again when you stop:</p>
          <pre><code>{saving.setting}</code></pre>
          {!saving.ignored && <p class="careful">Git does not ignore this file in {visible(project)}. Do not commit it while seepipe is saving.</p>}
          <p><button type="button" onClick={() => (setAsking(false), void setSaving(true))}>Yes, save the lines</button> <button type="button" onClick={cancel}>No</button></p>
        </div>
      )}
    </section>
  );
}

const WHY: Record<string, string> = {
  "left alone": "Nothing was saved for this command. It would notice the added programs, or it handles a password, so seepipe did not touch it.",
  unclear: "Nothing was saved for this command, because seepipe could not read it with certainty.",
};

/** One command, with every part of it. */
function Shown({ command, saving, tools, onPaste }: { command: LiveCommand; saving: Saving; tools: Tools; onPaste(): void }) {
  const { parser } = tools, { pipelines } = useMemo(() => planOf(parser, command.text), [parser, command.text]), copies = useLines(command);
  const nodes = useMemo(() => outlineOf(parser, command.text), [parser, command.text]);
  const columns = (index: number, steps: (Step | undefined)[]) => {
    const pipeline = pipelines[index];
    return copies && pipeline ? <Lines tools={tools} pipeline={pipeline} steps={steps} copies={copies} state={command.state} /> : undefined;
  };
  return (
    <section class="shown" aria-label="The command on show">
      <h2>{command.description ? visible(command.description) : "A command"}</h2>
      <details open={command.text.split("\n").length < 8}>
        <summary>The whole command</summary>
        <pre class="whole"><code>{command.text}</code></pre>
      </details>
      {nodes ? <WholeCommand parser={parser} nodes={nodes} columns={columns} /> : <p>seepipe cannot read this command, so it shows only its text.</p>}
      {command.why && <p class="note">{WHY[command.why]}</p>}
      {pipelines.length > 0 && !copies && (
        <p class="note">
          {!command.saved && !command.why && saving.state === "on" && command.state !== "running" && "No lines were saved for this command. "}
          <button type="button" onClick={onPaste}>Paste its text yourself</button>
        </p>
      )}
    </section>
  );
}

function Lines({ tools: { parser, engine }, pipeline, steps, copies, state }: { tools: Tools; pipeline: Tapped; steps: (Step | undefined)[]; copies: ReadonlyMap<number, Uint8Array>; state: LiveCommand["state"] }) {
  const [view, setView] = useState<View>(), [selection, setSelection] = useState<Selection>();
  useEffect(() => {
    let old = false;
    void viewOf(engine, parser, pipeline, (n) => copies.get(n), state, steps).then((v) => old || setView(v));
    return () => void (old = true);
  }, [engine, parser, pipeline, copies, state]); // the steps are those of the pipeline
  useEffect(() => {
    const clear = (e: KeyboardEvent) => e.key === "Escape" && setSelection(undefined);
    addEventListener("keydown", clear);
    return () => removeEventListener("keydown", clear);
  }, []);
  const path = useMemo(() => view && selection && trace(view.columns.slice(1).map((c) => c.links), selection.column, selection.line), [view, selection]);
  if (!view) return <p>Reading the lines…</p>;
  return (
    <>
      {view.columns.some((c) => c.links) && <FollowedPath columns={view.columns} path={path} selection={selection} linking={false} onClear={() => setSelection(undefined)} />}
      <Columns view={view} steps={view.columns.map((c) => c.step!)} skipped={NONE} path={path} selection={selection} found={undefined} wanted="" onSelect={setSelection} />
    </>
  );
}
const NONE: ReadonlySet<number> = new Set();
