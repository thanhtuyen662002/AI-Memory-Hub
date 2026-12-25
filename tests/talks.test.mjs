// A conversation on a PC goes on in the session its AI had, also after the Hub
// was closed. Real Hubs, folders on disk, played AIs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { notesOf } from "../agent/memory.mjs";
import { readerTools } from "../agent/reader-tools.mjs";
import { cardIn, cardText, nextCard } from "../agent/card.mjs";
import { stuck } from "../agent/crew-work.mjs";
import { digestList, sharedPages } from "../agent/memory.mjs";
import { windowTalk } from "../agent/window-talk.mjs";
import { Heard, changes, leaves } from "../server/talks.mjs";
import { start, world } from "./pair-world.mjs";
import { person, until } from "./run-world.mjs";
import { talkApps } from "./talk-app.mjs";

const project = "Quán Mây";
const people = [person("Mây"), person("Bơ", "antigravity"), person("Clô", "claudecode", { method: "subscription" })];
const [may, bo, clo] = people;
async function shop(t, answer) {
  const w = await world(t, undefined, true), apps = talkApps(answer);
  const dress = (m) => (Object.assign(m.hub.connector.desk, { launch: apps.launch }), m);
  // One Hub on one PC, with the project in a folder of its own.
  const place = async (name, make = true) => {
    let pc = w.machine(name);
    if (make) await pc.hub.dispatch({ op: "project", project });
    else await pc.hub.sync();
    await start(pc);
    pc.put(project + "/gia.md", "Trà sen: 35 nghìn\n");
    pc.put(project + "/mo-cua.md", "Mở cửa 7 giờ\n");
    await pc.go(2);
    dress(pc).hub.connector.desk.scope(pc.hub.member).save("profiles", people);
    const send = async (text, who, task, more) => {
      const r = await pc.hub.dispatch({ op: "run", project, text, id: randomUUID(), members: [who].flat().map((p) => p.id), target: "cloud", ...(task && { task }), ...more });
      await until(() => !pc.hub.runs.size, "the end of the run");
      const last = pc.hub.log.rows(r.task).findLast((e) => e.type === "finish");
      assert.equal(last.state, "done", JSON.stringify(last));
      return r.task;
    };
    return { send, get pc() { return pc; }, get desk() { return pc.hub.connector.desk; }, async restart() { pc = dress(await pc.restart()); await pc.go(); } };
  };
  const first = await place("pc");
  return Object.defineProperties({ ...w, ...apps, place, send: first.send, restart: first.restart }, { pc: { get: () => first.pc }, desk: { get: () => first.desk } });
}
const last = (r) => r.turns.at(-1);

for (const who of people) test(who.agent + " goes on in its session after the Hub was closed, and hears which files changed", async (t) => {
  const r = await shop(t), task = await r.send("Mã thử là DƯA-41", who), [first] = r.turns;
  assert.match(first.text, /Quyền: chỉ đọc/);
  await r.restart();
  await r.send("Mã là gì?", who, task);
  assert.deepEqual([r.turns.length, last(r).id, last(r).work], [2, first.id, first.work]);
  // Only what is new, not the project and the rights once more.
  assert.match(last(r).text, /\[NGƯỜI DÙNG\]\nMã là gì\?/);
  assert.doesNotMatch(last(r).text, /Quyền: chỉ đọc|Tệp của dự án đã đổi|Trà sen: 35/);
  r.pc.put(project + "/gia.md", "Trà sen: 36 nghìn\n");
  r.pc.put(project + "/mon-moi.md", "Trà nhài\n");
  await r.send("Giá mới?", who, task);
  assert.equal(last(r).id, first.id);
  assert.match(last(r).text, /Tệp của dự án đã đổi từ tin trước của bạn: sửa gia\.md; mới mon-moi\.md\./);
  if (who === bo) assert.match(last(r).text, /Trà sen: 36 nghìn/);
  // Another conversation and another account start their own.
  await r.send("Chào", who);
  await r.send("Còn bạn?", who === may ? clo : may, task);
  assert.equal(new Set(r.turns.map((x) => x.id)).size, 3);
  // The first one is still there, and hears what the other said.
  await r.send("Tiếp nhé", who, task);
  assert.equal(last(r).id, first.id);
  assert.match(last(r).text, /Còn bạn\?/);
  assert.ok(!readdirSync(r.desk.dir).some((n) => n.startsWith("session-")) || who === may);
});

test("a rule or a note that is gone starts a new session, a new one does not", async (t) => {
  const r = await shop(t), rule = (text, always) => r.pc.hub.dispatch({ op: "note", project, text, always });
  await rule("Luôn trả lời ngắn", true);
  const task = await r.send("Một", clo), first = last(r).id;
  await rule("Quán có hai tầng", false);
  await r.send("Hai", clo, task);
  assert.equal(last(r).id, first);
  const drop = async (text) => {
    const { id } = notesOf(r.pc.hub.log, project).find((x) => x.text === text);
    await r.pc.hub.dispatch({ op: "note", project, id, remove: true, confirmed: true });
  };
  await drop("Quán có hai tầng");
  await r.send("Ba", clo, task);
  const second = last(r).id;
  assert.notEqual(second, first);
  assert.doesNotMatch(last(r).text, /hai tầng/);
  await drop("Luôn trả lời ngắn");
  await r.send("Bốn", clo, task);
  assert.ok(![first, second].includes(last(r).id));
  assert.match(last(r).text, /Quyền: chỉ đọc/);
  assert.doesNotMatch(last(r).text, /Luôn trả lời ngắn/);
  // The files of both go as soon as nobody works.
  await r.desk.erase();
  assert.deepEqual(r.kept(), [last(r).id]);
});

for (const who of people) test("a session of " + who.agent + " that is lost, full or of another sign-in is replaced without a word", async (t) => {
  const r = await shop(t), task = await r.send("Một", who), ids = [last(r).id];
  const next = async (text) => (await r.send(text, who, task), ids.push(last(r).id), last(r).text);
  await r.restart();
  r.disk.clear();
  assert.match(await next("Hai"), /Quyền: chỉ đọc[^]*Một[^]*\[NGƯỜI DÙNG\]\nHai/);
  const answers = r.pc.hub.log.rows(task).filter((e) => e.type === "answer");
  assert.ok(answers.length === 2 && answers.every((e) => !e.failed));
  r.state.full = 0.8;
  await next("Ba");
  assert.equal(ids[2], ids[1]);
  r.state.full = 0.1;
  await r.restart();
  assert.match(await next("Bốn"), /Quyền: chỉ đọc/);
  r.desk.update(r.desk.scope(r.pc.hub.member), who.id, { version: randomUUID() });
  await next("Năm");
  assert.equal(new Set(ids).size, 4);
  await r.desk.erase();
  assert.deepEqual(r.kept(), [ids.at(-1)]);
});

test("nothing of a session stays when its conversation is deleted, and helpers leave none", async (t) => {
  let asked = false;
  const r = await shop(t, ({ text }) => (!asked && (asked = true) ? 'Để tôi hỏi.\n```hub\n{"spawn":[{"name":"Đếm món","task":"Đếm số món"}]}\n```' : /trợ lý do/.test(text) ? "Có 1 món." : "Xong."));
  const task = await r.send("Đếm giúp", clo);
  // The lead goes on in its own session, although its helper needed the place.
  assert.deepEqual([r.turns.length, r.turns[2].id], [3, r.turns[0].id]);
  assert.equal(r.kept().length, 2);
  await r.desk.erase();
  assert.equal(r.kept().length, 1);
  assert.ok(readdirSync(r.desk.dir).some((n) => /^talk-/.test(n)));
  await r.pc.hub.dispatch({ op: "delete", project, task, confirmed: true });
  assert.ok(!readdirSync(r.desk.dir).some((n) => /^talk-/.test(n)));
  await r.desk.erase();
  assert.deepEqual([r.kept().length, r.desk.talks().rows], [0, []]);
});

test("Codex reads the project with the tools of the Hub, and nothing else", async (t) => {
  const seen = [];
  const r = await shop(t, async ({ tool }) => {
    for (const [name, args, space] of [["hub_list", { folder: "", offset: 0 }], ["hub_find", { query: "trà SEN", folder: "" }], ["hub_read", { path: "gia.md", line: 1 }], ["hub_read", { path: "../../talks.enc", line: 1 }], ["hub_read", { path: "gia.md", line: 1 }, "other"], ["exec", {}]])
      seen.push(await tool(name, args, space));
    return "Đã xem.";
  });
  await r.send("Xem giá", may);
  const said = (i) => seen[i].contentItems[0].text;
  assert.match(said(0), /gia\.md\nmo-cua\.md/);
  assert.equal(said(1), "gia.md:1: Trà sen: 35 nghìn");
  assert.match(said(2), /^gia\.md, 2 dòng\n1\tTrà sen: 35 nghìn/);
  assert.deepEqual([seen[3].success, said(3), seen[4].code, seen[5].success], [false, "Chỉ đọc được trong dự án.", -32602, false]);
  assert.match(last(r).text, /Lệnh bị khóa ở đây/);
});

test("the reader stays in its folder and gives long files in parts", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hub-reader-")), root = join(dir, "work");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(root, "src"), { recursive: true });
  mkdirSync(join(dir, "ngoai"));
  writeFileSync(join(dir, "ngoai", "bi-mat.txt"), "kín");
  symlinkSync(join(dir, "ngoai"), join(root, "loi"), "junction");
  writeFileSync(join(root, "src", "dài.txt"), Array.from({ length: 5000 }, (_, i) => "dòng số " + (i + 1)).join("\n"));
  const { call } = readerTools(root), read = (path, line = 1) => call("hub_read", { path, line });
  for (const path of ["loi/bi-mat.txt", "../ngoai/bi-mat.txt", join(dir, "ngoai", "bi-mat.txt"), "C:/Windows/win.ini"]) assert.equal((await read(path)).success, false, path);
  assert.equal((await call("hub_list", { folder: "", offset: 0 })).text, "1 tệp.\nsrc/dài.txt");
  assert.equal((await read(join(root, "src", "dài.txt"))).success, true);
  let line = 1, got = 0;
  for (let i = 0; line && i < 20; i++) {
    const { text } = await read("/src/dài.txt", line);
    got += (text.match(/^\d+\tdòng số/gm) || []).length;
    line = Number(/Còn nữa: line (\d+)/.exec(text)?.[1]);
  }
  assert.equal(got, 5000);
  assert.match((await call("hub_find", { query: "dòng số 4999", folder: "src" })).text, /^src\/dài\.txt:4999: dòng số 4999$/);
  for (const [name, args] of [["hub_read", { path: "x" }], ["constructor", {}], ["hub_list", null]]) assert.equal((await call(name, args)).success, false);
});

test("what was heard is kept as marks, and what no longer holds is told again", () => {
  const h = new Heard();
  h.settle(["quy tắc A", "quy tắc B"]);
  ["quy tắc A", "quy tắc B"].forEach((x) => h.add(x));
  const again = new Heard(JSON.parse(JSON.stringify(h)));
  assert.ok(!JSON.stringify(h).includes("quy tắc") && again.has("quy tắc B"));
  again.settle(["quy tắc A"]);
  assert.deepEqual([again.has("quy tắc A"), again.has("quy tắc B"), again.size], [true, false, 1]);
  const old = leaves([{ path: "a", text: "1" }, { path: "b", text: "1" }]);
  assert.equal(changes(old, old), "");
  assert.match(changes(old, leaves([{ path: "a", text: "2" }, { path: "c", text: "1" }])), /sửa a; mới c; đã xóa b\./);
});

test("rows of a database do not stay in a session", async (t) => {
  let asked = false;
  const r = await shop(t, () => (asked ? "Giá là 42." : ((asked = true), '{"hub_sql":{"query":"SELECT * FROM dbo.Mon WHERE Id = 1","expected":""}}')));
  const task = await r.send("Một", may), first = last(r).id;
  asked = false;
  r.desk.database.tools = () => async () => '{"rows":[{"Gia":42}]}';
  // The project has a database now. Asking it nothing changes nothing.
  asked = true;
  await r.send("Hai", may, task);
  assert.equal(last(r).id, first);
  asked = false;
  await r.send("Giá món 1?", may, task);
  assert.match(last(r).text, /"Gia":42/);
  assert.equal(last(r).id, first);
  await r.desk.erase();
  assert.deepEqual(r.kept(), []);
  await r.send("Ba", may, task);
  assert.notEqual(last(r).id, first);
});

// The digest is made a little after the last word.
const tell = async (hub) => {
  const real = Date.now;
  Date.now = () => real() + 60000;
  try {
    hub.told = undefined;
    hub.digest();
  } finally {
    Date.now = real;
  }
  await hub.sync();
};

test("a work of 30 steps goes on over sessions, accounts, AIs and machines, and no step is done twice", async (t) => {
  const did = [], steps = Array.from({ length: 30 }, (_, i) => "Bước " + (i + 1) + " của bảng giá");
  // It knows nothing but what it is told: it does the first step that is left.
  const own = new Map();
  const r = await shop(t, ({ text, id }) => {
    const card = /# Thẻ việc[^]*?(?=\n# |\n\[NGƯỜI DÙNG\]|$)/.exec(text)?.[0];
    const left = card ? [...(/Còn lại, theo thứ tự:\n((?:- .*\n?)*)/.exec(card)?.[1] || "").matchAll(/^- (.*)$/gm)].map((m) => m[1]) : own.get(id) || steps;
    const [now, ...rest] = left;
    did.push(now);
    own.set(id, rest);
    return "Xong " + now + ".\n```hub\n" + JSON.stringify({ card: { goal: "Làm lại bảng giá", ...(did.length === 1 && { decided: ["Giá tính theo nghìn đồng"] }), done: [now], left: rest } }) + "\n```";
  });
  const laptop = await r.place("laptop", false);
  let here = r, task;
  for (let i = 0; i < 30; i++) {
    r.state.full = i % 7 === 6 ? 0.7 : i % 4 === 3 ? 0.3 : 0.1;
    if (i === 12) await here.restart();
    if (i === 10 || i === 20) {
      // The other machine goes on from the card in the shared memory.
      await tell(here.pc.hub);
      const to = here === r ? laptop : r;
      await to.pc.hub.sync();
      const [d] = digestList(to.pc.hub.log, project);
      assert.match(d.text, new RegExp("Đã xong " + i + " việc"));
      assert.ok(d.goes, "it can go on here");
      ({ task } = await to.pc.hub.dispatch({ op: "carry", project, id: d.id }));
      here = to;
    }
    task = await here.send(i ? "Làm tiếp" : "Làm lại bảng giá theo 30 bước", people[Math.floor(i / 5) % 3], task);
  }
  assert.deepEqual(did, steps);
  assert.ok(new Set(r.turns.map((x) => x.id)).size > 8);
  const { card } = (await here.pc.hub.dispatch({ op: "view", project, task })).card ? here.pc.hub.state(project, task).card : {};
  assert.deepEqual([card.done, card.left, card.decided, card.goal], [steps, undefined, ["Giá tính theo nghìn đồng"], "Làm lại bảng giá"]);
  // What was said stays where it was said. The card goes everywhere.
  await tell(here.pc.hub);
  assert.ok(!r.room().hub.log.all.some((e) => ["user", "answer", "card"].includes(e.type)));
  // Back in the first conversation the newer card counts.
  await laptop.pc.hub.sync();
  const old = laptop.pc.hub.log.all.find((e) => e.type === "card").task;
  assert.equal(laptop.pc.hub.state(project, old).card.card.done.length, 30);
});

test("the card keeps what is done, and the Hub adds what it saw", () => {
  let card = nextCard(undefined, { goal: "A", done: ["Một"], left: ["Hai", "Ba"], files: ["a.js"], extra: "x", check: 5 });
  card = nextCard(card, { done: ["hai."], files: ["b.js"] });
  assert.deepEqual(card, { goal: "A", done: ["Một", "hai."], left: ["Ba"], files: ["b.js", "a.js"] });
  assert.deepEqual(nextCard(card, { left: [] }).left, undefined);
  assert.equal(nextCard(card, "x"), card);
  const many = (n) => ({ done: Array.from({ length: 100 }, (_, i) => "v" + n + i) });
  assert.equal(nextCard(nextCard(card, many("a")), many("b")).earlier, 82);
  const at = Date.UTC(2026, 11, 25);
  const seen = cardIn([{ type: "answer", card, at }, { type: "plan", text: "Đổi giá trà", at }, { type: "test", ok: true, at }, { type: "finish", state: "done", saved: ["gia.md"], at: at + 5 }]);
  assert.deepEqual([seen.at, seen.card.checked, seen.card.done.at(-1), seen.card.files[0]], [at + 5, "Đạt, 25/12/2026", "Đã lưu: Đổi giá trà", "gia.md"]);
  assert.match(cardText(seen.card), /Đã xong, không làm lại:\n- Một\n- hai\.\n- Đã lưu: Đổi giá trà\nCòn lại, theo thứ tự:\n- Ba/);
});

test("two edits that went wrong start a new session, once", async (t) => {
  const row = (type, run, more) => ({ type, run, ...more }), bad = (run, state = "failed") => [row("start", run, { write: true }), row("finish", run, { state })];
  assert.deepEqual([bad("a"), [...bad("a"), ...bad("b", "cancelled")], [...bad("a"), ...bad("b", "unverified")], [...bad("a"), ...bad("b"), row("start", "c")], [...bad("a"), ...bad("b"), row("finish", "b", { saved: ["x"], state: "done" })]].map(stuck), [false, false, true, false, false]);
  const r = await shop(t), task = await r.send("Một", may), first = last(r).id;
  r.pc.hub.log.addAll([...bad("a"), ...bad("b")].map((e) => [task, { project, ...e }]));
  await r.send("Hai", may, task);
  assert.notEqual(last(r).id, first);
  const second = last(r).id;
  await r.send("Ba", may, task);
  assert.equal(last(r).id, second);
});

test("work in the window with full rights comes into the memory of the project", async (t) => {
  const r = await shop(t), { hub } = r.pc, folder = hub.connector.binding(project), d = r.desk;
  const opts = { project, folder, device: hub.log.device, warning: true, level: "full" };
  const when = (ms) => new Date(Date.now() + ms).toISOString();
  const at = { codex: (home) => [join(home, ".codex", "sessions", "2026", "12", "25"), "rollout-2026-12-25T10-00-00-" + randomUUID() + ".jsonl", (role, text, time) => ({ timestamp: time, type: "response_item", payload: { type: "message", role, content: [{ type: role === "user" ? "input_text" : "output_text", text }] } })],
    claudecode: (home) => [join(home, ".claude", "projects", "x"), randomUUID() + ".jsonl", (role, text, time) => ({ type: role, uuid: randomUUID(), timestamp: time, message: { role, content: text } })],
    antigravity: (home) => [join(home, ".gemini", "antigravity-cli", "brain", randomUUID(), ".system_generated", "logs"), "transcript.jsonl", (role, text, time) => ({ type: role === "user" ? "USER_INPUT" : "PLANNER_RESPONSE", created_at: time, content: text })] };
  for (const who of people) {
    await d.selectAccess({ ...opts, profile: who.id }, async () => true, async (p) => {
      const [dir, name, line] = at[p.agent](d.options(d.scope(d.actor), p, folder).home);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, name), [["user", "Chuyện cũ", when(-3600000)], ["user", "Thêm trà nhài cho " + p.agent, when(5)], ["assistant", "Đã thêm vào " + p.agent + ".md", when(9)]].map((x) => JSON.stringify(line(...x))).join("\n"));
      r.pc.put(project + "/" + p.agent + ".md", "Trà nhài\n");
    });
    const { rows } = await hub.dispatch({ op: "view", project, task: hub.log.all.findLast((e) => e.window).task });
    assert.deepEqual(rows.filter((e) => e.type === "import").map((e) => e.text), ["Thêm trà nhài cho " + who.agent, "Đã thêm vào " + who.agent + ".md"]);
    assert.deepEqual(rows.at(-1).saved, [who.agent + ".md"]);
  }
  await tell(hub);
  assert.equal(digestList(hub.log, project).filter((e) => /Tệp đã sửa: /.test(e.text)).length, 3);
  assert.match(JSON.stringify(sharedPages(hub.log, project)), /trà nhài cho antigravity/);
  // Nothing was said that can be read, so the files alone are told.
  const task = windowTalk(hub.log, { project, source: "codex", alias: "Mây", home: join(r.desk.dir, "none"), since: Date.now(), paths: ["a.md"] });
  assert.match(hub.log.rows(task).find((e) => e.type === "answer").text, /1 tệp đã đổi trong cửa sổ Codex/);
});
