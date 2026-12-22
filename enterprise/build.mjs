import { build } from "esbuild";
import { build as vite } from "vite";
import { resolve } from "node:path";
import { mkdirSync, copyFileSync, existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const out = ".local/enterprise";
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
          { filter: /^\.\/(ingest|hook|settings|runner|member|picker)\.mjs$/ },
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
copyFileSync("enterprise/index.html", out + "/public/index.html");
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
