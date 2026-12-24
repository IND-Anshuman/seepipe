import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/**
 * What the finished page may load: only its own files. Text from a command can then never run as a script,
 * and the page cannot send sample data anywhere. `wasm-unsafe-eval` allows WebAssembly, not eval().
 */
const POLICY =
  "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'";

const contentSecurityPolicy: Plugin = {
  name: "content-security-policy",
  apply: "build", // Vite's development server needs inline scripts
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: POLICY }, injectTo: "head-prepend" }],
};

export default defineConfig({
  base: "./", // works in any folder, such as github.io/seepipe/
  plugins: [contentSecurityPolicy],
  // Every browser that seepipe supports can preload modules, so Vite does not have to add code for it.
  build: { target: "es2023", assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  worker: { format: "es" },
  test: { include: ["tests/**/*.test.ts"] },
});
