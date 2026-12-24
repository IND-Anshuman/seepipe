import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import lock from "../engine/psh.lock.json" with { type: "json" };

const engine = new URL("../engine/", import.meta.url);

test("the engine files are exactly the ones that were built", () => {
  const built = readdirSync(new URL("psh/", engine)).filter((f) => f !== "psh.d.mts"); // our own types
  const hash = (file: string) => createHash("sha256").update(readFileSync(new URL(`psh/${file}`, engine))).digest("hex");
  expect(Object.fromEntries(built.map((f) => [f, hash(f)]))).toEqual(lock.sha256);
});
test("the build recipe uses the same commit", () =>
  expect(readFileSync(new URL("Dockerfile", engine), "utf8")).toContain(`COMMIT=${lock.commit}`));
