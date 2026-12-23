import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { transformSync } from "esbuild";

const { topics } = await import("data:text/javascript," + encodeURIComponent(transformSync(readFileSync("src/guide-words.ts", "utf8"), { loader: "ts" }).code));
const pages = ["src", "enterprise", "agent"].flatMap((d) => readdirSync(d).filter((f) => /\.(?:tsx?|jsx|mjs)$/.test(f) && f !== "guide-words.ts").map((f) => readFileSync(d + "/" + f, "utf8"))).join("\n");

test("the guide names only what is on the screens", () => {
  const names = new Set(topics.flatMap((t) => [...[t.steps, t.tips].flat().join("\n").matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1])));
  assert(names.size > 40);
  // A name stands alone in the code: between quotes or tags, or on its own line.
  const there = (name) => new RegExp("[\"'`>]\\s*" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*[\"'`<{]|^\\s*" + name + "\\s*$", "m").test(pages);
  assert.deepEqual([...names].filter((n) => !there(n)), []);
});
test("each topic says something, once, and leads to a section that exists", () => {
  assert.equal(new Set(topics.map((t) => t.id)).size, topics.length);
  for (const t of topics) {
    assert((t.steps || t.tips)?.length, t.id);
    if (t.open) assert(pages.includes('value: "' + t.open.at + '"'), t.id);
  }
});
