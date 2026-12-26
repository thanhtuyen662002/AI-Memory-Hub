// The real website with invented people and an invented AI, for the tests of
// signing in. Every request of every page is watched: a password must never
// leave the browser, and nothing outside this computer may be asked.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { AxeBuilder } from "@axe-core/playwright";
import { web } from "../enterprise/http.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { createPortal, digest } from "../enterprise/service.mjs";
import { Engine } from "../server/engine.mjs";
import { fits, settledColors } from "./ui.mjs";

export const built = (process.env.HUB_OUT || ".local/enterprise") + "/public";
export const secret = () => randomBytes(32).toString("hex");
const origin = "http://127.0.0.1";
// Anything else could reach a real AI program or a real provider.
const allowed = new Set("info start poll say stop rest download upload codexToken codexBrowser add account drop".split(" "));

// `reply(prompt)` is what the invented account "Mây" answers.
export async function portal({ reply = async () => ({ text: "Đã nhận." }), memoryOnly = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "finora-portal-")),
    key = randomBytes(32),
    ticket = secret(),
    engine = new Engine(dir, secret(), (_opts, _seat, prompt) => reply(prompt)),
    known = new Set(),
    refused = [];
  let service, server, hub, port = 0;
  // Signing in to an account would start the real program.
  engine.login = () => {};
  const site = {
    dir, engine, refused,
    // Every file that was asked for, and a line that stops: `stall(url)` says
    // "half" or "silent" for an answer that never ends.
    files: [], stall: () => "",
    // The website as a release: `root` is the page that it hands out.
    async up(root = built) {
      service = createPortal(dir, key, (d, k, db) =>
        (hub = rooms(d, k, db, async (actor, a) => {
          if (!known.has(actor)) {
            known.add(actor);
            engine.scope(actor).save("profiles", [
              { id: randomUUID(), name: "Mây", agent: "codex", method: "browser", state: "ready", created: 1, checked: Date.now(),
                limits: [{ name: "5 giờ", remaining: 80, reset: Date.now() + 3600000 }] },
            ]);
          }
          if (!allowed.has(a.op)) {
            // Asking for quotas is normal for a settings page. Here nobody answers.
            if (a.op !== "limits") refused.push(a.op);
            return Response.json({ error: "Không có trong bản thử." }, { status: 400 });
          }
          try {
            return Response.json(await engine.handle(actor, a));
          } catch (e) {
            return Response.json({ error: e.message }, { status: 400 });
          }
        }, undefined, undefined, undefined, { memoryOnly })),
      );
      server = web(service, root, origin);
      server.prependListener("request", (req, res) => {
        if (req.method === "GET") {
          site.files.push(req.url);
          const how = site.stall(req.url);
          if (how) res.end = (data) => how === "half" && res.write(data.subarray(0, data.length >> 1));
        }
        if (req.headers.host === "127.0.0.1:" + port) req.headers.host = "127.0.0.1";
        if (req.headers.origin === site.url) req.headers.origin = origin;
      });
      server.listen(port, "127.0.0.1");
      await once(server, "listening");
      port = server.address().port;
      site.url = origin + ":" + port;
    },
    async down() {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      service.close();
    },
    // The store of one person, as the server has it.
    room: (email) => hub.room(email),
    // What no person can do in a test: wait for a quarter of an hour, or for the next code.
    sql(text, ...values) {
      const db = new DatabaseSync(join(dir, "web.db"));
      db.exec("PRAGMA busy_timeout=4000");
      try {
        return db.prepare(text).all(...values);
      } finally {
        db.close();
      }
    },
    // What a Hub on a PC sends. No browser can.
    device: (body, access, sid) =>
      fetch(site.url + "/device", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Finora": "1", ...(access && { Authorization: "Device " + access, "X-Tab": sid }) },
        body: JSON.stringify(body),
      }),
    async close() {
      await site.down();
      rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
    },
  };
  await site.up();
  service.bootstrap("admin@example.test", digest(ticket));
  site.invitation = site.url + "/#invite=" + ticket;
  return site;
}

// The browsers of a test. `passwords` are the ones that must never be sent.
export function people(browser, site, passwords) {
  const problems = [],
    bodies = [],
    forms = passwords.flatMap((p) => {
      const bytes = Buffer.from(p);
      return [p, encodeURIComponent(p), bytes.toString("base64").replace(/=+$/, ""), bytes.toString("hex"),
        ...["sha1", "sha256", "sha512"].map((h) => createHash(h).update(p).digest("hex"))];
    });
  function look(r) {
    const sent = [r.url(), JSON.stringify(r.headers()), r.postData() || ""].join("\n");
    if (r.url().startsWith(site.url + "/v1")) bodies.push(r.postData() || "");
    if (new URL(r.url()).protocol !== "data:" && new URL(r.url()).hostname !== "127.0.0.1") problems.push("outside " + r.url());
    if (forms.some((f) => sent.includes(f))) problems.push("a password was sent to " + r.url());
  }
  return {
    problems, bodies,
    async open(options = {}, path = "") {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", colorScheme: "light",
        permissions: ["clipboard-read", "clipboard-write"], ...options,
      });
      context.on("request", look);
      await context.route((u) => u.hostname !== "127.0.0.1" && u.protocol !== "data:", (r) => r.abort());
      return page(context, path);
    },
    page,
    // Proves that the watch saw the bodies, and that they were clean.
    clean() {
      assert.deepEqual(problems, []);
      const logins = bodies.filter((b) => /^\{"op":"login"/.test(b)).map((b) => JSON.parse(b));
      assert.ok(logins.length && logins.every((a) => /^[a-f0-9]{64}$/.test(a.proof)));
      for (const a of logins) assert.deepEqual(Object.keys(a).filter((k) => !["op", "email", "proof", "remember", "code"].includes(k)), []);
      assert.deepEqual(site.refused, []);
    },
  };
  async function page(context, path = "") {
    const p = await context.newPage();
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => problems.push(e.message));
    p.on("dialog", (d) => (problems.push("a box of the browser: " + d.message()), d.dismiss().catch(() => {})));
    p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && problems.push(m.text()));
    await p.goto(path.startsWith("http") ? path : site.url + "/" + path);
    return p;
  }
}

/* Short words for what a person does on a page */

export const button = (p, name) => p.getByRole("button", { name, exact: true });
export const click = (p, name) => button(p, name).click();
export const label = (p, name) => p.getByLabel(name, { exact: true });
export const ready = (p) => label(p, "Tin nhắn").waitFor();
// The page of an ended session finds out with its next request. `online` brings
// that on, as after a lost line, because a quiet page only asks every 20 seconds.
export async function ended(p, now = true) {
  if (now) await p.evaluate(() => dispatchEvent(new Event("online")));
  await p.getByText(/^Phiên đã kết thúc\. Hãy đăng nhập lại\./).waitFor({ timeout: 25000 });
}
export const section = (p, name) =>
  p.getByRole("navigation", { name: "Các mục cài đặt" }).getByRole("button", { name, exact: true }).click();
export async function settings(p, name) {
  await p.getByRole("button", { name: /^Cài đặt/ }).click();
  await section(p, name);
}
export async function login(p, password, email) {
  if (email) await label(p, "Email").fill(email);
  await label(p, "Mật khẩu").fill(password);
  await click(p, "Đăng nhập");
}
// The box says what is wrong, for a screen reader too, and has the cursor.
export async function wrong(p, name, text) {
  const box = label(p, name);
  await p.getByRole("alert").filter({ hasText: text }).waitFor();
  assert.match(await box.evaluate((e) => document.getElementById(e.getAttribute("aria-describedby")).textContent), text);
  assert.equal(await box.getAttribute("aria-invalid"), "true");
  await p.waitForFunction((e) => e === document.activeElement, await box.elementHandle());
}
// Sends one message and waits for its answer. Returns the address of the conversation.
export async function talk(p, text, answer = "Đã nhận.") {
  await label(p, "Tin nhắn").fill(text);
  await click(p, "Gửi");
  await p.getByRole("main").getByText(answer, { exact: true }).first().waitFor();
  await p.waitForURL(/#work\/[a-f0-9-]{36}/);
  return new URL(p.url()).hash;
}
// The same screen in both themes and from wide to narrow, readable for everybody.
// `known`: tests/web-layout.mjs looks at this one, so it only has to fit a phone
// with what a real server says. HUB_SHOTS takes pictures of all of them.
export async function check(p, name, known) {
  const size = p.viewportSize(),
    shots = process.env.HUB_SHOTS,
    now = await p.evaluate(() => document.documentElement.dataset.theme),
    full = shots || !known;
  for (const colorScheme of full ? ["light", "dark"] : [now]) {
    await p.emulateMedia({ colorScheme });
    await p.waitForFunction((v) => document.documentElement.dataset.theme === v, colorScheme);
    for (const [width, height] of full ? [[320, 568], [390, 844], [844, 390], [1440, 900]] : [[320, 568]]) {
      await p.setViewportSize({ width, height });
      await fits(p, name + " " + colorScheme + " " + width);
      if (shots) await p.screenshot({ path: join(shots, [name, colorScheme, width].join("-") + ".png"), animations: "disabled" });
    }
    if (known) continue;
    await settledColors(p);
    const { violations } = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    assert.deepEqual(violations.map((v) => v.id + " " + v.nodes.map((n) => n.target.join(" ")).join(", ")), [], name + " " + colorScheme);
  }
  await p.emulateMedia({ colorScheme: now });
  await p.setViewportSize(size);
}
