// node handoff/tools/room/build.mjs   (from the repository root)
import { build } from "vite";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
await build({
  mode: "finora", configFile: false, publicDir: false, logLevel: "error",
  build: { outDir: ".local/room", emptyOutDir: true, assetsInlineLimit: 1e6, cssCodeSplit: false,
    rolldownOptions: { input: "handoff/tools/room/page.jsx", output: { entryFileNames: "app.js", assetFileNames: "app[extname]" } } },
});
copyFileSync("public/hub.svg", ".local/room/hub.svg");
copyFileSync("public/theme.js", ".local/room/theme.js");
writeFileSync(".local/room/index.html", readFileSync("enterprise/index.html"));
for (const [to, from] of [["inter", "latin"], ["viet", "vietnamese"]])
  copyFileSync("node_modules/@fontsource-variable/inter/files/inter-" + from + "-wght-normal.woff2", ".local/room/" + to + ".woff2");
