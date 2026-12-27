import { defineConfig } from "vite";
import website from "./vite.config.ts";

/** The page of the npm package. The website does not have it. */
export default defineConfig({
  ...website,
  publicDir: false,
  build: { ...website.build, outDir: "package/dist/page", emptyOutDir: true, rolldownOptions: { input: "live.html" } },
});
