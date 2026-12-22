// Build the page of a local Hub for these scripts: node handoff/tools/pc/build.mjs, then e.g. node handoff/tools/pc/home1.mjs
import { need, R } from "./base.mjs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const { build } = await import(pathToFileURL(join(R, "node_modules/vite/dist/node/index.js")).href);
await build({
  configFile: false,
  root: R,
  logLevel: "error",
  build: { target: "es2022", outDir: join(R, ".local/pc/dist"), emptyOutDir: true },
});
console.log("built");
