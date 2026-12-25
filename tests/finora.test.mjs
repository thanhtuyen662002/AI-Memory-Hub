import test from "node:test";
import assert from "node:assert/strict";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomBytes, randomUUID } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { saveSession } from "../agent/keep.mjs";
import { digest } from "../enterprise/service.mjs";
import { windows } from "./windows-fixture.mjs";

const only = { skip: process.platform !== "win32" };
const secret = () => randomBytes(32).toString("hex");
// Talks to the pairing page the way a browser does.
function visit(url) {
  const { origin, hash } = new URL(url);
  return {
    key: hash.slice(1),
    html: async (cookie = "") => (await fetch(origin, { headers: { cookie } })).text(),
    async ask(key, op, more, from = origin) {
      const r = await fetch(origin, {
        method: "POST",
        headers: { ...(key && { "X-Link": key }), Origin: from },
        body: JSON.stringify({ op, ...more }),
      });
      return { status: r.status, ...(await r.json()) };
    },
  };
}
const hidden = (html, part) => / hidden/.test(new RegExp("<[^>]*" + part + "[^>]*>").exec(html)[0]);

test("a PC connects after a failed try, and one wrong refusal does not end it", only, async (t) => {
  const w = await windows(),
    { dir, site, seen, session, atSignIn } = w;
  t.after(w.end);
  const first = w.boot(),
    page = visit(await first.next());
  const html = await page.html("hub-theme=dark");
  assert.match(html, /<html data-theme="dark"/);
  assert.ok(html.includes('value="' + join(dir, "Finora") + '"'));
  assert.ok(hidden(html, "notice warn") && hidden(html, 'id="leave"'));

  // Only this page, with its own key, may start.
  const folder = join(dir, "Của tôi"),
    full = join(dir, "đầy");
  assert.equal((await page.ask(secret(), "begin", { folder })).status, 403);
  for (const op of ["begin", "choose", "leave"]) assert.equal((await page.ask(undefined, op, { folder })).status, 403, op + " without a key");
  assert.equal((await page.ask(page.key, "begin", { folder }, "https://example.test")).status, 403);
  assert.equal((await page.ask(page.key, "leave")).status, 403);
  mkdirSync(full);
  writeFileSync(join(full, "a.txt"), "x");
  assert.match((await page.ask(page.key, "begin", { folder: full })).error, /đã có tệp/);
  const begin = async (key) => {
    const { to } = await page.ask(key, "begin", { folder });
    const [, state, challenge, name] = new URL(to).hash.slice("#connect=".length).split(".");
    return { state, challenge, name: decodeURIComponent(name) };
  };
  let turn = await begin(page.key);
  const code = "c".repeat(24);
  for (const [answer, says] of [
    [null, /Kiểm tra mạng.*Bấm Kết nối máy này/],
    [[502, "x"], /Bấm Kết nối máy này để thử lại/],
    [[403, { error: "Lượt cho phép này đã hết hạn hoặc đã sử dụng." }], /hết hạn.*Bấm Kết nối máy này/],
  ]) {
    site.answer = () => answer;
    assert.match((await page.ask(turn.state, "finish", { code })).error, says);
  }
  assert.ok(!existsSync(session) && !existsSync(atSignIn));

  // Back from the web the page only has the key of its own request.
  assert.ok((await page.html()).includes('value="' + folder + '"'));
  turn = await begin(turn.state);
  const known = { id: randomUUID(), sid: randomUUID(), email: "a@example.test", access: secret(), vault: secret() };
  let refusals = 0;
  site.answer = (a) =>
    a.op === "enroll" ? [200, known] : refusals-- > 0 ? [401, { error: "Phiên đã hết hạn." }] : [200, {}];
  const { to } = await page.ask(turn.state, "finish", { code });
  const asked = seen.findLast((a) => a.op === "enroll"),
    name = hostname().slice(0, 48);
  assert.equal(digest(asked.verifier), turn.challenge);
  assert.deepEqual([turn.name, asked.name, asked.keep, asked.code], [name, name, true, code]);
  assert.ok(existsSync(session) && existsSync(atSignIn));
  assert.equal(readFileSync(join(folder, ".finora-sync"), "utf8").trim(), known.id);

  // The Hub's own page, with the cookie that this browser gets.
  const hub = new URL(to);
  const call = async (path, body, cookie = "") => {
    const r = await fetch(hub.origin + path, {
      method: "POST",
      headers: {
        Origin: hub.origin,
        "Content-Type": "application/json",
        "X-Hub-Session": hub.hash.split("/")[1],
        cookie,
      },
      body: JSON.stringify(body),
    });
    return r.headers.get("set-cookie")?.split(";")[0];
  };
  const cookie = await call("/hub/account", { op: "state" });
  const sync = () => call("/hub/action", { op: "sync" }, cookie);
  refusals = 1;
  await sync();
  for (let i = 0; !seen.some((a) => a.op === "status"); i++) {
    assert.ok(i < 80, "did not ask again");
    await new Promise((ok) => setTimeout(ok, 100));
  }
  assert.equal(first.child.exitCode, null);
  assert.ok(existsSync(session));

  // Refused for good: it says so, and still opens when Windows starts.
  const said = first.next();
  refusals = Infinity;
  await sync();
  assert.equal(await said, "ended");
  await first.gone;
  assert.ok(!existsSync(session) && existsSync(atSignIn));

  const later = w.boot("--background"),
    again = visit(await later.next()),
    text = await again.html();
  assert.ok(!hidden(text, "notice warn") && !hidden(text, 'id="leave"'));
  assert.ok(text.includes('value="' + folder + '"') && text.includes("Giữ thư mục đã dùng"));
  assert.equal((await again.ask(again.key, "leave")).status, 200);
  assert.equal((await later.gone)[0], 0);
  assert.ok(!existsSync(atSignIn));
});

test("a new package unpacked over the old one takes over, the same one only shows the page", only, async (t) => {
  // Below this folder, so that it finds the packages it needs.
  mkdirSync(".local", { recursive: true });
  const app = mkdtempSync(resolve(".local/package-"));
  for (const part of ["agent", "server", "src/mentions.mjs", "extension", "package.json"]) cpSync(part, join(app, part), { recursive: true });
  const w = await windows(pathToFileURL(app + "/"));
  t.after(async () => {
    await w.end();
    rmSync(app, { recursive: true, force: true, maxRetries: 6 });
  });
  const home = dirname(w.session);
  mkdirSync(home, { recursive: true });
  saveSession(home, { id: randomUUID(), sid: randomUUID(), email: "a@example.test", access: secret(), vault: secret() });
  const first = w.boot(), page = await first.next();

  const shown = first.next(), same = w.boot();
  assert.equal(await shown, page);
  assert.equal((await same.gone)[0], 0);
  assert.equal(first.child.exitCode, null);

  appendFileSync(join(app, "agent/words.mjs"), "\n// A newer release.\n");
  const newer = w.boot(), opened = newer.next();
  assert.equal((await first.gone)[0], 0);
  assert.notEqual(await opened, page);
});
