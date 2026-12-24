import { readdirSync, readFileSync } from "node:fs";
import { parseExample, type Example } from "../src/examples/format.ts";

const FOLDER = new URL("../examples/", import.meta.url);

export function loadExamples(): (Example & { slug: string })[] {
  return readdirSync(FOLDER).filter((f) => f.endsWith(".md")).sort().map((file) => {
    try {
      return { slug: file.slice(0, -3), ...parseExample(readFileSync(new URL(file, FOLDER), "utf8")) };
    } catch (error) {
      throw new Error(`examples/${file}: ${(error as Error).message}`);
    }
  });
}
