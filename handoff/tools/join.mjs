// node handoff/tools/join.mjs out.png a.png b.png …: pictures side by side.
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
const [out, ...list] = process.argv.slice(2);
const b = await chromium.launch({ channel: "msedge" });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.setContent('<body style="margin:0;display:inline-flex;gap:10px;background:#888;align-items:flex-start">' + list.map((f) => `<img src="data:image/png;base64,${readFileSync(f).toString("base64")}">`).join(""));
await p.locator("body").screenshot({ path: out });
await b.close();
