// Runs one job. The page ends this Worker if the job does not stop.
import { runStep, runWhole } from "./engine.mjs";
import { findLinks } from "./links.mjs";
const LIMIT = 1024 * 1024;

onmessage = async ({ data: { module, job, command, stdin, output, files } }) => {
  try {
    if (job === "step") {
      let size = 0;
      const onStdout = (chunk) => {
        if (size >= LIMIT) return;
        size += chunk.length;
        postMessage({ chunk: chunk.slice() }); // sent at once, so a killed step keeps its output
        if (size >= LIMIT) postMessage({ full: true });
      };
      const { stderr, code, missing } = await runStep(module, command, { stdin, files, onStdout });
      postMessage({ done: { stderr, code, missing } });
    } else if (job === "whole") {
      const { stdout, codes } = await runWhole(module, command, { files });
      postMessage({ done: { stdout, codes } });
    } else {
      const runLine = async (line) => (await runStep(module, command, { stdin: line })).stdout;
      postMessage({ done: { from: await findLinks(command, stdin, output, runLine) } });
    }
  } catch (e) {
    postMessage({ done: { error: String(e) } });
  }
};
