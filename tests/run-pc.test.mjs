// A PC gives work to the VPS through the website, as the Windows program does.
// Everything between its Hub and the engine is real. The test plays the AIs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes, randomUUID as uuid } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { Hub } from "../agent/hub.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { createPortal, digest } from "../enterprise/service.mjs";
import { Engine } from "../server/engine.mjs";
import { revision } from "../server/files.mjs";
import { testArgs, testReport } from "../server/sandbox.mjs";

const project = "Quán Mây";
async function until(check, what = check) {
  for (let i = 0; i < 400; i++) {
    const v = await check();
    if (v) return v;
    await wait(25);
  }
  assert.fail("Waited too long: " + what);
}
const token = (n = 32) => randomBytes(n);
const files = [
  { path: "menu.mjs", text: "export const coffee = 25;\n" },
  { path: "menu.test.mjs", text: "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { coffee } from './menu.mjs';\ntest('có giá', () => assert(coffee > 0));\n" },
];

// The website with one person, the engine behind it and a PC of that person.
async function world(t) {
  const dir = mkdtempSync(join(tmpdir(), "run-pc-")), home = join(dir, "hub");
  mkdirSync(home);
  const people = ["Mây", "Bơ"].map((name, i) => ({ id: uuid(), name, agent: i ? "antigravity" : "codex", method: "device", state: "ready", enabled: true }));
  const engine = new Engine(mkdtempSync(join(dir, "engine-")), token().toString("hex"), async (opts, seat, prompt) => {
    if (opts.id !== "test") return { text: await w.answer(prompt) };
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    return new Promise((done) => {
      seat.child = execFile(process.execPath, testArgs, { cwd: opts.work, env }, (e, out) => done(testReport(out, e ? e.code : 0)));
    });
  });
  // Cut, the line to the engine breaks what is under way too.
  let line, service;
  const mend = () => {
    line = Promise.withResolvers();
    line.promise.catch(() => {});
  };
  mend();
  const portal = createPortal(dir, token(), (d, k, db) => (service = rooms(d, k, db, (actor, a) =>
    Promise.race([line.promise, engine.handle(actor, a).then(
      (v) => Response.json(v),
      (e) => Response.json({ error: e.message, stale: e.stale, kind: e.kind, account: e.account }, { status: 400 }),
    )]), undefined, () => false)));

  const email = "one@example.test", ticket = token().toString("hex"), verifier = token().toString("hex");
  portal.bootstrap(email, digest(ticket));
  const page = { ip: "127.0.0.1", setCookie(v) { this.cookie = v; } };
  const act = (op, args) => portal.act({ op, ...args }, page);
  page.sid = (await act("activate", {
    ticket, email, proof: token().toString("hex"), wrapped: token(100).toString("base64"), pub: token(65).toString("base64"),
  })).sid;
  const { code } = await act("hub", { data: { op: "pairWindows", project, challenge: digest(verifier) } });
  const seat = await portal.device({ op: "enroll", code, verifier }, { ip: "127.0.0.1" });
  const actor = service.room(email).id;
  engine.scope(actor).save("profiles", people);
  const vps = (op, more) => engine.handle(actor, { op, project, ...more });
  await vps("upload", { files, base: revision([]) });

  const pc = new Hub(home, async (path, raw) => {
    const op = { "/api/sync": "sync", "/api/hybrid": "hybrid" }[path];
    try {
      return Response.json(await portal.device({ op, data: raw ? JSON.parse(raw) : undefined }, seat));
    } catch (e) {
      return Response.json({ error: e.message, ...e.more }, { status: e.status || 500 });
    }
  }, Buffer.from(seat.vault, "hex"), true);
  t.after(async () => {
    pc.suspended = true;
    clearInterval(pc.poll);
    clearInterval(pc.heartbeat);
    await until(() => !pc.runs.size && !pc.log.syncing && !pc.log.saving);
    clearTimeout(pc.timer);
    clearTimeout(pc.debounce);
    pc.log.db.close();
    portal.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  await pc.sync();
  const w = {
    pc, engine, mend,
    cut: () => line.reject(new TypeError("fetch failed")),
    web: service.room(email).hub,
    // What the program of the PC does, and what the page of the website does.
    op: (op, more) => pc.dispatch({ op, project, ...more }),
    page: (op, more) => act("hub", { data: { op, project, ...more } }),
    menu: async () => (await vps("download")).files[0].text,
  };
  return w;
}
const ask = (text) => ({ task: uuid(), id: uuid(), new: true, text, members: [] });
// The conversation as one reads it, a line for each row.
const told = (hub, task) => hub.log.rows(task).map((e) => [e.type, e.state, e.alias || e.source, e.error, e.text].filter(Boolean).join(" | "));

test("a PC and the website share the work on the VPS", async (t) => {
  const w = await world(t), { pc, web } = w;
  await w.op("hybrid", { action: "configure", target: "cloud" });
  assert.equal(pc.connector.target(project), "cloud");

  await t.test("the PC sends, the website approves, and the PC takes it back", async () => {
    const { promise: gate, resolve: speak } = Promise.withResolvers(), m = ask("Tăng giá cà phê");
    w.answer = async (prompt) => {
      if (prompt.includes("TEAM_EDIT")) return JSON.stringify({ note: "Đã tăng giá", edits: [{ path: "menu.mjs", before: "25", after: "30" }] });
      if (prompt.includes("TEAM_REVIEW")) return JSON.stringify({ ok: true, note: "Đúng yêu cầu", issues: [] });
      await gate;
      return "Giá nằm trong menu.mjs.\n```hub\n" + JSON.stringify({
        edit: { summary: "Tăng giá cà phê", work: [{ member: "@Mây", paths: ["menu.mjs"], task: "Đổi 25 thành 30" }], reviews: [{ member: "@Bơ", task: "Soát giá" }] },
      }) + "\n```";
    };
    // The PC does not wait for the AIs. Nobody has said a word yet.
    assert.deepEqual(await w.op("run", m), { task: m.task, id: m.id });
    await until(() => pc.runs.get(m.task).crew?.used, "the AIs to begin");
    assert.deepEqual(pc.runs.get(m.task).crew.members.map((p) => [p.name, p.state]), [["Mây", "working"]]);
    await until(async () => (await w.page("view", { task: m.task })).tasks[0]?.state === "remote", "the website to show it");
    w.cut();
    await until(() => pc.runs.get(m.task).stage === "Mất kết nối VPS, các AI vẫn làm tiếp", "the PC to hear of it");
    w.mend();
    speak();
    await until(() => !pc.runs.size, "the plan");
    const plan = [
      "user | Chính | Tăng giá cà phê",
      "lease",
      "start | codex | Bắt đầu",
      "answer | Mây | Giá nằm trong menu.mjs.",
      "plan | Mây | Tăng giá cà phê",
      "progress | Yêu cầu · Tăng giá cà phê\nKết quả · Giá nằm trong menu.mjs.",
      "finish | approval | Kế hoạch sửa 1 tệp đang chờ bạn duyệt.",
      "unlease",
    ];
    assert.deepEqual(told(pc, m.task), plan);

    await pc.connector.syncHandoff();
    const { approval, tasks } = await w.page("view", { task: m.task });
    assert.deepEqual([approval.parts[0].paths, tasks[0].state], [["menu.mjs"], "approval"]);
    await w.page("grant", { task: m.task, id: approval.id, confirmed: true });
    await until(() => !web.runs.size, "the edit");
    assert.equal(await w.menu(), "export const coffee = 30;\n");
    await web.connector.syncHandoff();
    await pc.connector.syncHandoff();
    const saved = "Đã lưu 1 tệp, 1 bài kiểm thử đạt, @Bơ đã phản biện.";
    assert.deepEqual(told(pc, m.task), [
      ...plan,
      "lease",
      "decision | granted | Hub | Bạn đã duyệt kế hoạch.",
      "start | codex | Bắt đầu",
      "answer | Mây | Đã tăng giá",
      "test | Node.js | 1 bài đạt.",
      "answer | Bơ | Đồng ý · Đúng yêu cầu",
      "progress | Yêu cầu · Tăng giá cà phê\n" + saved,
      "finish | done | " + saved,
      "unlease",
    ]);
    const { id } = pc.log.rows(m.task).findLast((e) => e.type === "finish");
    await w.op("undo", { task: m.task, id, confirmed: true });
    assert.equal(await w.menu(), files[0].text);
  });

  await t.test("three runs of the PC count for the website too, and all of them stop", async () => {
    w.answer = () => new Promise(() => {});
    const all = [1, 2, 3].map((n) => ask("Việc " + n)), more = ask("Việc trên web");
    for (const m of all) await w.op("run", m);
    await until(() => [...w.engine.jobs.values()].filter((j) => j.status === "running").length === 3, "three runs");
    await w.page("run", more);
    await until(() => !web.runs.size, "the refusal");
    assert.equal(told(web, more.task).at(-2), "finish | failed | busy | Đang có 3 lượt chạy. Đợi một lượt xong rồi gửi lại.");
    for (const m of all) await w.op("stop", { task: m.task });
    await until(() => !pc.runs.size, "the stops");
    assert.deepEqual(all.map((m) => told(pc, m.task).at(-2)), Array(3).fill("finish | cancelled | Đã dừng."));
  });
});
