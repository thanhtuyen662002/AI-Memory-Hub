// Draws public/hub.svg into the icons that cannot be an SVG: the Windows programs
// and the extension. Run it once after the logo has changed: node ops/icon.mjs
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const svg = readFileSync("public/hub.svg", "utf8"), sizes = [16, 20, 24, 32, 40, 48, 64, 256];
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
async function draw(size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent("<style>*{margin:0}svg{display:block;width:" + size + "px;height:" + size + "px}</style>" + svg);
  return page.screenshot({ omitBackground: true });
}
const images = [];
for (const size of sizes) images.push(await draw(size));
writeFileSync("extension/icon.png", await draw(128));
await browser.close();
// An icon file: a list with size and place of each picture, then the pictures.
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let at = head.length;
sizes.forEach((size, i) => {
  const o = 6 + 16 * i;
  head[o] = head[o + 1] = size % 256;
  head.writeUInt16LE(1, o + 4);
  head.writeUInt16LE(32, o + 6);
  head.writeUInt32LE(images[i].length, o + 8);
  head.writeUInt32LE(at, o + 12);
  at += images[i].length;
});
writeFileSync("windows/hub.ico", Buffer.concat([head, ...images]));
// Tells a test from which logo they were drawn.
writeFileSync("windows/hub.ico.txt", createHash("sha256").update(svg.replaceAll("\r\n", "\n")).digest("hex") + "\n");
