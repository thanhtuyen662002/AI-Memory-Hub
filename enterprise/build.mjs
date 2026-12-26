import { build } from "esbuild";
import { build as vite } from "vite";
import { resolve } from "node:path";
import { mkdirSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const out = process.env.HUB_OUT || ".local/enterprise";
mkdirSync(out + "/public", { recursive: true });
await build({
  entryPoints: ["enterprise/start.mjs"],
  format: "esm",
  bundle: true,
  platform: "node",
  target: "node24",
  plugins: [
    {
      name: "web-only",
      setup(b) {
        b.onResolve(
          { filter: /^\.\/(ingest|hook|settings|runner|member|picker|desk|share)\.mjs$/ },
          (args) =>
            /[\\/]agent[\\/](hub|hybrid)\.mjs$/.test(args.importer)
              ? { path: resolve("enterprise/desktop-disabled.mjs") }
              : null,
        );
      },
    },
  ],
  outfile: out + "/server.mjs",
});
// The engine is a service of its own. A second one must not start in here.
if (/class Engine\b|class Desk\b/.test(readFileSync(out + "/server.mjs", "utf8"))) throw Error("The website holds the engine");
await build({
  entryPoints: ["server/engine.mjs"],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node24",
  outfile: out + "/engine.mjs",
});
await build({
  entryPoints: ["agent/embedding.mjs"],
  bundle: true,
  format: "esm",
  platform: "node",
  external: ["onnxruntime-node"],
  target: "node24",
  outfile: out + "/embedding.mjs",
});
await build({
  entryPoints:["agent/document-worker.mjs"],format:"esm",bundle:true,platform:"node",target:"node24",
  banner:{js:'import {createRequire as makeRequire} from "node:module";const require=makeRequire(import.meta.url);'},
  outfile:out+"/document-worker.mjs"
});
const helper = ".local/Finora-Codex.exe";
const helperHash = existsSync(helper) ? createHash("sha256").update(readFileSync(helper)).digest("hex") : "";
await vite({
  mode: "finora",
  define: { "import.meta.env.VITE_CODEX_SHA256": JSON.stringify(helperHash) },
  configFile: false,
  publicDir: false,
  logLevel: "error",
  build: {
    outDir: out + "/public",
    emptyOutDir: true,
    // The server knows a fixed list of files, so the icons travel in the script.
    assetsInlineLimit: 1000000,
    cssCodeSplit: false,
    rolldownOptions: {
      input: "enterprise/app.jsx",
      output: { entryFileNames: "app.js", assetFileNames: "app[extname]" },
    },
  },
});
if (helperHash) copyFileSync(helper, out + "/public/Finora-Codex.exe");
copyFileSync("public/hub.svg", out + "/public/hub.svg");
copyFileSync("public/theme.js", out + "/public/theme.js");
for (const [to, from] of [
  ["inter", "latin"],
  ["viet", "vietnamese"],
])
  copyFileSync(
    "node_modules/@fontsource-variable/inter/files/inter-" +
      from +
      "-wght-normal.woff2",
    out + "/public/" + to + ".woff2",
  );
// The page brings its first two scripts along, so it shows something before
// any other file is there.
const page = readFileSync("enterprise/index.html", "utf8")
  .replace("THEME", () => readFileSync("public/theme.js", "utf8"))
  .replace("BRING", () => readFileSync("enterprise/bring.js", "utf8"))
  // The browser reads line ends this way before it checks what the scripts are.
  .replaceAll("\r\n", "\n")
  // A file is asked for by what is in it, so the browser keeps it until it changes.
  .replace(/"\/(app\.js|app\.css|hub\.svg)"/g, (_, file) => '"/' + file + "?v=" + createHash("sha256").update(readFileSync(out + "/public/" + file)).digest("hex").slice(0, 24) + '"');
// The page knows its own release by this id and asks to reload after a newer one.
writeFileSync(out + "/public/index.html", page.replace("BUILD", createHash("sha256").update(page).digest("hex").slice(0, 12)));
