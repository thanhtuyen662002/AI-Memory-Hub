import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID as uuid } from "node:crypto";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { TOTP } from "../../../node_modules/otpauth/dist/otpauth.node.mjs";
import { createPortal, digest } from "../../../enterprise/service.mjs";
import { rooms } from "../../../enterprise/rooms.mjs";
import { Engine } from "../../../server/engine.mjs";
import { revision } from "../../../server/files.mjs";
import { testArgs, testReport } from "../../../server/sandbox.mjs";
import { Hub } from "../../../agent/hub.mjs";

const project = "Quán Mây";
const until = async (f, what = f) => { for (let i = 0; i < 400; i++) { const v = await f(); if (v) return v; await delay(25); } assert.fail("late " + what); };
test("a PC sends to the VPS through the website", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pc-")), token = () => randomBytes(32).toString("hex");
  const people = ["Mây", "Bơ"].map((name, i) => ({ id: uuid(), name, agent: i ? "antigravity" : "codex", method: "device", state: "ready", enabled: true }));
  let answer = async () => "Xong.", down = false, service;
  const root = mkdtempSync(join(dir, "engine-"));
  let engine;
  const boot = () => (engine = new Engine(root, "a".repeat(64), async (opts, seat, prompt) => {
    if (opts.id !== "test") return { text: await answer(people.find((p) => p.id === basename(opts.home)).name, prompt, seat) };
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    return new Promise((done) => { seat.child = execFile(process.execPath, testArgs, { cwd: opts.work, env }, (e, out) => done(testReport(out, e ? e.code : 0))); });
  }));
  boot();
  const portal = createPortal(dir, randomBytes(32), (d, k, db) => (service = rooms(d, k, db, async (actor, a) => {
    if (down) throw new TypeError("fetch failed");
    try { return Response.json(await engine.handle(actor, a)); }
    catch (e) { return Response.json({ error: e.message, stale: e.stale, kind: e.kind, account: e.account }, { status: 400 }); }
  }, undefined, () => false)));
  const email = "one@example.test", ticket = token();
  portal.bootstrap(email, digest(ticket));
  const ctx = { ip: "127.0.0.1", setCookie(v) { this.cookie = v; } };
  const act = (op, args) => portal.act({ op, ...args }, ctx);
  ctx.sid = (await act("activate", { ticket, email, proof: token(), wrapped: randomBytes(100).toString("base64"), pub: randomBytes(65).toString("base64") })).sid;
  const { code } = await act("hub", { data: { op: "pairWindows", project, challenge: digest("1".repeat(64)) } });
  const s = await portal.device({ op: "enroll", code, verifier: "1".repeat(64) }, { ip: "127.0.0.1" });
  const actor = service.room(email).id;
  engine.scope(actor).save("profiles", people);
  // What the Windows program does with `call`.
  const post = async (path, raw) => {
    const op = { "/api/sync": "sync", "/api/hybrid": "hybrid" }[path];
    try { return Response.json(await portal.device({ op, data: raw ? JSON.parse(raw) : undefined }, s)); }
    catch (e) { return Response.json({ error: e.message, ...e.more }, { status: e.status || 500 }); }
  };
  const home = join(dir, "hub"), folder = join(dir, "repo");
  mkdirSync(home); mkdirSync(folder);
  const open = () => new Hub(home, post, Buffer.from(s.vault, "hex"), true);
  let hub = open();
  t.after(async () => {
    hub.suspended = true;
    clearInterval(hub.poll); clearInterval(hub.heartbeat);
    await until(() => !hub.runs.size && !hub.log.syncing && !hub.log.saving);
    clearTimeout(hub.timer); clearTimeout(hub.debounce);
    hub.log.db.close();
    portal.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  await hub.sync();
  const op = (name, more) => hub.dispatch({ op: name, project, ...more });
  await op("hybrid", { action: "configure", target: "cloud", confirm: true }).catch((e) => console.log("configure", e.message));
  console.log("target", hub.connector.target(project));
  writeFileSync(join(folder, "menu.mjs"), "export const coffee = 25;\n");
  await engine.handle(actor, { op: "upload", project, base: revision([]), files: [
    { path: "menu.mjs", text: "export const coffee = 25;\n" },
    { path: "menu.test.mjs", text: "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { coffee } from './menu.mjs';\ntest('có giá', () => assert(coffee > 0));\n" }] });
  answer = async (name, prompt) => {
    if (prompt.includes("TEAM_EDIT")) return JSON.stringify({ note: "Đã tăng giá", edits: [{ path: "menu.mjs", before: "25", after: "30" }] });
    if (prompt.includes("TEAM_REVIEW")) return JSON.stringify({ ok: true, note: "Đúng yêu cầu", issues: [] });
    await delay(1500);
    return "Giá nằm trong menu.mjs.\n```hub\n" + JSON.stringify({ edit: { summary: "Tăng giá cà phê", work: [{ member: "@Mây", paths: ["menu.mjs"], task: "Đổi 25 thành 30" }], reviews: [{ member: "@Bơ", task: "Soát giá" }] } }) + "\n```";
  };
  const m = { task: uuid(), id: uuid(), new: true, text: "Tăng giá cà phê", members: [] };
  let began = Date.now();
  console.log(await op("run", m), Date.now() - began, "ms");
  await until(() => hub.runs.get(m.task)?.crew);
  console.log("website sees", (await act("hub", { data: { op: "view", project, task: m.task } })).tasks[0]?.state);
  down = true;
  await delay(2500);
  console.log("engine away:", hub.runs.get(m.task)?.stage);
  down = false;
  await until(() => !hub.runs.size, "end");
  const show = () => hub.log.rows(m.task).map((e) => [e.type, e.state || "", (e.text || "").slice(0, 90), e.error || ""].join(" | ")).join("\n");
  console.log(show());
  // The website shows the plan and approves it, although the PC asked.
  const web = (o, more) => act("hub", { data: { op: o, project, task: m.task, ...more } });
  await hub.sync();
  let v = await web("view");
  console.log("web approval", v.approval?.parts[0].paths, v.tasks[0].state);
  await web("grant", { id: v.approval.id, confirmed: true });
  await until(() => !service.room(email).hub.runs.size, "web build");
  await service.room(email).hub.sync();
  await hub.sync();
  console.log(show());
  const end = hub.log.rows(m.task).findLast((e) => e.type === "finish");
  // And the PC takes it back.
  await op("undo", { task: m.task, id: end.id, confirmed: true });
  console.log((await engine.handle(actor, { op: "download", project })).files[0].text);
  // Busy: the reason arrives with its kind?
  answer = () => new Promise(() => {});
  const all = [];
  for (let i = 0; i < 3; i++) { const x = { task: uuid(), id: uuid(), new: true, text: "Việc " + i, members: [] }; all.push(x); await op("run", x); }
  await until(() => [...engine.jobs.values()].filter((j) => j.status === "running").length === 3);
  const four = { task: uuid(), id: uuid(), new: true, text: "Việc trên web", members: [] };
  await act("hub", { data: { op: "run", project, ...four } });
  await until(() => !service.room(email).hub.runs.size, "refused run");
  console.log("web fourth:", JSON.stringify(service.room(email).hub.log.rows(four.task).at(-2)));
  for (const x of all) await op("stop", { task: x.task });
  await until(() => !hub.runs.size, "stops");
  console.log(all.map((x) => hub.log.rows(x.task).findLast((e) => e.type === "finish").state).join());
});
