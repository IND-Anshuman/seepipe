import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Psh } from "../../engine/psh/psh.mjs";
import lock from "../../engine/psh.lock.json" with { type: "json" };
import { loadBrowserEngine } from "../engine/browser.ts";
import { parsePipeline } from "../parser/parse.ts";
import type { Span, Step } from "../parser/types.ts";
import { openLog, type OpenedLog } from "../sessions/open.ts";
import { readLink, type Shared } from "../share/link.ts";
import { findPipelines, MAX_SCRIPT, type Pipeline } from "../script/find.ts";
import { inputsOf, MAX_FILES } from "../view/inputs.ts";
import { search } from "../view/search.ts";
import { trace } from "../view/trace.ts";
import { Columns } from "./Columns.tsx";
import { CommandBox } from "./CommandBox.tsx";
import { FollowedPath, type Selection } from "./FollowedPath.tsx";
import { LogOpener, LogView, when } from "./LogView.tsx";
import { ChosenPipeline, PipelineList } from "./PipelineList.tsx";
import { examples, samples } from "./samples.ts";
import { countLines, SampleText } from "./SampleText.tsx";
import { REPOSITORY } from "./repository.ts";
import { Session, type View } from "./session.ts";
import { Share } from "./Share.tsx";
import { ThemeChoice } from "./ThemeChoice.tsx";

const FIRST = "cat access.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -5";
/** The key for text that is piped in, in the list of sample texts. No file can have this name. */
const PIPED = "";
/** An example page links to "#example.its-name". Its command comes from here, not from the link, so it may run at once. */
const example = examples.get(/^#example\.([\w-]+)$/.exec(location.hash)?.[1] ?? "");
const start = example ?? { command: FIRST, files: {} };
const fromLink = /^#v\d+\./.test(location.hash);

interface Props {
  /** In the live view: the command of an agent, to paste its text by hand. It never runs before the person presses Run. */
  paste?: { command: string; onBack(): void };
}

export function App({ paste }: Props) {
  const [engine, setEngine] = useState<{ parser: Psh; session: Session }>();
  const [command, setCommand] = useState(paste?.command ?? (fromLink ? "" : start.command));
  const [texts, setTexts] = useState<ReadonlyMap<string, string>>(() => new Map(paste ? [] : [...samples, ...Object.entries(start.files)]));
  /** The pipeline on show, with its results. It stays the same while the user types the next one. */
  const [shown, setShown] = useState<{ source: string; steps: Step[]; skipped: ReadonlySet<number>; view: View }>();
  /** What a share link asked for. It counts until the first run, as long as the command stays the same. */
  const [asked, setAsked] = useState<Shared>();
  const [selection, setSelection] = useState<Selection>();
  const [wanted, setWanted] = useState("");
  const [message, setMessage] = useState("Loading the shell (2 MB)…");
  const [failed, setFailed] = useState(false);
  const textBoxes = useRef<HTMLDivElement>(null);
  const patience = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Goes up when the page turns to something else. Results from before then no longer count. */
  const round = useRef(0);

  const parsed = useMemo(() => engine && parsePipeline(engine.parser, command), [engine, command]);
  const inputs = useMemo(() => (parsed?.ok ? inputsOf(parsed.steps) : undefined), [parsed]);
  // While the command has a mistake, keep showing the text boxes of the last good one.
  const lastNames = useRef<string[]>(fromLink || paste ? [] : ["access.log"]);
  if (inputs) lastNames.current = [...(inputs.stdin ? [PIPED] : []), ...inputs.files];
  const names = lastNames.current;

  /** The pipelines of a script. One pipeline on its own is only listed when the output of its first step can be pasted. */
  const pipelines = useMemo(() => {
    const list = engine && parsed ? findPipelines(engine.parser, command) : [];
    const alone = list.length === 1 && list[0]!.source === command.trim();
    return list[0] && ((!parsed!.ok && !alone) || list[0].paste !== undefined) ? list : undefined;
  }, [engine, command, parsed]);
  /** The script that the pipeline in the command box was chosen from. */
  const [origin, setOrigin] = useState<{ script: string; pipelines: Pipeline[]; index: number }>();
  const chosen = pipelines ? undefined : origin?.pipelines[origin.index];
  // The results of the pipeline before do not belong to this script.
  const view = pipelines && shown?.source !== command ? undefined : shown?.view;
  /** Counts the choices, so that the page can go on after it has drawn the chosen pipeline. */
  const [turn, setTurn] = useState(0);
  const goingTo = useRef<"steps" | "list">("steps");

  function choose(index: number) {
    const list = pipelines!, next = list[index]!.command!, steps = parsePipeline(engine!.parser, next), own = new Map(texts);
    // Text for another pipeline does not belong here, and neither do our own samples.
    own.delete(PIPED);
    round.current++;
    if (steps.ok) for (const name of inputsOf(steps.steps).files) if (own.get(name) === samples.get(name)) own.delete(name);
    setTexts(own);
    setOrigin({ script: command, pipelines: list, index });
    setAsked(undefined);
    setShown(undefined);
    setMessage("");
    setFailed(false);
    setCommand(next);
    goingTo.current = "steps";
    setTurn(turn + 1);
  }
  function backToScript() {
    setCommand(origin!.script);
    setMessage("");
    setFailed(false);
    goingTo.current = "list";
    setTurn(turn + 1);
  }

  /** A log stays in this variable and nowhere else. While there is one, Share asks before it makes a link. */
  const [log, setLog] = useState<OpenedLog & { name: string }>();
  /** The command of the log that is in the command box. Without it, the page shows the list. */
  const [opened, setOpened] = useState<number>();
  const [progress, setProgress] = useState<number>(), [logError, setLogError] = useState<string>(), [dropping, setDropping] = useState(false);
  const listing = log !== undefined && opened === undefined;
  const loading = useRef<ReturnType<typeof loadBrowserEngine>>(undefined);
  /** What gets the focus after the page has changed, because the button that was used is gone. */
  const focusNext = useRef<string>(undefined);
  useEffect(() => {
    if (!focusNext.current) return;
    document.querySelector<HTMLElement>(focusNext.current)?.focus();
    focusNext.current = undefined;
  }, [log, opened]);

  async function openFile(file: File) {
    if (progress !== undefined) return;
    setLogError(undefined);
    setProgress(0);
    try {
      const { parser } = await loading.current!, result = await openLog(file, parser, setProgress);
      if (result.ok) {
        focusNext.current = "[data-log-title]";
        setLog({ ...result.log, name: file.name });
        setOpened(undefined);
      } else setLogError(result.message);
    } catch (error) {
      setLogError(`The log could not be opened. (${(error as Error).message})`);
    }
    setProgress(undefined);
  }
  /** Puts a command in the box, without any text or result from before. */
  function startWith(next: string, own: ReadonlyMap<string, string>) {
    round.current++;
    lastNames.current = [];
    setOrigin(undefined);
    setTexts(own);
    setAsked(undefined);
    setShown(undefined);
    setSelection(undefined);
    setWanted("");
    setMessage("");
    setFailed(false);
    setCommand(next);
  }
  function openCommand(index: number) {
    // Not even our samples: a file in a log only shares its name with them.
    startWith(log!.commands[index]!.command, new Map());
    setOpened(index);
    focusNext.current = "[data-log-back]";
  }
  function backToLog() {
    focusNext.current = `[data-log="${opened}"]`;
    setOpened(undefined);
  }
  function closeLog() {
    startWith(FIRST, samples);
    setLog(undefined);
    setLogError(undefined);
    focusNext.current = "[data-open-log]";
  }
  const openFileNow = useRef(openFile);
  openFileNow.current = openFile;
  useEffect(() => {
    // Only for files. Dropping text into a box works as always.
    const hasFile = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const over = (e: DragEvent) => { if (hasFile(e)) e.preventDefault(), setDropping(true); };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setDropping(false); };
    const drop = (e: DragEvent) => {
      if (!hasFile(e)) return;
      e.preventDefault();
      setDropping(false);
      const [file] = e.dataTransfer!.files;
      if (file) void openFileNow.current(file);
    };
    if (paste) return;
    addEventListener("dragover", over);
    addEventListener("dragleave", leave);
    addEventListener("drop", drop);
    return () => { removeEventListener("dragover", over); removeEventListener("dragleave", leave); removeEventListener("drop", drop); };
  }, []);

  function type(value: string) {
    if (!value.trim()) setOrigin(undefined);
    setCommand(value);
  }
  useEffect(() => {
    if (!turn) return;
    // Runs it, or opens the box for the text that is missing. The button that was used is gone, so the focus needs a new place.
    if (goingTo.current === "steps") runCommand();
    if (document.activeElement === document.body) document.querySelector<HTMLElement>(goingTo.current === "steps" ? "[data-back]" : `[data-pipeline="${origin?.index}"]`)?.focus();
  }, [turn]);

  async function run(source: string, steps: Step[], skipped: ReadonlySet<number>, session = engine!.session, demo = false) {
    const encode = (name: string) => {
      const text = texts.get(name) ?? "";
      // A text file ends with a line break. People rarely paste the last one.
      return new TextEncoder().encode(text && !text.endsWith("\n") ? text + "\n" : text);
    };
    const { files, stdin } = inputsOf(steps);
    // Most runs are over in a moment, so keep the old columns until then. That avoids a flash.
    let latest: View | undefined, waiting = true;
    const now = round.current;
    const show = () => {
      if (now !== round.current) return;
      // On a slow computer even the first step can take longer. An empty page would not help anyone.
      if (latest && (latest.columns.length || latest.phase === "done")) setShown({ source, steps, skipped, view: latest });
    };
    clearTimeout(patience.current);
    patience.current = setTimeout(() => { waiting = false; show(); }, 300);
    setSelection(undefined);
    setFailed(false);
    setMessage("Running…");
    try {
      await session.run({ source, steps, skipped, stdin: stdin ? encode(PIPED) : new Uint8Array(), files: Object.fromEntries(files.map((f) => [f, encode(f)])) }, (v) => {
        if (now !== round.current) return;
        latest = v;
        if (!waiting || v.phase !== "running") show();
        if (v.phase === "done") {
          setMessage(`Finished in ${Math.max(1, Math.round(v.milliseconds))} ms.`);
          if (demo) setSelection({ column: v.columns.length - 1, line: 0 }); // show what clicking a line does
        }
      });
    } catch (error) {
      if (now !== round.current) return;
      setFailed(true);
      setMessage(`The shell stopped working. Press Run to start it again. (${(error as Error).message})`);
    }
  }

  function runCommand() {
    if (!parsed?.ok || !inputs) return;
    if (inputs.files.length > MAX_FILES) return setMessage(`This pipeline reads ${inputs.files.length} files. seepipe can use up to ${MAX_FILES}.`), setFailed(true);
    const empty = names.find((n) => !texts.get(n));
    if (empty !== undefined) {
      setFailed(true);
      setMessage(empty === PIPED ? (chosen?.paste !== undefined ? `Paste the output of ${chosen.paste}, then press Run.` : "Paste the text that goes into the first step.") : `Paste some text for ${empty}.`);
      const box = textBoxes.current?.querySelector<HTMLTextAreaElement>(`textarea[data-name="${CSS.escape(empty)}"]`);
      if (box) box.closest("details")!.open = true;
      box?.focus();
      return;
    }
    void run(command, parsed.steps, new Set(asked?.command === command ? asked.skipped : []));
    setAsked(undefined);
  }

  useEffect(() => {
    // A link can be read without the shell, so its pipeline is there to read while the shell is still loading.
    const reading = (paste ? Promise.resolve(undefined) : readLink(location.hash)).then((link) => {
      if (link?.ok) {
        const { command, texts } = link.shared;
        lastNames.current = Object.keys(texts);
        setAsked(link.shared);
        setCommand(command);
        setTexts(new Map([...samples, ...Object.entries(texts)]));
      } else if (link) {
        setCommand(FIRST);
        setFailed(true);
        setMessage(link.message);
      }
      return link;
    });
    loading.current = loadBrowserEngine();
    loading.current.then(
      async ({ parser, createEngine }) => {
        const session = new Session(createEngine), link = await reading;
        setEngine({ parser, session });
        if (link?.ok) {
          // Never run a command that somebody else wrote. Wait for Run.
          const out = link.shared.skipped.map((i) => i + 1);
          const one = parsePipeline(parser, link.shared.command).ok || !findPipelines(parser, link.shared.command).length;
          setMessage(!one ? "This script came from a link. Choose a pipeline to see its steps." : `This pipeline came from a link. Read it, then press Run.${out.length ? ` Step${out.length > 1 ? "s" : ""} ${out.join(", ")} ${out.length > 1 ? "are" : "is"} left out.` : ""}`);
        } else if (paste) setMessage("");
        else if (!link && !round.current) {
          const first = parsePipeline(parser, start.command);
          if (first.ok) void run(start.command, first.steps, new Set(), session, true);
        }
      },
      (error) => {
        setFailed(true);
        setMessage(`The shell could not be loaded. Check your connection and reload the page. (${error})`);
      },
    );
  }, []);

  useEffect(() => {
    // Another link was opened in this tab. Starting again is the simplest way to be sure nothing old is left.
    if (paste) return;
    const again = () => location.reload();
    addEventListener("hashchange", again);
    return () => removeEventListener("hashchange", again);
  }, []);

  useEffect(() => {
    const clear = (e: KeyboardEvent) => e.key === "Escape" && setSelection(undefined);
    addEventListener("keydown", clear);
    return () => removeEventListener("keydown", clear);
  }, []);

  const path = useMemo(() => view && selection && trace(view.columns.slice(1).map((c) => c.links), selection.column, selection.line), [view, selection]);
  /** What a link would hold now: this pipeline, the texts it reads, and the steps that are left out. */
  const skippedNow = shown?.source === command ? shown.skipped : undefined;
  const content = useMemo<Shared | undefined>(
    () => inputs && {
      command,
      texts: Object.fromEntries(names.map((n) => [n, texts.get(n) ?? ""])),
      skipped: skippedNow ? [...skippedNow].sort((a, b) => a - b) : asked?.command === command ? asked.skipped : [],
    },
    [inputs, command, texts, skippedNow, asked],
  );
  const found = useMemo(() => (view && wanted ? search(view.columns.map((c) => c.lines), wanted) : undefined), [view, wanted]);

  /** The step whose button was just used. That button is replaced, so its successor must get the focus. */
  const used = useRef<{ index: number; skipped: ReadonlySet<number> }>(undefined);
  function skip(index: number) {
    const skipped = new Set(shown!.skipped);
    if (!skipped.delete(index)) skipped.add(index);
    used.current = { index, skipped };
    void run(shown!.source, shown!.steps, skipped);
  }
  useEffect(() => {
    // An update from the run before may still arrive. It has the old button, so it must not count.
    if (!used.current || shown?.skipped !== used.current.skipped) return;
    const button = document.querySelector<HTMLElement>(`button[data-skip="${used.current.index}"]`), moved = document.activeElement !== document.body;
    // The step may not have run yet. Then wait for it, unless the person has gone somewhere else.
    if (!button && !moved) return;
    if (!moved) button!.focus();
    used.current = undefined;
  }, [shown]);

  const tooLong = command.length > MAX_SCRIPT ? { message: "This script is longer than 100,000 characters.", hint: "Paste a shorter part of it.", span: [0, command.length] as Span } : undefined;
  const problem = tooLong ?? (parsed && !parsed.ok && !pipelines ? parsed.problem : undefined);

  const opener = <LogOpener progress={progress} error={logError} another={!!log} onFile={(file) => void openFile(file)} />;

  let answer = "";
  if (found && view) {
    const total = found.counts[0]!, lost = found.lostAt === null ? undefined : view.columns[found.lostAt];
    if (found.counts.every((n) => n === 0)) answer = "It is not in any step.";
    else if (lost) answer = `It disappears in step ${lost.step!.index + 1}, ${lost.step!.command}.`;
    else answer = `It is still there at the end${total ? `: ${countLines(total)} at the start, ${found.counts.at(-1)!.toLocaleString("en")} at the end` : ""}.`;
  }

  return (
    <>
      <header class="top">
        <h1>see<span aria-hidden="true">|</span>pipe</h1>
        <p>Your AI wrote this command. See what every step really does.</p>
        {!paste && <a href="./examples/">Examples</a>}
        <ThemeChoice />
      </header>
      <main data-dropping={dropping || undefined}>
        {log && (
          <LogView log={log} hidden={!listing} onOpen={openCommand} onClose={closeLog} />
        )}
        {log && !listing && (
          <p class="chosen"><button type="button" data-log-back onClick={backToLog}>Back to the log</button> <strong>{log.commands[opened!]!.description ?? "A command"}</strong> {when(log.commands[opened!]!)}</p>
        )}
        {listing && opener}
        {paste && <p class="chosen"><button type="button" onClick={paste.onBack}>Back to the live view</button> Paste the text yourself, then press Run.</p>}
        {!listing && <>
        <CommandBox value={command} onChange={type} onRun={runCommand} problem={problem} ready={!!parsed?.ok} />
        {!paste && ((!log && !pipelines && !chosen) || logError || progress !== undefined) && opener}
        {pipelines && <PipelineList parser={engine!.parser} pipelines={pipelines} onChoose={choose} />}
        {chosen && <ChosenPipeline pipeline={chosen} number={origin!.index + 1} count={origin!.pipelines.length} onBack={backToScript} />}
        {(!pipelines || parsed?.ok) && <div class="texts" ref={textBoxes} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) runCommand(); }}>
          {names.slice(0, MAX_FILES).map((name) => (
            <SampleText key={name} name={name} text={texts.get(name) ?? ""} isSample={samples.get(name) === texts.get(name)} outputOf={chosen?.paste} onChange={(text) => setTexts(new Map(texts).set(name, text))} />
          ))}
          {!paste && <Share content={content} ask={!!log} />}
        </div>}
        <div class="status">
          <p role="status" class={failed ? "bad" : undefined}>{shown && pipelines && !view ? "" : message}</p>
          {view && (
            <p class="search">
              <label for="wanted">Where did it go?</label>
              <input id="wanted" type="search" placeholder="Type some text" value={wanted} onInput={(e) => setWanted(e.currentTarget.value)} />
              <output for="wanted">{answer}</output>
            </p>
          )}
        </div>
        {view?.warning && (
          <p class="warning" role="alert">Running the whole pipeline at once gives a different result from running it step by step. The last column may be wrong.</p>
        )}
        {view && shown && (
          <>
            <FollowedPath columns={view.columns} path={path} selection={selection} linking={view.phase !== "done"} onClear={() => setSelection(undefined)} />
            <Columns view={view} steps={shown.steps} skipped={shown.skipped} path={path} selection={selection} found={found} wanted={wanted} onSelect={setSelection} onSkip={skip} />
          </>
        )}
        </>}
      </main>
      <footer>
        <details>
          <summary>What the signs mean</summary>
          <dl>
            <div><dt>✕ dropped</dt><dd>The next step removes this line.</dd></div>
            <div><dt>~ changed</dt><dd>The step rewrote this line.</dd></div>
            <div><dt>↕ moved</dt><dd>The step put this line in another place.</dd></div>
            <div><dt>⊕ merged</dt><dd>Several lines became this one.</dd></div>
            <div><dt>✓ Same as GNU</dt><dd>Our tests compare this command and its options with the GNU tools of a normal Linux computer.</dd></div>
            <div><dt>◐ Partly tested</dt><dd>The options are compared with GNU, but not this exact pattern or program.</dd></div>
            <div><dt>? Not tested</dt><dd>No test compares this with GNU, so the result may differ on your computer.</dd></div>
            <div><dt>≠ Can differ</dt><dd>We know a case where GNU gives something else. The step says which.</dd></div>
          </dl>
        </details>
        <p>
          Everything runs in your browser. Your text is never uploaded, and no file on your computer is touched. Commands run in{" "}
          <a href="https://github.com/earendil-works/psh">psh</a> {lock.commit.slice(0, 10)} (<a href="./licences.txt">credits and licences</a>), in the C.UTF-8 locale.
          See the <a href={`${REPOSITORY}/blob/main/docs/differences.md`}>known differences from GNU</a>, or the <a href={REPOSITORY}>source code</a>.
        </p>
      </footer>
    </>
  );
}
