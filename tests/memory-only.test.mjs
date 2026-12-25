// The VPS keeps what the account knows and nothing else. Two PCs of one person
// go through the real website gate. The test plays the AIs of a PC.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Hub } from "../agent/hub.mjs";
import { share } from "../enterprise/space.mjs";
import { alike, notesOf, overdue, sharedPages, threads } from "../agent/memory.mjs";
import { shareable, digestOf, latest } from "../agent/digest.mjs";
import { said, mine } from "../agent/memory.mjs";
import { start, world } from "./pair-world.mjs";
import { Vps, until } from "./run-world.mjs";

const project = "Quán Mây", secret = "Câu nói chỉ có trên máy này";
const op = (m, name, more) => m.hub.dispatch({ op: name, project, ...more });
// What waits on a machine is told at once here, not after some seconds.
const tell = async (m) => {
  const real = Date.now;
  Date.now = () => real() + 60000;
  try {
    m.hub.told = undefined;
    m.hub.digest();
  } finally {
    Date.now = real;
  }
  await m.hub.sync();
};
function brains(m) {
  const vps = new Vps(), { desk } = m.hub.connector;
  desk.ask = async (op, args) => vps.handle({ op, ...args });
  desk.knows = () => true;
  return vps;
}
async function talk(m, vps, text, answer, more, to = {}) {
  const a = { task: uuid(), id: uuid(), new: true, text, members: [], ...to };
  if (to.task) delete a.new;
  const n = vps.jobs.size;
  await op(m, "run", a);
  await until(() => vps.jobs.size > n && vps.job, "the job");
  vps.job.answer(answer, more);
  await until(() => !m.hub.runs.size, "the end of the run");
  return a;
}
// The search by meaning that a room has from before (`semantic.mjs`).
const indexed = (hub) => hub.log.db.exec("CREATE TABLE IF NOT EXISTS e5 (id TEXT, part INTEGER, body TEXT, PRIMARY KEY(id,part)); CREATE TRIGGER IF NOT EXISTS e5_purge AFTER DELETE ON log BEGIN DELETE FROM e5 WHERE id=old.id; END; INSERT INTO e5 SELECT id,0,'x' FROM log;");
const everything = (hub) => JSON.stringify(hub.log.all);

test("a conversation stays on its machine and the others get its digest", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), laptop = w.machine("laptop"), vps = brains(pc);
  await op(pc, "project");
  const a = await talk(pc, vps, "Đổi màu nút. " + secret, "Đã đổi nút sang xanh. " + secret, {
    title: "Màu của nút", brief: "Đã đổi nút sang xanh lá. Còn dở: màu khi rê chuột.", remember: [{ text: "Nút chính luôn màu xanh lá", always: false }],
  });
  await tell(pc);
  await laptop.hub.sync();
  const room = w.room().hub;
  await room.sync();
  for (const hub of [laptop.hub, room]) {
    assert(!everything(hub).includes(secret), "nothing of what was said leaves the machine");
    assert.equal(hub.log.rows(a.task).some((e) => ["user", "answer", "lease", "finish", "progress"].includes(e.type)), false);
    assert.match(everything(hub), /Nút chính luôn màu xanh lá/);
  }
  const { digests } = await op(laptop, "view");
  assert.deepEqual(digests.map(({ title, text, machine, task }) => [title, text, machine, task]),
    [["Màu của nút", "Đã đổi nút sang xanh lá. Còn dở: màu khi rê chuột.", pc.hub.connector.cfg.name, undefined]]);
  assert.equal((await op(pc, "view")).digests[0].task, a.task, "the machine that has it can open it");
  assert.equal(pc.hub.log.pending, 0);
  // An AI on the other machine hears of it, and so does the file for other programs.
  const about = await op(laptop, "context", { text: "màu của nút" });
  assert(about.some((c) => c.source === "Tóm tắt từ máy khác" && c.text.includes("rê chuột")));
  assert.match(JSON.stringify(sharedPages(laptop.hub.log, project)), /Việc đã làm trên máy khác[^]*rê chuột/);

  // The same conversation goes on: the newest digest counts, nothing is told twice.
  await tell(pc);
  assert.equal(latest(room.log).size, 1);
  await talk(pc, vps, "Làm nốt đi", "Xong phần rê chuột.", {}, { task: a.task });
  await tell(pc);
  await laptop.hub.sync();
  const [d] = (await op(laptop, "view")).digests;
  assert.match(d.text, /Yêu cầu gần nhất: Làm nốt đi\nKết quả: Xong phần rê chuột\./);

  // Taken away on the website, it is gone everywhere and does not come back.
  await w.web({ op: "digest", project, id: d.id });
  await room.sync();
  await pc.hub.sync(); await laptop.hub.sync();
  await tell(pc); await laptop.hub.sync();
  assert.deepEqual((await op(laptop, "view")).digests, []);
  assert(pc.hub.log.rows(a.task).length > 4, "the conversation itself is still there");
  assert(!everything(laptop.hub).includes("rê chuột"));
});

test("a deleted conversation takes its digest along and leaves its notes", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), laptop = w.machine("laptop"), vps = brains(pc);
  await op(pc, "project");
  const a = await talk(pc, vps, "Giá cà phê?", "Hai mươi lăm nghìn.", { remember: [{ text: "Cà phê giá 25 nghìn", always: false }] });
  await tell(pc); await laptop.hub.sync();
  assert.equal((await op(laptop, "view")).digests.length, 1);
  await op(pc, "delete", { task: a.task });
  await pc.hub.sync(); await laptop.hub.sync();
  const v = await op(laptop, "view");
  assert.equal(v.digests.length, 0);
  assert(v.notes.some((n) => n.text === "Cà phê giá 25 nghìn"));
});

test("without a network the AIs of a PC work on, and a restart loses nothing", async (t) => {
  const w = await world(t, Hub, true);
  let pc = w.machine("pc");
  const vps = brains(pc);
  await op(pc, "project");
  await pc.hub.sync();
  w.net.down = true;
  await pc.hub.sync().catch(() => {});
  const a = await talk(pc, vps, "Làm khi mất mạng", "Vẫn làm được.");
  assert.equal(pc.hub.log.rows(a.task).findLast((e) => e.type === "finish").state, "done");
  assert(!pc.hub.log.lease(a.task));
  // It closes in the middle of an answer. The next Hub fetches the end.
  const b = { task: uuid(), id: uuid(), new: true, text: "Tắt giữa chừng", members: [] }, n = vps.jobs.size;
  await op(pc, "run", b);
  await until(() => vps.jobs.size > n && vps.job);
  await until(() => pc.hub.log.rows(b.task).some((e) => e.type === "start"));
  pc.hub.suspended = true;
  for (const run of pc.hub.runs.values()) run.controller.abort();
  await until(() => !pc.hub.runs.size);
  pc = await pc.restart();
  const { desk } = pc.hub.connector;
  desk.ask = async (op, args) => vps.handle({ op, ...args });
  desk.knows = () => true;
  vps.job.answer("Đây là kết quả.");
  await pc.hub.sync().catch(() => {});
  await until(() => pc.hub.log.rows(b.task).some((e) => e.type === "finish"), "the end after the restart");
  assert.equal(pc.hub.log.rows(b.task).findLast((e) => e.type === "answer").text, "Đây là kết quả.");
  w.net.down = false;
  await tell(pc);
  await w.room().hub.sync();
  assert(!w.room().hub.log.all.some((e) => !shareable(e, e.kind)));
  assert.equal(latest(w.room().hub.log).size, 2);
});

test("no file of a project goes to the VPS, and none is taken away", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc");
  await op(pc, "project");
  await pc.act("rootSet", { folder: pc.root });
  pc.put("Quán Mây/menu.mjs", "export const coffee = 25;\n");
  await pc.go(3);
  assert.equal(pc.get("Quán Mây/menu.mjs"), "export const coffee = 25;\n");
  assert.deepEqual(await w.names(project), []);
  assert(!w.calls.some((c) => /upload|download|heads|info/.test(c)), w.calls.join());
  assert.equal(pc.hub.connector.target(project), "local");
});

test("the VPS refuses what is not memory, also from an older Hub", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc");
  for (const a of [
    { op: "run", project, task: uuid(), id: uuid(), new: true, text: "Chào", members: [] },
    { op: "import", project }, { op: "attachment", project },
    { op: "hybrid", project, action: "configure", target: "cloud" },
    { op: "hybrid", project, action: "add", agent: "codex" },
  ]) await assert.rejects(w.web(a), /không khả dụng/);
  // What lay there before can be fetched and deleted. Nothing new comes in.
  const direct = (op, more) => w.engine.handle(w.actor, { op, project, ...more }), web = (action, more) => w.web({ op: "hybrid", project, action, confirm: true, ...more });
  await direct("upload", { confirm: true, base: (await direct("download")).revision, files: [{ path: "a.md", text: "cũ" }], remove: [] });
  const { files, revision: base } = await web("download");
  assert.equal(files[0].text, "cũ");
  await assert.rejects(web("upload", { base, files: [{ path: "b.md", text: "mới" }], remove: [] }), /VPS không nhận tệp/);
  await web("upload", { base, files: [], remove: ["a.md"] });
  assert.deepEqual((await web("download")).files, []);
  const { log } = pc.hub, call = async (path, data) => (await pc.hub.call(path, JSON.stringify(data))).json();
  const said = log.make(uuid(), { project, type: "user", text: secret }), note = log.make(uuid(), { project, type: "note", text: "Nhớ điều này", status: "accepted" });
  assert.match((await call("/api/sync", { cursor: 0, batch: [note, said] })).error, /Cập nhật Hub Windows/);
  assert.match((await call("/api/hybrid", { op: "upload", project, files: [] })).error, /Cập nhật Hub Windows/);
  assert.match((await call("/api/hybrid", { op: "heads", projects: [project] })).error, /Cập nhật Hub Windows/);
  assert((await call("/api/sync", { cursor: 0, batch: [note] })).ack[0].seq);
  assert((await call("/api/hybrid", { op: "devices", device: log.device })).devices, "the machines are still listed");
});

test("what an older Hub had not sent yet stays, and its notes go", async (t) => {
  const w = await world(t, Hub, true);
  let pc = w.machine("pc");
  const { log } = pc.hub;
  log.goes = undefined;
  const task = uuid();
  log.add(task, { project, type: "user", text: secret, title: "Chuyện cũ" });
  log.add(task, { project, type: "answer", source: "codex", text: "Trả lời cũ" });
  log.add(uuid(), { project, type: "note", text: "Ghi nhớ cũ", status: "accepted" });
  assert.equal(log.pending, 3);
  pc = await pc.restart();
  assert.equal(pc.hub.log.pending, 1);
  assert.equal(pc.hub.log.rows(task).length, 2);
  await tell(pc);
  const room = w.room().hub;
  await room.sync();
  assert.match(everything(room), /Ghi nhớ cũ/);
  assert.equal(room.log.rows(task).length, 0);
  assert.equal(latest(room.log).get(task).title, "Chuyện cũ");
});

test("old conversations leave the VPS only when a machine that is on has them all", async (t) => {
  const w = await world(t, Hub, true), room = w.room().hub, task = uuid();
  // As they were stored before: through the ledger, with a number.
  room.log.goes = undefined;
  room.log.add(task, { project, type: "user", text: secret, title: "Chuyện trên web" });
  room.log.add(task, { project, type: "note", text: "Ghi nhớ trong đó", status: "accepted" });
  await room.sync();
  indexed(room);
  await room.log.snapshot(true);
  assert.deepEqual((await w.web({ op: "infra" })).storage.talks, 1);
  await assert.rejects(w.web({ op: "clear", confirm: true }), /Chưa có máy nào/);
  const pc = w.machine("pc");
  await pc.hub.connector.pulse(true);
  await pc.hub.sync();
  await pc.hub.connector.pulse(true);
  assert.deepEqual((await w.web({ op: "infra" })).storage.holders, [pc.hub.connector.cfg.name]);
  await assert.rejects(w.web({ op: "clear" }));
  assert.deepEqual(await w.web({ op: "clear", confirm: true }), { count: 1 });
  assert(!everything(room).includes(secret));
  assert.match(everything(room), /Ghi nhớ trong đó/);
  assert.equal((await w.web({ op: "infra" })).storage.talks, undefined);
  // More can be deleted afterwards.
  const next = uuid();
  room.log.add(next, { project, type: "note", text: "Để xóa", status: "accepted" });
  room.log.addAll([[next, { project, type: "erased" }, { kind: "delete" }]]);
  assert(!everything(room).includes("Để xóa"));
  // The machine keeps its copy, also after it asked again.
  await pc.hub.sync();
  assert(pc.hub.log.rows(task).some((e) => e.text === secret));
  // A restart of the service brings nothing back.
  w.boot();
  assert(!everything(w.room().hub).includes(secret));
});

test("starting anew empties the VPS and every machine, also one that was off", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), laptop = w.machine("laptop"), vps = brains(pc), room = w.room().hub;
  // `tell` writes a minute ahead, so the clock moves on between the steps.
  const real = Date.now;
  let ahead = 0;
  Date.now = () => real() + ahead;
  t.after(() => (Date.now = real));
  await op(pc, "project");
  // From before the VPS only kept the memory.
  const old = uuid();
  room.log.goes = undefined;
  room.log.add(old, { project, type: "user", text: secret, title: "Chuyện trên web" });
  room.log.add(old, { project, type: "answer", source: "codex", text: secret });
  await room.sync();
  const a = await talk(pc, vps, "Một. " + secret, "Xong. " + secret, { remember: [{ text: "Nút luôn xanh " + secret, always: false }] });
  await op(laptop, "note", { text: "Ghi tay " + secret });
  // An import nobody was told of: it lies on the laptop only.
  const quiet = uuid();
  laptop.hub.log.add(quiet, { project, type: "import", role: "user", source: "codex", text: "Chỉ ở đây. " + secret, time: "2026-01-02T03:04:05Z" });
  for (const m of [pc, laptop, pc]) await tell(m);
  await laptop.hub.sync();
  const homes = [".codex/sessions/2026", ".gemini/antigravity-cli/brain/x"].map((p) => join(laptop.hub.log.dir, "ai", "so-1", p));
  for (const p of homes) (mkdirSync(p, { recursive: true }), writeFileSync(join(p, "talk.jsonl"), secret));
  const auth = join(laptop.hub.log.dir, "ai", "so-1", ".codex", "auth.json");
  writeFileSync(auth, "{}");
  for (const h of [room, pc.hub, laptop.hub]) (await h.log.snapshot(true), assert(everything(h).includes(secret)));

  indexed(room); indexed(laptop.hub);
  ahead += 70000;
  await assert.rejects(w.web({ op: "wipe" }));
  // The PC is off. The laptop hears of it now.
  await w.web({ op: "wipe", confirm: true });
  assert(!everything(room).includes(secret));
  for (let i = 0; i < 3; i++) await laptop.hub.sync();
  const empty = async (hub) => {
    assert.deepEqual(hub.log.all.filter((e) => e.type !== "project" && e.kind !== "delete").map((e) => e.type), []);
    const v = await hub.dispatch({ op: "view", project });
    assert.deepEqual([v.digests, v.notes, v.tasks ?? v.threads ?? []].map((l) => l.length), [0, 0, 0]);
    assert(v.projects.includes(project), "the project is still there");
    // Neither the store nor its daily copy has a row of it left.
    for (const file of ["work.db", ...readdirSync(join(hub.log.dir, "backups")).map((n) => "backups/" + n)]) {
      const db = new DatabaseSync(join(hub.log.dir, file), { readOnly: true });
      assert.equal(db.prepare("SELECT count(*) n FROM log WHERE json_extract(body,'$.kind')<>'delete'").get().n, hub.log.all.length, file);
      db.close();
    }
  };
  await empty(room); await empty(laptop.hub);
  assert(homes.every((p) => !existsSync(p)) && existsSync(auth), "the talks of the AIs go and the sign-in stays");
  const left = w.room().ledger.db.prepare("SELECT count(*) n FROM events WHERE kind<>'delete'").get().n;
  assert.equal(left, room.log.all.length);

  ahead += 70000;
  // The PC comes back. It went on with an old conversation meanwhile and began a new one.
  assert(everything(pc.hub).includes(secret));
  pc.hub.log.add(a.task, { project, type: "user", text: "Nói tiếp chuyện cũ" });
  for (let i = 0; i < 3; i++) await tell(pc);
  await empty(pc.hub);
  // What begins now is kept, and nothing old comes back after a restart.
  const b = await talk(pc, vps, "Việc mới", "Đã làm việc mới.");
  await op(pc, "note", { text: "Ghi nhớ mới" });
  await tell(pc); await laptop.hub.sync();
  const v = await op(laptop, "view");
  assert.deepEqual([v.digests.map((d) => d.title), v.notes.map((n) => n.text)], [["Việc mới"], ["Ghi nhớ mới"]]);
  const again = await laptop.restart();
  await again.hub.sync();
  assert.equal(again.hub.log.add(quiet, { project, type: "import", text: secret }), false, "a program that reads its history again brings nothing back");
  assert.deepEqual((await op(again, "view")).notes.map((n) => n.text), ["Ghi nhớ mới"]);
  assert(pc.hub.log.rows(b.task).length > 3);
});

test("a member has 2 GB, the owner as much as the disk has", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), r = w.room(), { log } = r.hub;
  const role = (v) => {
    const db = new DatabaseSync(join(w.dir, "web.db"));
    db.prepare("UPDATE users SET role=?").run(v);
    db.close();
  };
  const note = (text) => w.web({ op: "note", project, text }), kept = async () => (await w.web({ op: "infra" })).storage;
  // The size of the store as the database tells it. Nobody writes 2 GB here.
  const { db } = log, prepare = db.prepare.bind(db), size = { page_count: 600000, freelist_count: 0, page_size: 4096 };
  db.prepare = (sql) => {
    const name = sql.replace("PRAGMA ", "");
    return name in size ? { get: () => ({ [name]: size[name] }) } : prepare(sql);
  };
  await note("Của chủ máy chủ");
  assert.equal((await kept()).limit, null);
  assert((await kept()).used > share);
  role("member");
  assert.equal((await kept()).limit, share);
  await assert.rejects(note("Hết chỗ"), /2 GB.*Xóa bớt tài liệu, ghi nhớ hoặc tóm tắt cũ/);
  await op(pc, "note", { text: "Viết trên máy lúc hết chỗ" });
  await assert.rejects(pc.hub.sync(), { kind: "full" });
  assert.equal(pc.hub.log.pending > 0, true, "it waits on the machine");
  // Older daily copies go first. The newest one stays.
  const folder = join(log.dir, "backups");
  mkdirSync(folder, { recursive: true });
  for (const day of ["2026-01-01", "2026-01-02", "2026-01-03"]) writeFileSync(join(folder, day + ".sqlite"), Buffer.alloc(5e6));
  size.page_count = Math.floor((share - 8e6) / 4096);
  await note("Bản sao cũ nhường chỗ");
  const left = readdirSync(folder);
  assert(!left.includes("2026-01-01.sqlite") && left.includes("2026-01-03.sqlite"));
  size.page_count = 100;
  await pc.hub.sync();
  assert.equal(pc.hub.log.pending, 0, "it goes as soon as there is room");
  delete db.prepare;
  assert.match(everything(r.hub), /Viết trên máy lúc hết chỗ/);
});

test("the daily copy leaves the search index out and still opens", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), { log } = pc.hub;
  await op(pc, "note", { text: "Nhớ điều này" });
  log.db.exec("CREATE TABLE IF NOT EXISTS e5(id TEXT PRIMARY KEY, v BLOB)");
  await log.snapshot(true);
  const name = readdirSync(join(log.dir, "backups")).find((n) => n.endsWith(".sqlite")), file = join(log.dir, "backups", name);
  const copy = new DatabaseSync(file, { readOnly: true });
  assert.equal(copy.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  assert.equal(copy.prepare("SELECT count(*) n FROM sqlite_master WHERE name='e5'").get().n, 0);
  assert(copy.prepare("SELECT count(*) n FROM log").get().n > 0);
  copy.close();
});

test("what a program wrote in the name of the person is no request, and an older digest with it is written anew", async (t) => {
  const w = await world(t, Hub, true), { log } = w.machine("pc").hub, task = uuid();
  const note = "<task-notification> <task-id>abc</task-id> <output-file>C:\\x</output-file> </task-notification>";
  log.add(task, { project, type: "user", text: "Đổi giá trà đào", title: note });
  log.add(task, { project, type: "answer", source: "codex", text: "Đã đổi." });
  log.add(task, { project, type: "user", text: "[SYSTEM NOTIFICATION - NOT USER INPUT]\n" + note });
  log.add(task, { project, type: "user", text: note });
  log.add(task, { project, type: "answer", source: "codex", text: "Việc nền đã xong." });
  const later = Date.now() + 60000, at = Math.max(...log.rows(task).map((e) => e.at)), tell = () => overdue(log, [project], () => false, "PC", later);
  log.add(uuid(), { project, type: "digest", chat: task, through: at, title: note.slice(0, 90), text: "Yêu cầu gần nhất: " + note });
  const [row, ...more] = tell();
  assert.equal(more.length, 0);
  assert.equal(row[1].title, "Đổi giá trà đào");
  assert.equal(row[1].text, "Yêu cầu gần nhất: Đổi giá trà đào\nKết quả: Việc nền đã xong.");
  log.addAll([row]);
  assert.equal(latest(log).get(task).title, "Đổi giá trà đào");
  assert.deepEqual(tell(), [], "it is written once");
});

test("a Codex talk is named after the request, not after the rules Codex puts before it", async (t) => {
  const w = await world(t, Hub, true), { log } = w.machine("pc").hub, task = uuid();
  const rules = "# AGENTS.md instructions\n\n<INSTRUCTIONS>\n<!-- AI Memory Hub: bắt đầu. -->\n## Bộ nhớ chung của dự án\nĐọc tệp đó.\n</INSTRUCTIONS>",
    place = "<environment_context>\n  <cwd>D:\\Quán trà</cwd>\n  <shell>powershell</shell>\n</environment_context>";
  for (const [role, text] of [["user", rules + "\n" + place], ["user", "Vẽ lại logo"], ["assistant", "Đã vẽ 6 mẫu."]])
    log.add(task, { project, type: "import", source: "codex", role, title: text.slice(0, 110), text });
  assert.equal(threads(log, project).find((x) => x.id === task).title, "Vẽ lại logo");
  // The digest that was written with the wrong name is replaced, once.
  const at = Math.max(...log.rows(task).map((e) => e.at)), tell = () => overdue(log, [project], () => false, "PC", Date.now() + 60000);
  log.add(uuid(), { project, type: "digest", chat: task, through: at, title: rules.replace(/\s+/g, " ").slice(0, 90) + "…", text: "Yêu cầu gần nhất: Vẽ lại logo\nKết quả: Đã vẽ 6 mẫu." });
  const right = () => {
    const [row, ...more] = tell();
    assert.deepEqual([more.length, row[1].title, row[1].text], [0, "Vẽ lại logo", "Yêu cầu gần nhất: Vẽ lại logo\nKết quả: Đã vẽ 6 mẫu."]);
    log.addAll([row]);
    assert.deepEqual(tell(), []);
  };
  right();
  // For an hour a release named it after the second thing Codex puts there.
  log.add(latest(log).get(task).task, { project, type: "digest", chat: task, through: at, title: place.replace(/\s+/g, " ").slice(0, 60) + "…", text: "Yêu cầu gần nhất: Vẽ lại logo" });
  right();
});

test("of a conversation that goes on only the newest digest is kept, on every machine and on the VPS", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), chat = uuid(), other = uuid(), task = uuid();
  const say = (m, n, task = uuid(), of = chat) => m.hub.log.add(task, { project, type: "digest", chat: of, through: n, machine: "PC", title: "Lần " + n, text: "Kết quả: " + n });
  const held = (log) => log.all.filter((e) => e.type === "digest" && e.chat === chat).map((e) => e.title);
  await op(pc, "project");
  say(pc, 1, uuid(), other);
  for (let n = 1; n < 6; n++) {
    say(pc, n, task);
    await pc.hub.sync();
  }
  // The VPS gives a machine that comes later the newest one alone.
  const { ledger, hub: room } = w.room();
  assert.equal(ledger.db.prepare("SELECT count(*) n FROM events WHERE task=?").get(task).n, 1);
  const laptop = w.machine("laptop");
  await laptop.hub.sync();
  assert.deepEqual([held(laptop.hub.log), held(room.log)], [["Lần 5"], ["Lần 5"]]);
  // One that was written while the laptop was off, and is older, changes nothing.
  say(laptop, 3);
  await laptop.hub.sync();
  await pc.hub.sync();
  for (const { log } of [pc.hub, laptop.hub, room]) {
    assert.deepEqual(held(log), ["Lần 5"]);
    assert.equal(log.db.prepare("SELECT count(*) n FROM log").get().n, log.all.length);
    assert.equal(log.pending, 0);
    assert.equal(latest(log).get(other).title, "Lần 1");
  }
  assert.equal(ledger.db.prepare("SELECT count(*) n FROM events").get().n, room.log.all.length);
  // Taken away by the owner it is gone everywhere, and stays so.
  await op(laptop, "digest", { id: latest(laptop.hub.log).get(chat).id });
  await laptop.hub.sync();
  await pc.hub.sync();
  for (const { log } of [pc.hub, laptop.hub, room]) assert.deepEqual([held(log).length, latest(log).get(chat).text], [1, ""]);
});

test("what is told of a conversation", () => {
  assert(shareable({ type: "note" }) && shareable({ type: "erased" }, "delete"));
  for (const type of ["user", "answer", "import", "progress", "lease", "plan", "artifact", "finish"]) assert(!shareable({ type }));
  const rows = [
    { type: "user", at: 1, text: "Sửa giá" },
    { type: "answer", at: 2, text: "Đây:\n```js\nconst a = 1;\n```\nXong. " + "dài ".repeat(400) },
    { type: "finish", at: 3, state: "failed", saved: ["menu.mjs"] },
  ];
  const d = digestOf(rows, { talk: said(rows), title: "Giá", mine });
  assert(!d.text.includes("const a"));
  assert.match(d.text, /^Yêu cầu gần nhất: Sửa giá\nKết quả: Đây: \(mã\) Xong\.[^]*Tệp đã sửa: menu\.mjs\nLượt cuối chưa xong\.$/);
  assert(d.text.length < 1200);
});

test("notes that say the same are shown together, and the owner decides once", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), { log } = pc.hub;
  await op(pc, "project");
  const note = async (text, more) => (await op(pc, "note", { text, ...more })).id;
  const groups = (from = log) => alike(from, project).map((g) => g.map((id) => notesOf(from, project).find((n) => n.id === id).text));
  const early = await note("Luôn trả lời bằng tiếng Việt, ngắn gọn.", { always: true });
  const late = await note("Trả lời bằng tiếng Việt thật ngắn gọn", { shared: true });
  await note("Không dùng màu đỏ cho nút bấm chính");
  await note("Dùng màu đỏ cho nút bấm chính");
  await note("Giá trà đào size M là 30.000");
  await note("Giá trà đào size L là 35.000");
  await note("Quán mở cửa lúc bảy giờ sáng");
  // The newest of each group comes first. Two sizes are two things.
  assert.deepEqual(groups(), [
    ["Dùng màu đỏ cho nút bấm chính", "Không dùng màu đỏ cho nút bấm chính"],
    ["Trả lời bằng tiếng Việt thật ngắn gọn", "Luôn trả lời bằng tiếng Việt, ngắn gọn."],
  ]);
  // What was true for one of them stays true for the one that is kept.
  await op(pc, "note", { keep: late, drop: [early] });
  const kept = notesOf(log, project).find((n) => n.id === late);
  assert.deepEqual([kept.tag, kept.shared, notesOf(log, project).some((n) => n.id === early)], ["Quy tắc", true, false]);
  assert.equal((await op(pc, "view")).dropped[0].id, early, "it can come back");
  // Said to be two things, they are not shown again, on any machine.
  await op(pc, "note", { apart: (await op(pc, "view")).alike[0] });
  assert.deepEqual(groups(), []);
  await pc.hub.sync();
  const room = w.room().hub;
  await room.sync();
  assert.deepEqual([alike(room.log, project), notesOf(room.log, project).length], [[], 6]);
  // Until one of them says something else.
  const red = notesOf(log, project).find((n) => n.text.startsWith("Dùng màu đỏ"));
  await op(pc, "note", { id: red.id, text: "Dùng màu đỏ đậm cho nút bấm chính" });
  assert.equal(groups().length, 1);
  await assert.rejects(op(pc, "note", { keep: late, drop: [late] }), /Chọn/);
  await assert.rejects(op(pc, "note", { apart: [late, uuid()] }), /Không tìm thấy/);
});

test("many notes are compared in a moment", async (t) => {
  const w = await world(t, Hub, true), { log } = w.machine("pc").hub, words = Array.from({ length: 400 }, (_, i) => "từ" + i);
  log.addAll(Array.from({ length: 5000 }, (_, i) => [uuid(), { project, type: "note", status: "accepted", tag: "Bài học", source: "Bạn",
    text: Array.from({ length: 25 }, (_, j) => words[(i * 7919 + j * j * 31 + (i >> 3) * j) % 400]).join(" ") }]));
  const at = performance.now();
  alike(log, project);
  assert(performance.now() - at < 4000);
  const again = performance.now();
  log.add(uuid(), { project, type: "user", text: "Chào" });
  alike(log, project);
  assert(performance.now() - again < 400, "nothing is compared twice");
});

test("projects can go as well, on every machine, and the same name begins anew", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), laptop = w.machine("laptop"), room = w.room().hub;
  const real = Date.now;
  let ahead = 0;
  Date.now = () => real() + ahead;
  t.after(() => (Date.now = real));
  const names = (hub) => [...hub.projects(), ...hub.hidden()].sort(), rows = (hub) => hub.log.all.filter((e) => e.type === "project" && e.project === project).length;
  await op(pc, "project");
  await start(pc); await start(laptop);
  pc.put(project + "/a.js", "let a = 1;"); laptop.put(project + "/b.js", "let b = 1;");
  await op(laptop, "project", { project: "Ẩn đi" });
  await op(laptop, "project", { project: "Ẩn đi", hidden: true });
  await op(pc, "note", { text: secret });
  await laptop.go(2); await pc.go(2); await laptop.go(2);
  assert.deepEqual([names(pc.hub), names(room)], [["Cá nhân", project, "Ẩn đi"].sort(), ["Cá nhân", project, "Ẩn đi"].sort()]);
  ahead += 70000;
  // The PC is off.
  await w.web({ op: "wipe", confirm: true, projects: true });
  await laptop.go(4);
  const gone = (m) => {
    const hub = m.hub ?? m;
    assert.deepEqual([names(hub), rows(hub)], [["Cá nhân"], 0]);
    assert(!everything(hub).includes(secret));
    for (const file of ["work.db", ...readdirSync(join(hub.log.dir, "backups")).map((n) => "backups/" + n)]) {
      const db = new DatabaseSync(join(hub.log.dir, file), { readOnly: true });
      assert.equal(db.prepare("SELECT count(*) n FROM log WHERE json_extract(body,'$.kind')<>'delete'").get().n, hub.log.all.length, file);
      db.close();
    }
  };
  gone(room); gone(laptop);
  assert.equal(w.room().ledger.db.prepare("SELECT count(*) n FROM events WHERE kind<>'delete'").get().n, room.log.all.length);
  // The files stay. Their folder is not a project any more, however long the Hub looks.
  assert.equal(laptop.get(project + "/b.js"), "let b = 1;");
  assert.ok(!Object.values(laptop.hub.bindings).some((b) => b.project === project));
  // A new one of the same name, on a machine whose clock is ten minutes behind.
  ahead -= 600000;
  await op(laptop, "project");
  await op(laptop, "note", { text: "Ghi nhớ mới" });
  ahead += 700000;
  await laptop.go(3);
  assert.equal(laptop.hub.bindings[Object.keys(laptop.hub.bindings).find((k) => laptop.hub.bindings[k].project === project)].folder.toLowerCase(), laptop.file(project).toLowerCase());
  // The PC comes back: the old things go there too, the new project is there.
  for (let i = 0; i < 4; i++) await pc.go();
  for (const m of [pc.hub, room, laptop.hub]) {
    assert.deepEqual([names(m), rows(m)], [["Cá nhân", project].sort(), 1]);
    assert(!everything(m).includes(secret) && everything(m).includes("Ghi nhớ mới"));
  }
  assert.equal(pc.get(project + "/a.js"), "let a = 1;");
  w.boot();
  assert.deepEqual(names(w.room().hub), ["Cá nhân", project].sort());
});
