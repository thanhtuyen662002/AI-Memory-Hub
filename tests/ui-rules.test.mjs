// The look has one source: src/theme.css for colours, src/ui.tsx for controls.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (dir, ext) =>
  readdirSync(new URL("../" + dir, import.meta.url))
    .filter((f) => ext.test(f))
    .map((f) => [dir + "/" + f, readFileSync(new URL("../" + dir + "/" + f, import.meta.url), "utf8")]);
const styles = [...read("src", /\.css$/), ...read("enterprise", /\.css$/)];
const pages = [...read("src", /\.tsx$/), ...read("enterprise", /\.jsx$/)];
// Comments may talk about anything.
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const lines = (file, text, bad) =>
  code(text)
    .split("\n")
    .flatMap((l, i) => (bad.test(l) ? [file + ": " + l.trim().slice(0, 90)] : []));

test("colours come from the theme only", () => {
  const found = [
    ...styles.filter(([f]) => !f.endsWith("/theme.css")).flatMap(([f, t]) => lines(f, t, /#[0-9a-f]{3,8}\b(?![^{]*\{)|\b(?:rgb|hsl)a?\(/i)),
    ...pages.flatMap(([f, t]) => lines(f, t, /["'`(\s]#[0-9a-f]{6}\b|\brgba?\(/i)),
  ];
  assert.deepEqual(found, []);
});

test("every colour exists in both themes and every variable is defined", () => {
  const theme = code(readFileSync(new URL("../src/theme.css", import.meta.url), "utf8"));
  const blocks = [...theme.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, name, body]) => ({
    name: name.trim(),
    names: new Set([...body.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1])),
  }));
  const dark = blocks.filter((b) => /dark/.test(b.name) && b.names.size > 5),
    light = blocks.filter((b) => !/dark/.test(b.name) && b.names.size > 5);
  assert.ok(dark.length && light.length);
  const base = new Set(light.flatMap((b) => [...b.names]));
  for (const b of dark) assert.deepEqual([...b.names].filter((n) => !base.has(n)), [], b.name);
  const set = new Set(blocks.flatMap((b) => [...b.names]));
  for (const [, t] of [...styles, ...pages]) for (const m of t.matchAll(/["']?(--[\w-]+)["']?\s*(?::|,\s*clamp)/g)) set.add(m[1]);
  const unknown = styles.flatMap(([f, t]) =>
    [...code(t).matchAll(/var\((--[\w-]+)\s*(,)?/g)].filter((m) => !m[2] && !set.has(m[1])).map((m) => f + " " + m[1]),
  );
  assert.deepEqual([...new Set(unknown)], []);
});

test("no control of the browser shows through", () => {
  const bad = /<(?:select|details|summary|progress|meter|dialog)\b|type="(?:checkbox|radio|range|date)"|\b(?:window\.)?(?:confirm|alert|prompt)\(|<[a-z][a-z0-9]*\s[^>]*\btitle=/;
  assert.deepEqual(pages.filter(([f]) => !f.endsWith("/ui.tsx")).flatMap(([f, t]) => lines(f, t, bad)), []);
});
