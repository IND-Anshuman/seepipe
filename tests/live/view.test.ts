import { afterAll, describe, expect, test } from "vitest";
import { planOf } from "../../src/live/plan.ts";
import { viewOf } from "../../src/live/view.ts";
import { MAX_SAVED } from "../../src/live/messages.ts";
import { outlineOf, stepOf, type Pipe } from "../../src/script/outline.ts";
import { trace } from "../../src/view/trace.ts";
import { bytes, parser, startEngine } from "../helpers.ts";

const engine = await startEngine();
afterAll(() => engine.close());
/** `copies` are the saved lines, by their number. */
const look = (command: string, copies: Record<number, string>, state: "ended" | "running" | "background" = "ended", which = 0) =>
  viewOf(engine, parser, planOf(parser, command).pipelines[which]!, (n) => (copies[n] === undefined ? undefined : bytes(copies[n])), state);
const marks = async (...args: Parameters<typeof look>) => (await look(...args)).columns.map((c) => c.origin!.mark);
const notes = async (...args: Parameters<typeof look>) => (await look(...args)).columns.map((c) => c.origin!.note);

describe("what is real, and what is not", () => {
  test("saved lines are real, and the last step is calculated from them", async () => {
    const { columns } = await look("git log | sort | uniq -c", { 1: "b\na\nb\n", 2: "a\nb\nb\n" });
    expect(columns.map((c) => [c.title, c.origin!.mark, c.lines])).toEqual([
      ["git log", "real", ["b", "a", "b"]],
      ["sort", "real", ["a", "b", "b"]],
      ["uniq -c", "calculated", ["      1 a", "      2 b"]],
    ]);
  });
  test("a line can be followed through all of it", async () => {
    const { columns } = await look("git log | sort | uniq -c", { 1: "b\na\nb\n", 2: "a\nb\nb\n" });
    expect(trace(columns.slice(1).map((c) => c.links), 2, 1)).toEqual([[0, 2], [1, 2], [1]]);
  });
  test("lines are not followed when the real result is another one than ours", async () => {
    // Such as a computer that sorts in another order.
    const { columns } = await look("cat x | sort | head -1", { 1: "b\nA\na\n", 2: "a\nA\nb\n" });
    expect(columns[1]).toMatchObject({ lines: ["a", "A", "b"], origin: { mark: "real" } });
    expect(columns[1]!.links).toBeUndefined();
    expect(columns[1]!.origin!.note).toMatch(/not the same/);
    expect(columns[2]).toMatchObject({ lines: ["a"], origin: { mark: "calculated" } });
  });
  test("a last step that needs this computer is not shown, and never guessed", async () => {
    for (const last of ["python3 x.py", "xargs rm", "grep -f words.txt", "tee out.txt", "while read x; do echo $x; done", "head -$n", "sed -i s/a/b/ f"]) {
      const { columns } = await look(`ls | ${last}`, { 1: "a\n" });
      expect(columns[1]).toMatchObject({ origin: { mark: "none" }, lines: [] });
      expect(columns[1]!.origin!.note).toBeTruthy();
    }
  });
  test("a loop runs a pipeline several times, so its last step is not calculated", async () => {
    expect(await marks("for f in *; do cat $f | head -1; done", { 1: "a\nb\nc\nd\n" })).toEqual(["real", "none"]);
    expect(await marks("f() { cat x | head -1; }; f; f", { 1: "a\nb\n" })).toEqual(["real", "none"]);
    expect((await look("for f in *; do cat $f | sort | head -1; done", { 1: "b\na\n", 2: "a\nb\n" })).columns[1]!.links).toBeUndefined();
  });
  test("nothing is calculated from lines that were cut off", async () => {
    const { columns } = await look("cat x | sort | wc -l", { 1: "a\n".repeat(10), 2: "a\n".repeat(MAX_SAVED / 2) });
    expect(columns.map((c) => c.origin!.mark)).toEqual(["real", "real", "none"]);
    expect(columns[1]!.origin!.note).toMatch(/first 1 MB/);
    expect(columns[1]!.links).toBeUndefined();
  });
  test("while the command runs, the last step waits", async () => {
    expect(await marks("a | sort | uniq", { 1: "x\n" }, "running")).toEqual(["real", "none", "none"]);
    expect((await notes("a | sort | uniq", { 1: "x\n" }, "running"))[2]).toMatch(/when the command has ended/);
    expect((await notes("a | sort | uniq", { 1: "x\n", 2: "x\n" }, "background"))[2]).toMatch(/background/);
  });
  test("a pipeline that never ran says so", async () => {
    expect(await notes("false && a | sort", {})).toEqual([expect.stringMatching(/did not run/), expect.stringMatching(/did not run/)]);
  });
  test("a last step with an error is not shown as a result", async () => {
    expect(await marks("ls | grep '['", { 1: "a\n" })).toEqual(["real", "none"]);
  });
  test("no match is a real answer", async () => {
    expect((await look("ls | grep zzz", { 1: "a\n" })).columns[1]).toMatchObject({ origin: { mark: "calculated" }, lines: [] });
  });
  test("a function of the command is never run as the program with its name", async () => {
    const command = "grep() { cat; }; echo a | grep x", pipe = outlineOf(parser, command)!.find((n): n is Pipe => n.kind === "pipeline")!;
    const steps = pipe.steps.map((s) => (s.kind === "simple" ? stepOf(parser, s) : undefined));
    const { columns } = await viewOf(engine, parser, planOf(parser, command).pipelines[0]!, (n) => (n === 1 ? bytes("a\n") : undefined), "ended", steps);
    expect(columns.at(-1)!.origin).toEqual({ mark: "none", note: expect.stringContaining("function") });
  });
});
