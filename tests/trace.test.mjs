// Ends of conversations that the VPS keeps small, and the way back from a file
// or a note to the turn it came from. Two PCs, played AIs, invented data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID as uuid } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hub } from "../agent/hub.mjs";
import { commitOf } from "../agent/trace.mjs";
import { windowTalk } from "../agent/window-talk.mjs";
import { Ledger, packed, unpacked } from "../server/ledger.mjs";
import { world } from "./pair-world.mjs";
import { Vps, until } from "./run-world.mjs";

const project = "Quán Mây", day = 86400000;
const op = (m, name, more) => m.hub.dispatch({ op: name, project, ...more });
const digest = (m, chat, text) => m.hub.log.addAll([[uuid(), { project, type: "digest", chat, through: 1, machine: "PC", source: "Hub", title: text, text }]]);
const count = (db, table) => db.prepare("SELECT count(*) n FROM " + table).get().n;

test("a machine that was away for long does not bring back what was deleted", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc");
  let laptop = w.machine("laptop");
  await op(pc, "project");
  const chats = Array.from({ length: 12 }, () => uuid()), notes = [];
  for (const [i, chat] of chats.entries()) digest(pc, chat, "Việc số " + i);
  for (const text of ["Bí mật cũ", "Giá cà phê 25"]) notes.push((await op(pc, "note", { text })).id);
  await pc.hub.sync(); await laptop.hub.sync();
  const all = (m) => JSON.stringify(m.hub.log.all), rows = (m) => m.hub.log.all.filter((e) => e.type === "digest").map((e) => e.task);
  assert.match(all(laptop), /Việc số 11.*Bí mật cũ|Bí mật cũ.*Việc số 11/s);
  // The laptop is off. It has something of its own that never left it: more words
  // in a conversation that will be gone, and a new note.
  const doomed = rows(pc).slice(0, 10);
  laptop.hub.log.add(doomed[0], { project, type: "note", text: "Viết thêm vào việc đã xóa", status: "accepted" });
  await laptop.hub.dispatch({ op: "note", project, text: "Ghi khi không có mạng" }).catch(() => {});
  assert.ok(laptop.hub.log.pending >= 1);
  w.net.down = true;
  laptop = await laptop.restart();
  w.net.down = false;
  pc.hub.log.addAll(doomed.map((task) => [task, { project, type: "erased" }, { kind: "delete" }]));
  await pc.hub.sync();
  const room = w.room();
  await room.hub.sync();
  assert.deepEqual([count(room.ledger.db, "ended"), count(room.ledger.db, "erased")], [0, 10]);
  // The next day, and forty-five days later. The PC is on, the laptop is not.
  w.net.later = day;
  await pc.hub.sync();
  w.net.later = 45 * day;
  digest(pc, uuid(), "Việc mới");
  await pc.hub.sync();
  // The newest event always stays. One more day, and it is not the newest.
  w.net.later = 46 * day;
  await pc.hub.sync();
  assert.deepEqual([count(room.ledger.db, "ended"), count(room.ledger.db, "erased")], [10, 0]);
  assert.equal(room.ledger.db.prepare("SELECT count(*) n FROM events WHERE kind='delete'").get().n, 0);
  assert.equal(room.hub.log.db.prepare("SELECT count(*) n FROM log WHERE body LIKE '%\"kind\":\"delete\"%'").get().n, 0);

  await laptop.hub.sync(); await laptop.hub.sync();
  for (const m of [laptop, pc, { hub: room.hub }]) {
    assert.deepEqual(doomed.filter((task) => m.hub.log.rows(task).length), []);
    assert.doesNotMatch(all(m), /Viết thêm vào việc đã xóa|Việc số 0"/);
  }
  assert.match(all(laptop), /Việc mới/);
  assert.match(all(laptop), /Việc số 11/);
  assert.equal(laptop.hub.log.pending, 0);
  // Told once, not with every question.
  const { cursor } = laptop.hub.log;
  assert.ok(cursor >= room.ledger.floor && room.ledger.floor > 0);
  // It holds after a restart of the VPS too, and for a second end of the same.
  w.boot();
  const again = w.room();
  assert.ok(doomed.every((task) => again.hub.log.deleted.has(task)));
  assert.deepEqual(again.ledger.push(pc.hub.log.make(doomed[1], { project, type: "digest", text: "x" })), { deleted: true });
  // A new machine starts from nothing and ends at the same place.
  await pc.hub.sync();
  assert.deepEqual(rows(laptop).sort(), rows(pc).sort());
});

test("ends are merged after a month, and the newest event stays", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hub-ledger-"));
  const l = new Ledger(dir), now = 20000 * day, row = (task, kind = "entry") => ({ id: uuid(), task, kind, base: 0, device: uuid(), blob: "AAAA" });
  t.after(() => (l.db.close(), rmSync(dir, { recursive: true, force: true })));
  const task = uuid();
  assert.equal(unpacked(packed(task)), task);
  assert.equal(packed("x"), null);
  l.push(row(task));
  l.push(row(task, "delete"));
  assert.deepEqual([l.merge(now), l.merge(now + 29 * day), l.merge(now + 31 * day)], [0, 0, 0], "the last event stays");
  l.push(row(uuid()));
  assert.equal(l.merge(now + 32 * day), 1);
  assert.equal(l.merge(now + 63 * day), 0);
  assert.deepEqual([l.ended, l.floor, l.push(row(task)), l.sync({ cursor: 0, batch: [] }).items.length], [[task], 2, { deleted: true }, 1]);
});

test("a file and a note lead back to their turn", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), laptop = w.machine("laptop"), vps = new Vps(), { desk } = pc.hub.connector;
  desk.ask = async (op, args) => vps.handle({ op, ...args });
  desk.knows = () => true;
  await op(pc, "project");
  const say = async (text, answer, more) => {
    const a = { task: uuid(), id: uuid(), new: true, text, members: [] }, n = vps.jobs.size;
    await op(pc, "run", a);
    await until(() => vps.jobs.size > n && vps.job, "the job");
    vps.job.answer(answer, more);
    await until(() => !pc.hub.runs.size, "the end");
    return a;
  };
  const a = await say("Giá trà sữa?", "Ba mươi nghìn.", { title: "Giá trà sữa", remember: [{ text: "Trà sữa giá 30 nghìn", always: false }] });
  await say("Còn cà phê?", "Hai mươi lăm.");
  const [note] = (await op(pc, "view")).notes, { turns: [turn], ...rest } = await op(pc, "trace", { note: note.id });
  assert.deepEqual([turn.task, turn.title, turn.pc, turn.people.length, rest.by !== undefined], [a.task, "Giá trà sữa", pc.hub.connector.cfg.name, 1, true]);
  // The files of two pieces of work.
  const save = (saved, more) => pc.hub.log.add(a.task, { project, run: uuid(), type: "finish", state: "done", text: "Đã lưu", saved, trace: { folder: "D:\\Quán", commit: "a".repeat(40), sessions: [{ agent: "codex", id: uuid() }] }, ...more });
  save(["src/gia.ts", "menu.md"]);
  const last = save(["SRC/gia.ts"]);
  pc.hub.log.add(a.task, { project, type: "undone", ref: last });
  const list = await op(pc, "trace", {});
  assert.deepEqual([list.count, list.files.map((f) => [f.path, f.turns])], [2, [["SRC/gia.ts", 2], ["menu.md", 1]]]);
  const { turns } = await op(pc, "trace", { path: "src\\gia.ts" });
  assert.deepEqual(turns.map((x) => [x.undone, x.folder, x.sessions.length, x.commit.length]), [[true, "D:\\Quán", 1, 40], [undefined, "D:\\Quán", 1, 40]]);
  // None of it leaves the PC. There the note says where to look.
  await pc.hub.sync(); await laptop.hub.sync();
  assert.doesNotMatch(JSON.stringify(laptop.hub.log.all), /D:\\\\Quán|"trace"/);
  assert.deepEqual([(await op(laptop, "trace", { note: note.id })).turns, (await op(laptop, "trace", { note: note.id })).machine], [[], true]);
  // The window with full rights is a turn as well.
  const task = windowTalk(pc.hub.log, { project, source: "codex", alias: "Mây", home: join(w.dir, "home-pc"), since: Date.now(), paths: ["cua-so.txt"], trace: { folder: "D:\\Quán" } });
  const [open] = (await op(pc, "trace", { path: "cua-so.txt" })).turns;
  assert.deepEqual([open.task, open.window, open.folder, open.people[0].name], [task, true, "D:\\Quán", "Mây"]);
});

test("the commit a folder stands on is read without starting Git", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hub-commit-"));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  assert.equal(commitOf(join(dir, "none")), undefined);
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", windowsHide: true, env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(dir, "empty") } }).trim();
  git("init", "-q", "-b", "main", "--template=");
  assert.equal(commitOf(dir), undefined, "no commit yet");
  writeFileSync(join(dir, "a.txt"), "a");
  git("add", "a.txt");
  git("-c", "user.name=Trial", "-c", "user.email=trial@example.test", "commit", "-qm", "Demo");
  const head = git("rev-parse", "HEAD");
  mkdirSync(join(dir, "sub"));
  assert.deepEqual([commitOf(dir), commitOf(join(dir, "sub"))], [head, head]);
  git("pack-refs", "--all");
  assert.equal(commitOf(dir), head);
  git("worktree", "add", "-q", "-b", "other", join(dir, "tree"));
  assert.equal(commitOf(join(dir, "tree")), head);
  git("checkout", "-q", "--detach");
  assert.equal(commitOf(dir), head);
});
