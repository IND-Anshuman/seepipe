// Makes the npm package in the folder package/: npm run package
// It is a folder of its own, so that nothing from the repository gets into it by accident.
import { cpSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { build } from "vite";
import { licences } from "./pages.ts";

const root = new URL("../", import.meta.url), out = new URL("package/", root), own = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
rmSync(out, { recursive: true, force: true });
await build({ configFile: "vite.live.config.ts", logLevel: "warn" });
renameSync(new URL("dist/page/live.html", out), new URL("dist/page/index.html", out));
// The program itself, with everything in one file. Node does not read TypeScript in installed packages.
await build({
  configFile: false,
  logLevel: "warn",
  publicDir: false,
  build: { ssr: "src/live/cli.ts", outDir: "package/dist", emptyOutDir: false, target: "node22", minify: false, rolldownOptions: { output: { entryFileNames: "seepipe.js", banner: "#!/usr/bin/env node" } } },
  ssr: { noExternal: true },
});
// Bash does not read Windows line breaks.
writeFileSync(new URL("dist/wrapper.sh", out), readFileSync(new URL("src/live/wrapper.sh", root), "utf8").replaceAll("\r\n", "\n"));
for (const name of ["LICENSE", "NOTICE"]) cpSync(new URL(name, root), new URL(name, out));
writeFileSync(new URL("licences.txt", out), licences());
cpSync(new URL("docs/npm.md", root), new URL("README.md", out));
writeFileSync(
  new URL("package.json", out),
  JSON.stringify(
    {
      name: own.name,
      version: own.version,
      description: "See what every step of your AI agent's shell commands does, while it works.",
      keywords: ["shell", "pipeline", "bash", "claude-code", "ai-agent", "debugging"],
      license: own.license,
      repository: { type: "git", url: "git+https://github.com/IND-Anshuman/seepipe.git" },
      homepage: "https://ind-anshuman.github.io/seepipe/",
      bugs: "https://github.com/IND-Anshuman/seepipe/issues",
      type: "module",
      bin: { seepipe: "dist/seepipe.js" },
      files: ["dist", "licences.txt", "NOTICE"],
      engines: { node: ">=22" },
    },
    null,
    2,
  ) + "\n",
);
console.log(`package/ is ready. The program is ${Math.round(statSync(new URL("dist/seepipe.js", out)).size / 1024)} KB.`);
