// A website with invented AIs, for the screen tests of the room. Each story gets
// a Hub of its own, so the stories of one file can run at the same time.
// Nothing here starts an AI program and nothing leaves this machine.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright-core";
import { stable } from "../agent/log.mjs";
import { web } from "../enterprise/http.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { createPortal, digest } from "../enterprise/service.mjs";
import { Engine } from "../server/engine.mjs";
import { digest as projectKey } from "../server/files.mjs";
import { testArgs, testReport } from "../server/sandbox.mjs";
import { choose } from "./ui.mjs";

export const SHOP = "Cửa hàng";
export const email = "admin@example.test", password = "Sample-password-2026!";
const HOUR = 3600000;
export const gate = () => Promise.withResolvers();
// What an AI adds to its answer when it wants something from the Hub.
export const block = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";

// Keys are checked at the provider. The test plays the provider.
const outside = globalThis.fetch;
export const provider = { asked: [], ok: true };
globalThis.fetch = (url, o) => {
  const { hostname, origin } = new URL(url?.url || url);
  if (hostname === "127.0.0.1") return outside(url, o);
  assert(["api.openai.com", "api.anthropic.com", "generativelanguage.googleapis.com"].includes(hostname), "a request left for " + origin);
  provider.asked.push(hostname);
  return Promise.resolve(new Response("{}", { status: provider.ok ? 200 : 401 }));
};

export const account = (name, agent = "codex", more = {}) => ({
  id: randomUUID(), name, agent, method: "browser", state: "ready", checked: Date.now(),
  limits: [{ name: "7 ngày", remaining: 60, reset: Date.now() + 30 * HOUR }], ...more,
});
export const paid = (name, agent) => account(name, agent, { method: "api", key: "sample-key-not-real", limits: [] });

// The newest words of the user in a prompt, and whose turn it is.
function read(prompt) {
  const said = [...prompt.matchAll(/^\[NGƯỜI DÙNG\]\n([\s\S]*?)(?=\n\n\[(?:NGƯỜI DÙNG|Hub|@)|$(?![\s\S]))/gm)].map((m) => m[1]);
  return {
    prompt, last: said.at(-1) || "",
    lead: prompt.includes("người phụ trách"), helper: /trợ lý do "@/.test(prompt),
    edit: prompt.includes("TEAM_EDIT"), review: prompt.includes("TEAM_REVIEW"),
    replies: prompt.includes(" trả lời bạn]"),
    paths: (prompt.match(/^(?:Chỉ sửa|Được sửa): (.+)$/m)?.[1] || "").split(", "),
  };
}
// The tests of the project run for real, in the folder the engine prepared.
const runTests = ({ work }) =>
  new Promise((done) => {
    const files = readdirSync(work, { recursive: true }).map((f) => f.replaceAll("\\", "/")).filter((f) => /\.test\.mjs$/.test(f));
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const p = spawn(process.execPath, [...testArgs, ...files], { cwd: work, env, windowsHide: true });
    let out = "";
    for (const s of [p.stdout, p.stderr]) s.on("data", (x) => (out += x));
    p.on("close", (code) => done(testReport(out, code)));
  });

// `answer(call, seat)` plays every AI. `call.stopped` ends when the owner stops the run.
export async function world({ profiles, files = {}, answer }) {
  const dir = mkdtempSync(join(tmpdir(), "finora-room-")), ticket = randomBytes(32).toString("hex"), calls = [], origin = "http://127.0.0.1";
  const engine = new Engine(dir, randomBytes(32).toString("hex"), async (opts, seat, prompt) => {
    if (opts.id === "test") return runTests(opts);
    const who = engine.known.find((p) => p.id === basename(opts.home));
    seat.abort = new AbortController();
    const stopped = once(seat.abort.signal, "abort").then(() => { throw Error("stopped"); });
    stopped.catch(() => {});
    const call = { who: who?.name, tuning: opts.models?.[opts.id] || {}, ...read(prompt), stopped };
    calls.push(call);
    return { usage: { input: 1800, cached: 900, output: 200, total: 2000 }, ...(await Promise.race([answer(call, seat), stopped])) };
  });
  let hub, scope;
  const portal = createPortal(dir, randomBytes(32), (d, k, db) => (hub = rooms(d, k, db, async (actor, a) => {
    if (!scope) {
      scope = engine.scope(actor);
      scope.save("profiles", profiles);
      scope.save("work-" + projectKey(SHOP), Object.entries(files).map(([path, text]) => ({ path, text })));
    }
    try {
      return Response.json(await engine.handle(actor, a));
    } catch (e) {
      const { stale, kind, account } = e;
      return Response.json({ error: e.message, stale, kind, account }, { status: 400 });
    }
  }, undefined, undefined, 1800000000000)));
  Object.defineProperty(engine, "known", { get: () => scope.load("profiles", []) });
  portal.bootstrap(email, digest(ticket));
  const srv = web(portal, (process.env.HUB_OUT || ".local/enterprise") + "/public", origin);
  srv.listen(0, "127.0.0.1");
  await once(srv, "listening");
  const url = origin + ":" + srv.address().port;
  srv.prependListener("request", (req) => {
    if (req.headers.host === new URL(url).host) req.headers.host = "127.0.0.1";
    if (req.headers.origin === url) req.headers.origin = origin;
  });
  const own = () => hub.room(email);
  return {
    url, engine, calls, invite: url + "/#invite=" + ticket, own,
    get scope() { return scope; },
    key: "work-" + projectKey(SHOP),
    files: () => Object.fromEntries(scope.load("work-" + projectKey(SHOP), []).map((f) => [f.path, f.text])),
    // Written straight into the conversations, for what only time or another program makes.
    row: (task, data, id = randomUUID()) => (own().hub.log.add(task, { project: SHOP, at: Date.now(), ...data }, { id }), id),
    project: (name) => own().hub.log.add(stable("workspace:" + name), { project: name, type: "project", at: Date.now() }, { id: stable("workspace:" + name) }),
    // A PC that is on and takes questions. It hands back what waits for it.
    pulse: (name, projects = [SHOP]) => hub.peers.peers(own().id, {
      op: "pulse", device: stable(name), name, projects: projects.map((p) => stable("workspace:" + p)),
      mirror: [{ project: stable("workspace:" + SHOP), files: 2, waiting: 0, at: Date.now(), state: "ok" }],
      build: 1798013153980,
    }),
    async close() {
      srv.closeAllConnections();
      srv.close();
      portal.close();
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}

// For what only the Hub shows.
export async function until(ready, what) {
  for (const end = Date.now() + 9000; !(await ready()); await new Promise((go) => setTimeout(go, 40))) assert(Date.now() < end, what);
}

// Opens the page of a world and signs in for the first time.
export async function enter(browser, w, { name, at = SHOP, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light", permissions: ["clipboard-read", "clipboard-write"], ...options });
  // Pages the Hub opens elsewhere are only written down. Nothing but this world is reached.
  await context.route((u) => u.origin !== w.url, (r) => r.abort());
  await context.addInitScript(() => { window.opened = []; window.open = (u) => (window.opened.push(u), null); });
  const errors = [], sent = [];
  const tools = (p) => {
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && !/status of|ERR_/.test(m.text()) && errors.push(m.text()));
    p.on("request", (r) => {
      const a = r.method() === "POST" && r.url().endsWith("/v1") && r.postDataJSON();
      if (a?.op === "hub" && a.data?.op !== "view") sent.push(a.data);
    });
    const button = (n, exact = true) => p.getByRole("button", { name: n, exact }), label = (n) => p.getByLabel(n, { exact: true });
    const box = label("Tin nhắn");
    return {
      p, button, label, box,
      dialog: p.getByRole("dialog"),
      menu: async (n, item) => (await button(n).first().click(), p.getByRole("menuitem", { name: item, exact: true }).click()),
      feed: (t) => p.locator(".feed").getByText(t, { exact: typeof t === "string" }),
      say: async (text) => (await box.fill(text), await box.press("Enter")),
      fresh: () => button("Cuộc trò chuyện mới").first().click(),
      // Nobody works any more, so a new message starts a new run.
      free: () => button("Dừng").waitFor({ state: "detached" }),
      attach: async (n, bytes) => {
        await p.locator('.composer input[type="file"]').setInputFiles({ name: n, mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
        await p.locator(".chip", { hasText: n }).waitFor();
      },
      shot: async (n) => {
        if (process.env.HUB_SHOTS) await p.screenshot({ path: join(process.env.HUB_SHOTS, name + "-" + n + ".png"), animations: "disabled" });
      },
      axe: async (what) => {
        const { violations } = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        assert.deepEqual(violations.map((v) => v.id + " " + v.nodes.map((n) => n.target)), [], "axe " + what);
      },
      size: (width, height) => p.setViewportSize({ width, height }),
    };
  };
  const t = tools(await context.newPage());
  await t.p.goto(w.invite);
  await t.label("Mật khẩu").fill(password);
  await t.label("Nhập lại mật khẩu").fill(password);
  await t.p.getByText("Ghi nhớ đăng nhập trên máy này").click();
  await t.button("Kích hoạt tài khoản").click();
  await t.box.waitFor();
  w.project(SHOP);
  if (at) {
    await t.button("Dự án: " + SHOP).or(t.button("Dự án: Cá nhân")).waitFor();
    await t.p.waitForFunction(() => document.querySelector(".railList h2, .railList .faint"));
    await choose(t.p, "Dự án", at);
    await t.button("Dự án: " + at).waitFor();
  }
  return { ...t, context, errors, sent, tab: async (hash = "") => {
    const p = await context.newPage(), more = tools(p);
    await p.goto(w.url + "/" + hash);
    await more.box.waitFor();
    return more;
  } };
}

// Runs the stories together. `node tests/<file> name` runs only the named ones.
export async function stories(all) {
  const only = process.argv.slice(2), list = Object.entries(all).filter(([name]) => !only.length || only.includes(name));
  assert(list.length, "no such story");
  const browser = await chromium.launch({ channel: "msedge" });
  const run = async ([name, story]) => {
    const start = Date.now(), open = [];
    let page;
    try {
      await story({
        browser, name,
        world: async (o) => (open.push(await world(o)), open.at(-1)),
        enter: async (w, o) => (page = await enter(browser, w, { name, ...o })),
      });
      assert.deepEqual(page.errors, [], "errors on the page");
      console.log("PASS " + name + " · " + ((Date.now() - start) / 1000).toFixed(1) + " s");
    } catch (e) {
      console.log("FAIL " + name + "\n" + e.stack.split("\n").slice(0, 14).join("\n"));
      if (page) {
        console.log(page.errors, await page.p.locator("[role=alert],[role=status]").allTextContents().catch(() => ""));
        await page.shot("failed").catch(() => {});
      }
      process.exitCode = 1;
    } finally {
      await page?.context.close();
      for (const w of open) await w.close().catch((e) => console.log("not closed", e.message));
    }
  };
  try {
    await Promise.all(list.map(run));
  } finally {
    // Edge can take half a minute to leave a busy PC. The end of this process ends it for sure.
    await Promise.race([browser.close(), new Promise((go) => setTimeout(go, 2000))]);
    process.exit();
  }
}
