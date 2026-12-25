// The small pages of a PC look like the Hub itself, in light and in dark.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dark, dress, light } from "../agent/look.mjs";

const read = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const values = (css) => Object.fromEntries([...css.matchAll(/(--[\w-]+): ([^;]+);/g)].map((m) => m.slice(1)));
test("the small pages use the colours and sizes of the Hub", () => {
  const theme = read("src/theme.css"),
    part = (selector) => values(theme.slice(theme.indexOf(selector)).split("\n}")[0]);
  const day = part(":root {"),
    night = part(':root[data-theme="dark"] {');
  for (const [mine, theirs] of [[values(light), day], [values(dark), night]])
    for (const [name, value] of Object.entries(mine)) assert.equal(value, theirs[name], name);
  // What changes in the dark there also changes here.
  for (const name of Object.keys(values(light))) assert.equal(name in values(dark), name in night, name);
});
test("the page after the sign-in with ChatGPT has them too", () => {
  // The helper is a program of its own, so it carries a few values with it.
  const css = read("windows/codex/bridge.go").match(/<style nonce="%s">([^]*?)<\/style>/)[1],
    part = (from) => Object.fromEntries([...css.slice(css.indexOf(from)).split("}")[0].matchAll(/(--[\w-]+):([^;}]+)/g)].map((m) => m.slice(1)));
  for (const [mine, theirs] of [[part(":root{color-scheme"), values(light)], [part("dark){:root{"), values(dark)]]) {
    assert.deepEqual(Object.keys(mine), ["--bg", "--card", "--line", "--text", "--muted"]);
    for (const [name, value] of Object.entries(mine)) assert.equal(value, theirs[name === "--card" ? "--surface" : name], name);
  }
});
test("the small pages and the icons carry the logo of the Hub", () => {
  const shapes = (text) => [...text.matchAll(/ d="([^"]+)"| offset="1" stop-color="([^"]+)"/g)].map((m) => m[1] || m[2]);
  const logo = shapes(read("public/hub.svg"));
  assert.ok(logo.length > 3);
  assert.deepEqual(shapes(dress("<html><main>")), logo);
  // node ops/icon.mjs draws these again. The mark says from which logo.
  assert.equal(read("windows/hub.ico.txt").trim(), createHash("sha256").update(read("public/hub.svg")).digest("hex"));
});
test("they only use values that exist, and follow the choice made in the Hub", () => {
  const known = { ...values(light), "--h": "" };
  for (const file of ["agent/finora.html", "agent/first.html"]) {
    const html = read(file),
      page = dress(html, "a=b; hub-theme=dark; c=d");
    assert.match(page, /<html data-theme="dark" lang="vi">/);
    assert.match(dress(html, "hub-theme=light"), /<html data-theme="light" /);
    for (const cookie of [undefined, "", "hub-theme=blue", "my-hub-theme=dark"])
      assert.match(dress(html, cookie), /<html lang="vi">/);
    for (const [, name] of page.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(name in known, file + " " + name);
    // Own colours would stay light in the dark.
    assert.ok(!/#[0-9a-f]{3,8}\b(?=[;\s,)])/i.test(html.match(/<style>[^]*<\/style>/)[0]), file);
    // Nothing is loaded, and the only script is the one with the key of this answer.
    assert.ok(!/\s(?:src|href|on\w+)=/.test(page.replace(/<script[^]*/, "")), file);
    assert.equal(page.match(/<script/g).length, 1);
  }
});
