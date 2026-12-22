import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { Engine } from "../server/engine.mjs";
import { digest, revision } from "../server/files.mjs";
import { roomPool } from "../server/room.mjs";
import { RAW } from "../server/sandbox.mjs";
import { codexApp } from "./codex-app.mjs";

const hub = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";
const has = (text, ...parts) => parts.forEach((p) => assert(text.includes(p), p + "\n--- not in ---\n" + text));
// The engine with invented accounts and AIs that answer from `reply`.
async function engineRoom(t, reply, change = {}, files = []) {
  const dir = mkdtempSync(join(tmpdir(), "crew-engine-"));
  const actor = randomUUID(), calls = [];
  const profiles = [["Mây", "codex", "browser"], ["Bơ", "codex", "browser"], ["An", "codex", "api"], ["Mochi", "antigravity", "device"]]
    .map(([name, agent, method]) => ({ id: randomUUID(), name, agent, method, state: "ready", ...(method === "api" && { key: "private-api-key" }) }));
  const engine = new Engine(dir, randomBytes(32).toString("hex"), async (opts, seat, prompt) => {
    const name = profiles.find((p) => p.id === basename(opts.home)).name;
    calls.push({ name, models: opts.models, prompt, key: opts.key, accessToken: opts.accessToken });
    const said = await reply({ name, prompt, n: calls.length, op, opts, seat });
    return typeof said === "string" ? { text: said } : said;
  });
  t.after(() => {
    engine.warm.end(() => true);
    rmSync(dir, { recursive: true, force: true });
  });
  const s = engine.scope(actor), op = (name, args) => engine.handle(actor, { op: name, project: "A", ...args });
  s.save("profiles", profiles);
  if (files.length) s.save("work-" + digest("A"), files);
  const job = randomUUID();
  const start = { agent: "codex", profileId: profiles[0].id, prompt: "hỏi", task: randomUUID(), job, base: revision(files), write: false,
    models: {}, crew: { members: [profiles[0].id], limit: 8, auto: true, plans: 2, context: "{}", ...change } };
  const folders = () => readdirSync(s.root).filter((n) => n.startsWith("session-"));
  // Sends one more message in the same conversation and waits for the result.
  const ask = async (prompt, crew = {}, top = {}) => {
    const id = randomUUID();
    await op("start", { ...start, ...top, job: id, prompt, crew: { ...start.crew, ...crew } });
    return settle(op, id);
  };
  return { engine, op, job, start, calls, profiles, actor, s, folders, ask };
}
const settle = async (op, job) => {
  for (;;) {
    const j = await op("poll", { job });
    if (j.status !== "running") return j;
    await delay(4);
  }
};

test("Engine room streams events, takes messages and leaves paid accounts out", async (t) => {
  let release;
  const gate = new Promise((ok) => (release = ok));
  const r = await engineRoom(t, async ({ n, prompt }) => {
    if (n === 1) {
      assert(!prompt.includes('"@An"') && prompt.includes('"@Bơ"') && !prompt.includes("private-api-key"));
      return hub({ spawn: [{ name: "Đếm", task: "đếm", account: "a2", model: "gpt-6-luna", effort: "low" }] });
    }
    if (n === 2) return await gate, "bảy";
    return n === 3 ? (assert(prompt.includes("nhanh lên")), "Đang chờ.") : (assert(prompt.includes("bảy")), "Bảy.");
  });
  await r.op("start", r.start);
  while (r.calls.length < 2) await delay(2);
  const live = await r.op("poll", { job: r.job });
  assert.deepEqual(live.crew.members.map((m) => [m.tag, m.state, m.task]), [["Mây", "waiting", undefined], ["Mây_1", "working", "đếm"]]);
  assert.deepEqual((await r.op("poll", { job: r.job, since: 1 })).events, []);
  assert.deepEqual(await r.op("say", { job: r.job, text: "nhanh lên" }), { to: "Mây" });
  await assert.rejects(r.op("say", { job: r.job, text: "x", project: "B" }));
  while (r.calls.length < 3) await delay(2);
  release();
  const j = await settle(r.op, r.job);
  assert.deepEqual([j.status, j.summary.text, j.summary.turns], ["done", "Bảy.", 4]);
  assert.deepEqual([r.calls[1].name, r.calls[1].models.codex.model], ["Bơ", "gpt-6-luna"]);
  await assert.rejects(r.op("say", { job: r.job, text: "muộn" }), /vừa kết thúc/);
  assert.deepEqual(r.folders(), []);
});

test("Engine room refuses forged members, limits and rights, and stops cleanly", async (t) => {
  const r = await engineRoom(t, () => new Promise(() => {}));
  const start = (change, top = {}) => r.op("start", { ...r.start, ...top, crew: { ...r.start.crew, ...change } });
  const [me] = r.start.crew.members;
  for (const change of [{ members: [me, me] }, { members: [randomUUID()] }, { members: "x" }, { limit: 1 }, { limit: 17 }, { auto: "yes" }, { context: 1 }])
    await assert.rejects(start(change));
  await assert.rejects(start({}, { write: true }));
  await assert.rejects(r.op("start", { ...r.start, tuning: { model: "--x" } }));
  await r.op("start", r.start);
  while (!r.calls.length) await delay(2);
  await r.op("stop", { job: r.job });
  const pending = r.engine.jobs.get(r.actor + r.job);
  assert(pending.cancelled && pending.crew.stopped);
  while (pending.status === "running") await delay(2);
  assert.deepEqual([pending.status, r.folders()], ["cancelled", []]);
});

test("Each account signs in with its own credential inside a room", async (t) => {
  const r = await engineRoom(t, ({ n }) => n === 1 ? hub({ spawn: [{ name: "a", task: "b", account: "a3" }, { name: "c", task: "d", account: "a2" }] }) : "ok");
  const [may, bo, an] = r.profiles;
  Object.assign(bo, { method: "token", token: "sample-token" });
  r.s.save("profiles", r.profiles);
  // The user named both Mây and the paid account.
  const j = await r.ask("hỏi", { members: [may.id, an.id] });
  assert.equal(j.status, "done", j.error);
  const used = (name) => r.calls.filter((c) => c.name === name).map((c) => [c.key, c.accessToken]);
  assert(used("Mây").every(([k, a]) => k === undefined && a === undefined));
  assert(used("An").length && used("An").every(([k, a]) => k === "private-api-key" && a === undefined));
  assert(used("Bơ").length && used("Bơ").every(([k, a]) => k === undefined && a === "sample-token"));
  assert(!JSON.stringify([j, r.calls.map((c) => c.prompt)]).match(/private-api-key|sample-token/));
});

test("Without a name the Hub picks the lead in a fixed order and never a paid one", () => {
  const p = (id, more) => ({ id, name: id, tag: id, agent: "codex", method: "device", state: "ready", enabled: true, ...more });
  const later = Date.now() + 3600000, blocked = { blocked: later };
  const [a, b, c, api] = [p("a"), p("b"), p("c", { agent: "antigravity" }), p("api", { method: "api", agent: "claudecode" })];
  const routes = { antigravity: { primary: "c" }, codex: { primary: "b", backup: "api" } };
  const lead = (all, r, last) => roomPool(all, r, [], last).members;
  assert.deepEqual(lead([a, b, c, api], routes, "a"), ["a"]);
  assert.deepEqual(lead([a, b, c, api], routes), ["b"]);
  assert.deepEqual(lead([a, { ...b, ...blocked }, c, api], routes), ["c"]);
  assert.deepEqual(lead([a, { ...b, enabled: false }, { ...c, state: "login" }, api], routes, "api"), ["a"]);
  assert.deepEqual(lead([a, b], undefined, "gone"), ["a"]);
  assert.deepEqual(roomPool([a, b, c, api], routes, ["c", "api"]).pool.map((x) => x.id), ["c", "api", "a", "b"]);
  assert(!roomPool([a, b, api], routes, []).pool.includes(api));
  assert.throws(() => roomPool([a, { ...b, state: "login" }], routes, ["b"]), /không còn khả dụng/);
  // All have run out: the backup the user chose, or the hour when one is back.
  const out = [{ ...a, ...blocked }, { ...b, blocked: later + 60000 }];
  const spare = roomPool([...out, api], routes, []);
  assert.deepEqual([spare.members, spare.instead], [["api"], "Các tài khoản khác đã hết hạn mức nên tài khoản dự phòng api trả lời."]);
  assert.throws(() => roomPool([...out, api], {}, []), (e) => e.kind === "quota" && /lúc \d\d:\d\d/.test(e.message));
  assert.throws(() => roomPool([api], {}, []), (e) => !e.kind && e.message.includes("tính phí theo lượt"));
  assert.throws(() => roomPool([], {}, []), (e) => e.kind === "login");
});

test("The backup account answers only when quota ends the others in the middle of a run", async (t) => {
  const quota = () => { throw Object.assign(Error("QUOTA"), { kind: "quota" }); };
  const r = await engineRoom(t, ({ name }) => (name === "An" ? "Trả lời." : quota()), { members: [] });
  r.s.save("routes", { ["work-" + digest("A")]: { codex: { primary: r.profiles[1].id, backup: r.profiles[2].id } } });
  const j = await r.ask("hỏi");
  assert.deepEqual([j.summary.text, j.summary.lead], ["Bơ, Mây, Mochi đã hết hạn mức nên tài khoản dự phòng An trả lời thay.\n\nTrả lời.", r.profiles[2].id]);
  // All three are blocked now, so the next message goes to the backup at once.
  assert.equal((await r.ask("nữa")).summary.text, "Các tài khoản khác đã hết hạn mức nên tài khoản dự phòng An trả lời.\n\nTrả lời.");
  const named = await r.ask("hỏi Bơ", { members: [r.profiles[1].id] });
  assert.deepEqual([named.status, named.kind, named.account], ["error", "quota", "Bơ"]);
});

test("Conversation, memories and a long file lie next to the project, and nothing hidden is silent", async (t) => {
  const secret = "sk-proj-" + "Nn3Bb5Vv7Cc9Xx1Zz2Ll4Kk6", long = "dòng dữ liệu\n".repeat(5000);
  const project = [{ path: "hub/a.ts", text: "export {};" }, { path: "src/key.ts", text: 'export const k = "' + secret + '";' }];
  const seen = [];
  const r = await engineRoom(t, ({ opts, prompt }) => {
    const at = join(opts.work, "hub_");
    seen.push({ prompt, names: readdirSync(at).sort(), texts: readdirSync(at).map((n) => readFileSync(join(at, n), "utf8")), all: readdirSync(opts.work).sort() });
    return "ok";
  }, { context: JSON.stringify({ memory: "# Quy tắc của chủ dự án\n- Trả lời ngắn " + secret, history: "Cả cuộc trò chuyện", notes: "Mọi ghi nhớ", file: { name: "bảng số.txt", text: long + secret } }) }, project);
  await r.ask("xem giúp");
  const [{ prompt, names, texts, all }] = seen;
  assert.deepEqual([names, all], [["bảng số.txt", "ghi-chu.md", "lich-su.md"], ["hub", "hub_"]]);
  has(prompt, "hub_/lich-su.md", "hub_/ghi-chu.md", "hub_/bảng số.txt", "- Trả lời ngắn", 'Tệp người dùng gửi kèm, "bảng số.txt"', "[…]", "src/key.ts (có khóa hoặc mật khẩu ở dòng 1)");
  assert(!JSON.stringify([prompt, texts]).includes(secret) && prompt.length < 60000);
  assert.deepEqual(r.folders(), []);
});

test("A secret in an answer never reaches a reply, the history or a file", async (t) => {
  const secret = "sk-proj-" + "Hh8Gg6Ff4Dd2Ss1Aa3Pp5Oo7";
  const r = await engineRoom(t, ({ n }) => {
    const raw = n === 1 ? "Tìm thấy " + secret + hub({ spawn: [{ name: "a", task: "xem " + secret }] }) : "Khóa " + secret + " nằm ở dòng 2.";
    return { text: raw.replaceAll(secret, "[ĐÃ ẨN]"), [RAW]: raw };
  });
  const j = await r.ask("tìm khóa");
  assert.equal(j.status, "done", j.error);
  has(j.summary.text, "nằm ở dòng 2.");
  const stored = readdirSync(r.s.root).filter((n) => n.endsWith(".enc")).map((n) => r.s.load(n.slice(0, -4)));
  assert(stored.length > 2 && !JSON.stringify([j, stored, r.calls]).includes(secret));
});

test("A model an account refused is left out for a day, its level stays", async (t) => {
  const r = await engineRoom(t, ({ opts }) => {
    if (opts.models.codex.model) throw Object.assign(Error("x"), { kind: "model" });
    return "ok";
  });
  const models = { codex: { model: "gpt-6-luna", effort: "high", speed: "fast" } };
  const first = await r.ask("một", {}, { models });
  assert.deepEqual([first.summary.text, r.calls.map((c) => c.models.codex)], ["ok", [models.codex, { effort: "high", speed: "fast" }]]);
  has(JSON.stringify(first.events), "không dùng được model gpt-6-luna");
  await r.ask("hai", {}, { models });
  assert.deepEqual(r.calls[2].models.codex, { effort: "high", speed: "fast" });
  // Tomorrow it gets another chance. Another account has its own memory.
  const [p] = r.s.load("profiles");
  r.engine.update(r.s, p.id, { refused: { "gpt-6-luna": Date.now() - 1 } });
  await r.ask("ba", {}, { models });
  assert.equal(r.calls[3].models.codex.model, "gpt-6-luna");
});

// The same engine with sessions that stay open.
async function lasting(t, reply = ({ text }) => "Đáp: " + text.slice(-20), files) {
  const { apps, launch } = codexApp(reply), r = await engineRoom(t, () => "ok", { context: JSON.stringify({ memory: "# Quy tắc của chủ dự án\n- Trả lời ngắn" }) }, files);
  Object.assign(r.engine, { live: true, launch });
  const talk = (rows) => ({ context: JSON.stringify({ memory: "# Quy tắc của chủ dự án\n- Trả lời ngắn\n\n# Cuộc trò chuyện này\n" + rows.join("\n") }) });
  return { ...r, apps, talk, open: () => apps.filter((a) => a.running).length };
}

test("A follow-up goes on in the open session and holds only what is new", async (t) => {
  const r = await lasting(t);
  const one = await r.ask("màu nào đẹp");
  assert.equal(one.status, "done", one.error);
  assert.deepEqual([r.apps.length, r.open(), r.folders().length], [1, 1, 1]);
  has(r.apps[0].texts[0], "Quyền: chỉ đọc", "- Trả lời ngắn", "màu nào đẹp");
  const two = await r.ask("màu khác", r.talk(["[hôm nay] Chủ dự án: màu nào đẹp", "[hôm nay] Mây: " + one.summary.text]));
  assert.deepEqual([two.summary.turns, r.apps.length, r.apps[0].texts.length], [1, 1, 2]);
  const next = r.apps[0].texts[1];
  has(next, "Thay đổi so với tin trước", "[NGƯỜI DÙNG]\nmàu khác");
  assert(!next.includes("Quyền: chỉ đọc") && !next.includes("- Trả lời ngắn") && next.length < 700, next);
  // Members join the lead in the same way.
  await r.ask("cùng xem", { members: [r.profiles[0].id, r.profiles[1].id], limit: 12, ...r.talk(["x"]) });
  assert.deepEqual([r.apps.length, r.open(), r.apps[0].texts.length], [2, 1, 4]);
});

test("An open session never serves another conversation, person, login or state of the files", async (t) => {
  const r = await lasting(t, undefined, [{ path: "a.ts", text: "1" }]);
  const again = r.talk(["cũ"]), app = (n) => r.apps[n].running;
  await r.ask("một");
  await r.ask("khác", again, { task: randomUUID() });
  assert.deepEqual([r.apps.length, r.open()], [2, 2]);
  // Without memory the AI must not know what was said before.
  await r.ask("hai", { context: "{}" });
  assert.deepEqual([app(0), app(1), app(2)], [false, true, true]);
  await r.ask("Bơ nói đi", { ...again, members: [r.profiles[1].id] });
  assert.deepEqual([app(2), app(3)], [false, true]);
  // New files end every session of the project, a new login those of the account.
  await r.op("upload", { files: [{ path: "a.ts", text: "2" }], base: r.start.base });
  assert.deepEqual([r.open(), r.folders()], [0, []]);
  await r.ask("ba", again);
  r.engine.update(r.s, r.profiles[0].id, { limits: [], checked: 1 });
  assert.equal(r.open(), 1);
  r.engine.update(r.s, r.profiles[0].id, { version: randomUUID() });
  assert.equal(r.open(), 0);
  // A sign-out ends all of that person, and nothing of others.
  await r.ask("bốn", again);
  await r.engine.handle(randomUUID(), { op: "rest" });
  assert.equal(r.open(), 1);
  await r.op("rest");
  assert.deepEqual([r.open(), r.folders()], [0, []]);
});

test("At most three sessions stay, each for ten minutes, and a stopped one never", async (t) => {
  const r = await lasting(t, ({ text }) => (text.includes("mãi") ? undefined : "ok"));
  for (let i = 0; i < 4; i++) await r.ask("câu " + i, {}, { task: randomUUID() });
  assert.deepEqual(r.apps.map((a) => a.running), [false, true, true, true]);
  assert(r.engine.warm.stay === 600000 && r.engine.warm.kept.every((e) => !e.timer.hasRef()));
  r.engine.warm.end(() => true);
  r.engine.warm.stay = 30;
  await r.ask("ngắn");
  assert.equal(r.open(), 1);
  await delay(60);
  assert.deepEqual([r.open(), r.folders()], [0, []]);
  await r.op("start", { ...r.start, prompt: "chạy mãi" });
  while (!r.open()) await delay(2);
  await delay(20);
  await r.op("stop", { job: r.job });
  assert.equal((await settle(r.op, r.job)).status, "cancelled");
  assert.deepEqual([r.open(), r.folders()], [0, []]);
});

test("A kept session that no longer works is replaced without a word to the user", async (t) => {
  let broken = false;
  const r = await lasting(t, ({ app }) => (broken && app === r.apps[0] ? { error: { message: "x", codexErrorInfo: "unauthorized" } } : "ok"));
  await r.ask("một");
  broken = true;
  const two = await r.ask("hai", r.talk(["[hôm nay] Chủ dự án: một"]));
  assert.deepEqual([two.summary.text, two.events.length, r.apps.length, r.open()], ["ok", 1, 2, 1]);
  has(r.apps[1].texts[0], "Quyền: chỉ đọc", "Chủ dự án: một", "[NGƯỜI DÙNG]\nhai");
  assert.equal(r.s.load("profiles")[0].state, "ready");
  // The program ended while nobody asked anything.
  r.apps[1].exit();
  assert.equal((await r.ask("ba", r.talk(["x"]))).summary.text, "ok");
  assert.equal(r.apps.length, 3);
  assert(r.folders().every((n) => existsSync(join(r.s.root, n, "work"))) && r.folders().length === 1);
});

test("What Codex says about its limits is kept, and an empty account is not asked", async (t) => {
  const reset = Math.floor(Date.now() / 1000) + 7200;
  const r = await lasting(t, ({ app }) => {
    app.tell("account/rateLimits/updated", { rateLimits: { limitId: "codex", primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: reset } } });
    return "câu cuối";
  });
  assert.equal((await r.ask("một")).summary.text, "câu cuối");
  const [p] = r.s.load("profiles");
  assert.deepEqual([p.blocked, p.limits[0].remaining], [reset * 1000, 0]);
  // Named but out of quota: another free account answers at once and says why.
  const j = await r.ask("hai", {}, { task: randomUUID() });
  has(j.summary.text, "Mây đã hết hạn mức nên Bơ trả lời thay.");
  assert.equal(r.apps.length, 2);
});
