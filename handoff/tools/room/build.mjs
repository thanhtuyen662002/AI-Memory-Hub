// node handoff/tools/room/build.mjs   (from the repository root)
// ROOM_OUT names another folder, for two people at the same time. look.mjs reads it too.
import { build } from "vite";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
const out = process.env.ROOM_OUT || ".local/room";
await build({
  mode: "finora", configFile: false, publicDir: false, logLevel: "error",
  build: { outDir: out, emptyOutDir: true, assetsInlineLimit: 1e6, cssCodeSplit: false,
    rolldownOptions: { input: "handoff/tools/room/page.jsx", output: { entryFileNames: "app.js", assetFileNames: "app[extname]" } } },
});
copyFileSync("public/hub.svg", out + "/hub.svg");
copyFileSync("public/theme.js", out + "/theme.js");
writeFileSync(out + "/index.html", readFileSync("enterprise/index.html"));
for (const [to, from] of [["inter", "latin"], ["viet", "vietnamese"]])
  copyFileSync("node_modules/@fontsource-variable/inter/files/inter-" + from + "-wght-normal.woff2", out + "/" + to + ".woff2");
