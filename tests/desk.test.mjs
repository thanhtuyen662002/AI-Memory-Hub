// The AIs at work on a PC: the engine of the website inside Hub Windows. Two
// real Hubs with one account, played AIs, folders on disk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deskBox, deskEnv } from "../agent/desk-box.mjs";
import { execute, testArgs, testReport } from "../server/sandbox.mjs";
import { codexApp } from "./codex-app.mjs";
import { start, world } from "./pair-world.mjs";
import { dearer, edits, files, person, saved, told, until } from "./run-world.mjs";

const project = "Quán Mây", people = [person("Mây"), person("Bơ", "antigravity")];
// Plays the AIs of a Hub. The tests of a draft run for real, on this PC.
function play(m, answer = edits) {
  const { desk } = m.hub.connector, asked = [];
  const perform = desk.perform;
  desk.live = false;
  desk.perform = async (opts, seat, prompt) => {
    if (opts.id === "test") return perform(opts, seat, prompt);
    asked.push({ prompt, home: opts.home, work: opts.work });
    return { text: await answer(prompt, opts) };
  };
  desk.scope(desk.actor).save("profiles", people);
  return asked;
}
async function pair(t, answer) {
  const w = await world(t), pc = w.machine("pc"), laptop = w.machine("laptop");
  await pc.hub.dispatch({ op: "project", project });
  await start(pc);
  await start(laptop);
  for (const f of files) pc.put(project + "/" + f.path, f.text);
  await pc.go(2);
  await laptop.go(2);
  const asked = play(pc, answer);
  const send = async (m, text, more) => {
    const r = await m.hub.dispatch({ op: "run", project, text, id: randomUUID(), members: [], target: "cloud", ...more });
    await until(() => !m.hub.runs.size, "the end of the run");
    return r.task;
  };
  return { ...w, pc, laptop, asked, send };
}
const rows = (m, task) => ({ rows: (t, type) => m.hub.log.rows(t).filter((e) => !type || e.type === type), task });
const said = (m, task) => told(rows(m, task), task);

test("a message on the PC is answered there, with the memory of the account, and the laptop has it all", async (t) => {
  const { pc, laptop, asked, send, engine, calls } = await pair(t, () => "Cà phê đang giá 25.");
  await laptop.hub.dispatch({ op: "note", project, text: "Giá luôn tính theo nghìn đồng.", always: true });
  await laptop.go();
  await pc.go();
  const { target, here, accounts } = await pc.hub.warm(project).then(() => pc.hub.state(project));
  assert.deepEqual([target, here, accounts.map((p) => p.name)], ["cloud", true, ["Mây", "Bơ"]]);
  calls.length = 0;
  const task = await send(pc, "Cà phê giá bao nhiêu?");
  assert.equal(pc.hub.log.rows(task).find((e) => e.type === "finish").state, "done");
  assert.match(asked[0].prompt, /nghìn đồng/);
  // The VPS has no part in it: no account, no run.
  assert.deepEqual([engine.jobs.size, calls.filter((c) => /:(?:start|poll|say|add|limits)$/.test(c))], [0, []]);
  assert.equal(pc.hub.log.rows(task).find((e) => e.type === "lease").machine, pc.hub.connector.cfg.name);
  await pc.go();
  await laptop.go();
  assert.ok(said(laptop, task).some((x) => x.includes("Cà phê đang giá 25.")));
  // Its work folders are gone. What is left holds no word of it in plain text.
  const left = readdirSync(join(pc.hub.dir, "ai"));
  assert.ok(!left.some((n) => n.startsWith("session-")), left.join());
  assert.ok(left.filter((n) => n.endsWith(".enc")).length > 1);
});

test("an AI on the PC gets the passage that fits, and every document as a file it can search", async (t) => {
  let there;
  const { pc, asked, send } = await pair(t, (_, { work }) => {
    const dir = join(work, "hub", "tai-lieu");
    there = readdirSync(dir).map((n) => [n, readFileSync(join(dir, n), "utf8")]);
    return "Đã xem.";
  });
  const text = "Kho mở cửa lúc bảy giờ. ".repeat(3000) + "\nTrang 9\nHàng hỏng phải lập biên bản trong bốn giờ.";
  const { id } = await pc.hub.dispatch({ op: "doc", project, action: "begin", name: "Nội quy.txt", size: Buffer.byteLength(text) });
  await pc.hub.dispatch({ op: "doc", project, action: "part", id, n: 0, data: Buffer.from(text).toString("base64") });
  await pc.hub.dispatch({ op: "doc", project, action: "finish", id, here: true });
  const task = await send(pc, "Hàng hỏng thì lập biên bản trong bao lâu?");
  assert.equal(pc.hub.log.rows(task).find((e) => e.type === "finish").state, "done");
  assert.match(asked[0].prompt, /“Nội quy\.txt”, trang 9:[^]*bốn giờ/);
  assert.match(asked[0].prompt, /"Nội quy\.txt" là hub\/tai-lieu\/Nội quy-[0-9a-f]{8}\.md/);
  assert.equal(there.length, 1);
  assert.match(there[0][0], /^Nội quy-[0-9a-f]{8}\.md$/);
  assert.ok(there[0][1].includes("bốn giờ") && there[0][1].length > 60000);
  assert.ok(!existsSync(asked[0].work));
});
test("Codex opens its session in the copy of the project, and only reads there", async (t) => {
  const { pc, laptop, send } = await pair(t), { desk } = pc.hub.connector, seen = [];
  const { launch, apps } = codexApp(({ opts }) => (seen.push(readdirSync(opts.work).sort()), "Cà phê đang giá 25."));
  Object.assign(desk, { launch, live: true });
  const task = await send(pc, "Cà phê giá bao nhiêu?", { members: [people[0].id] });
  assert.ok(said(pc, task).some((x) => x.includes("Cà phê đang giá 25.")), said(pc, task).join("\n"));
  const { params } = apps[0].sent.find((m) => m.method === "thread/start"), { work, home } = apps[0].opts;
  assert.deepEqual([params.cwd, params.sandbox, params.approvalPolicy], [work, "read-only", "never"]);
  assert.ok(work.startsWith(desk.dir) && home.startsWith(desk.dir));
  assert.ok(seen[0].includes("menu.mjs"));
  // With the model on automatic only Codex knows it. The AI, this PC and the laptop hear it too.
  assert.match(apps[0].texts[0], /Bạn đang chạy model gpt-6\.2-sol, mức suy luận \(thinking\) medium, chế độ nhanh \(fast mode\) tắt/);
  await pc.go();
  await laptop.go();
  for (const x of [pc, laptop]) {
    const { reported, tuning, pace } = x.hub.log.rows(task).findLast((e) => e.type === "answer"), { took } = x.hub.log.rows(task).findLast((e) => e.type === "finish");
    const parts = [pace.open, pace.think, pace.write];
    assert.ok(parts.every((ms) => Number.isInteger(ms) && ms >= 0) && parts.reduce((a, b) => a + b) <= took, JSON.stringify([pace, took]));
    assert.deepEqual([reported, tuning], ["gpt-6.2-sol", { model: "gpt-6.2-sol", effort: "medium", speed: "standard" }]);
  }
});

test("an approved edit is tested on the PC, written into the folder, reaches the laptop and can be undone", async (t) => {
  const { pc, laptop, send, cloud } = await pair(t), menu = project + "/menu.mjs";
  const task = await send(pc, "Tăng giá cà phê lên 30 nghìn");
  assert.equal(pc.get(menu), files[0].text);
  const [plan] = pc.hub.log.rows(task).filter((e) => e.type === "plan");
  await pc.hub.dispatch({ op: "grant", project, task, id: plan.id, confirmed: true });
  await until(() => !pc.hub.runs.size, "the end of the edit");
  const end = pc.hub.log.rows(task).findLast((e) => e.type === "finish");
  assert.deepEqual([end.state, end.text], ["done", saved]);
  assert.equal(pc.get(menu), dearer);
  await until(async () => (await cloud("menu.mjs", project)) === dearer, "the new file on the VPS");
  await laptop.go(2);
  assert.equal(laptop.get(menu), dearer);
  // What the PC replaced is kept there, and only there.
  assert.ok((await pc.act("mirrorHistory", {}, project)).items.some((x) => x.paths.includes("menu.mjs")));
  await assert.rejects(laptop.hub.dispatch({ op: "undo", project, task, id: end.id, confirmed: true }), /Lượt này chạy trên .*Mở Hub Windows ở máy đó/);
  await pc.hub.dispatch({ op: "undo", project, task, id: end.id, confirmed: true });
  assert.equal(pc.get(menu), files[0].text);
  await until(async () => (await cloud("menu.mjs", project)) === files[0].text, "the old file on the VPS");
  await laptop.go(2);
  assert.equal(laptop.get(menu), files[0].text);
});

test("a file that somebody changes meanwhile, or that the AIs may not see, is never replaced", async (t) => {
  let open;
  const held = new Promise((ok) => (open = ok));
  const { pc, send } = await pair(t, async (prompt) => (prompt.includes("TEAM_EDIT") && (await held), edits(prompt)));
  const task = await send(pc, "Tăng giá cà phê"), [plan] = pc.hub.log.rows(task).filter((e) => e.type === "plan");
  await pc.hub.dispatch({ op: "grant", project, task, id: plan.id, confirmed: true });
  pc.put(project + "/menu.mjs", "export const coffee = 26;\n");
  open();
  await until(() => !pc.hub.runs.size, "the end of the edit");
  assert.match(pc.hub.log.rows(task).findLast((e) => e.type === "finish").text, /tệp của dự án đã đổi/);
  assert.equal(pc.get(project + "/menu.mjs"), "export const coffee = 26;\n");
  const { desk } = pc.hub.connector, s = desk.scope(desk.actor), [id] = desk.names.keys();
  // One that came while an edit was put together was not known to it, so it stays.
  const before = s.load(id);
  pc.put(project + "/moi.md", "mới\n");
  s.save(id, before.map((f) => (f.path === "menu.mjs" ? { ...f, text: dearer } : f)));
  assert.deepEqual([pc.get(project + "/moi.md"), pc.get(project + "/menu.mjs")], ["mới\n", dearer]);
  pc.put(project + "/khoa.env", "x");
  writeFileSync(pc.file(project + "/.env"), "TOKEN=1");
  const now = s.load(id);
  assert.ok(!now.some((f) => f.path === ".env"));
  assert.throws(() => s.save(id, [...now, { path: ".env", text: "" }]));
  assert.equal(readFileSync(pc.file(project + "/.env"), "utf8"), "TOKEN=1");
});

test("a program that broke off, a place that changed and a PC without its folder are told in words", async (t) => {
  let open;
  const { pc, send } = await pair(t, () => new Promise((ok) => (open = () => ok("xong"))));
  const run = await pc.hub.dispatch({ op: "run", project, text: "Xem giúp mình", id: randomUUID(), members: [], target: "cloud" });
  await until(() => open, "the question");
  // The Hub closes in the middle. The next one says so and frees the conversation.
  pc.hub.suspended = true;
  pc.hub.connector.desk.close();
  open();
  const again = await pc.restart();
  play(again);
  await again.go();
  await until(() => again.hub.log.rows(run.task).some((e) => e.type === "finish"), "the end");
  const end = again.hub.log.rows(run.task).findLast((e) => e.type === "finish");
  assert.deepEqual([end.state, end.error, end.text], ["failed", "lost", "Hub Windows khởi động lại giữa chừng. Hãy gửi lại."]);
  assert.ok(!again.hub.log.lease(run.task));
  // On the VPS the accounts are others.
  await again.act("configure", { target: "cloud" }, project);
  assert.deepEqual((await again.act("state", {}, project)).profiles, []);
  await again.act("configure", { target: "local" }, project);
  const v = await again.act("state", {}, project);
  assert.deepEqual([v.here, v.profiles.length, v.files.length], [true, 2, 2]);
  const { desk } = again.hub.connector;
  // Said before the AIs begin, not after they worked for nothing.
  await again.hub.dispatch({ op: "project", project: "Không thư mục" });
  await assert.rejects(again.hub.connector.prepare("Không thư mục", true), /chưa có thư mục trên máy/);
  await desk.ask("info", { project: "Chưa có" });
  assert.throws(() => desk.scope(desk.actor).save([...desk.names.keys()].at(-1), [{ path: "a.md", text: "a" }]), /chưa có thư mục trên máy/);
});

test("three accounts of Codex sign in through the browser of the PC, each with a home of its own", async (t) => {
  const { pc, send } = await pair(t), { desk } = pc.hub.connector, homes = [], who = { Nắng: 60, Mưa: 60, Gió: 60 };
  let delay = 60;
  desk.scope(desk.actor).save("profiles", []);
  desk.launch = ({ id, home, work, params, ...rest }, _, find) => {
    if (params[0] === "login") return spawn(process.execPath, ["-e", params[1] === "--device-auth"
      ? 'console.log("https://auth.openai.com/codex/device ABCD-12345"); setTimeout(() => {}, 60000)'
      : 'process.stdin.on("data", (d) => process.exit(String(d).includes("good") ? 0 : 1))'], { cwd: work });
    assert.deepEqual(params, ["app-server"]);
    homes.push(home);
    return deskBox({ id, home, work, params: [join(import.meta.dirname, "codex-login.mjs"), String(delay), home], ...rest }, spawn, () => process.execPath);
  };
  const act = (action, more) => pc.hub.connector.act(project, { action, ...more });
  const list = async () => (await act("state")).profiles, one = async (id) => (await list()).find((p) => p.id === id);
  // Asked as often as a page does. The website takes 150 requests a minute.
  for (const name of Object.keys(who)) {
    const { id } = await act("add", { agent: "codex", method: "browser", name });
    // The letters in the address look like a code. They are none.
    const seen = await until(async () => { const p = await one(id); return p.url && p; }, "the page of ChatGPT", 250);
    assert.deepEqual([seen.state, seen.code || "", new URL(seen.url).host], ["pending", "", "auth.openai.com"]);
    await until(async () => (await one(id)).state === "ready", "the answer of the browser", 250);
  }
  assert.equal(new Set(homes).size, 3);
  for (const home of homes) assert.equal(JSON.parse(readFileSync(join(home, ".codex", "auth.json"), "utf8")).who, home);
  assert.deepEqual((await list()).map((p) => p.name), Object.keys(who));
  // Each one works with its own home, side by side.
  desk.live = false;
  const used = [];
  desk.perform = async (opts) => (used.push(opts.home), { text: "Cà phê đang giá 25." });
  for (const { id } of await list()) await send(pc, "Cà phê giá bao nhiêu?", { members: [id] });
  assert.deepEqual([...new Set(used)].sort(), [...homes].sort());
  // Refused, then once more with a code, on the same card.
  delay = -1;
  const { id } = await act("add", { agent: "codex", method: "browser", name: "Mây" });
  await until(async () => (await one(id)).state === "failed", "the refusal", 250);
  await act("retry", { id, method: "device" });
  await until(async () => (await one(id)).code === "ABCD-12345", "the code", 250);
  await act("drop", { id });
  await assert.rejects(act("add", { agent: "antigravity", method: "browser", name: "Hai" }), /không hợp lệ/);
  // A token is tried first, and never comes back to the page.
  const token = (end) => "at-" + "x".repeat(24) + end;
  await assert.rejects(act("codexToken", { name: "Bão", token: token("bad"), consent: true }), /chưa xác nhận token/);
  await assert.rejects(act("codexToken", { name: "Bão", token: token("good") }), /đồng ý/);
  const made = await act("codexToken", { name: "Bão", token: token("good"), consent: true });
  // What Codex runs on this PC does not get to see it.
  let flags;
  deskBox({ id: "codex", accessToken: "t", home: join(pc.hub.dir, "x"), work: pc.hub.dir, params: ["app-server"] }, (_, args, options) => (flags = args, spawn(process.execPath, ["-e", ""], options)), () => "codex.exe");
  assert.ok(flags.join(" ").includes('exclude=["CODEX_ACCESS_TOKEN"]') && flags.at(-1) === "app-server");
  // While the Hub changes places with a newer one, nothing begins. Reading goes on.
  pc.hub.updating = true;
  await assert.rejects(send(pc, "Chào"), /đang cập nhật/);
  await assert.rejects(pc.hub.dispatch({ op: "hybrid", action: "add", project, agent: "codex", method: "browser", name: "Sét" }), /đang cập nhật/);
  assert.ok((await pc.hub.dispatch({ op: "hybrid", action: "state", project })).profiles.length);
  pc.hub.updating = false;
  assert.deepEqual([(await one(made.id)).method, (await one(made.id)).state], ["token", "ready"]);
  assert(!JSON.stringify(await act("state")).includes("xxxx"));
  assert.deepEqual(readdirSync(desk.dir).filter((n) => /^(?:auth|check)-/.test(n)), []);
});

test("the first Antigravity uses the Google account of Windows, and asks for it only when nobody is signed in", async (t) => {
  const { pc } = await pair(t), { desk } = pc.hub.connector, started = [];
  const s = desk.scope(desk.actor);
  s.save("profiles", []);
  let signed = true;
  process.env.LOCALAPPDATA = join(pc.hub.dir, "local");
  const bin = join(process.env.LOCALAPPDATA, "agy", "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "agy.exe"), "");
  desk.launch = ({ params, work }) => {
    started.push(params.join(" "));
    const usage = params[0] === "usage", text = usage ? (signed ? "{}" : "not signed in") : "https://accounts.google.com/o/oauth2/auth?x=1";
    return spawn(process.execPath, ["-e", usage ? `console.log(${JSON.stringify(text)})` : `console.log(${JSON.stringify(text)}); process.stdin.once("data", () => process.exit(0))`], { cwd: work });
  };
  const list = async () => (await desk.ask("info", { project })).profiles;
  await desk.ask("add", { project, agent: "antigravity", method: "device", name: "Mochi" });
  assert.equal((await list())[0].state, "pending");
  const first = await until(async () => (await list()).find((p) => p.state === "ready"), "the account of Windows");
  assert.deepEqual(started, ["usage --json"]);
  assert.equal(first.apart, undefined);
  await desk.ask("drop", { project, id: first.id });
  signed = false;
  const { id } = await desk.ask("add", { project, agent: "antigravity", method: "device", name: "Mochi" });
  await until(async () => (await list())[0].url, "the page of Google");
  await desk.ask("finishLogin", { project, id, code: "4/abc" });
  await until(async () => (await list())[0].state === "ready", "the new sign-in");
});

test("every further Antigravity keeps its Google account in its own home, or is not taken at all", async (t) => {
  const { pc } = await pair(t), { desk } = pc.hub.connector;
  desk.scope(desk.actor).save("profiles", []);
  process.env.LOCALAPPDATA = join(pc.hub.dir, "local");
  const bin = join(process.env.LOCALAPPDATA, "agy", "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "agy.exe"), "");
  // An invented Antigravity. `store`: what Windows keeps. `able`: it knows the file.
  let store = "one@example.test", able = true;
  const pages = [], file = (home) => join(home, "token");
  desk.launch = (opts) => {
    const own = able && !!deskEnv(opts).AGY_CLI_FORCE_FILE_TOKEN_STORAGE, at = file(opts.home);
    const who = () => (own ? existsSync(at) && readFileSync(at, "utf8") : store);
    if (opts.params[0] === "usage") return spawn(process.execPath, ["-e", who() ? "console.log('{}')" : "process.exit(1)"]);
    pages.push(opts.home);
    const child = spawn(process.execPath, ["-e", `console.log("https://accounts.google.com/o/oauth2/auth?x=1"); process.stdin.once("data", () => process.exit(0))`]);
    const { end } = child.stdin;
    child.stdin.end = (code) => {
      if (own) (mkdirSync(opts.home, { recursive: true }), writeFileSync(at, code.trim()));
      else store = code.trim();
      return end.call(child.stdin, code);
    };
    return child;
  };
  const one = async (id) => (await desk.ask("info", { project })).profiles.find((p) => p.id === id);
  const add = async (name) => (await desk.ask("add", { project, agent: "antigravity", method: "device", name })).id;
  const enter = async (id, code) => {
    await until(async () => (await one(id)).url, "the page of Google");
    await desk.ask("finishLogin", { project, id, code });
  };
  const first = await add("Mochi");
  await until(async () => (await one(first)).state === "ready", "the account of Windows");
  const [second, third] = [await add("Hai"), await add("Ba")];
  await enter(second, "two@example.test");
  await enter(third, "three@example.test");
  for (const id of [second, third]) await until(async () => (await one(id)).state === "ready", "a further account");
  assert.deepEqual([store, ...[second, third].map((id) => readFileSync(file(join(desk.scope(desk.actor).root, id)), "utf8"))], ["one@example.test", "two@example.test", "three@example.test"]);
  assert.deepEqual(await Promise.all([first, second, third].map(async (id) => !!(await one(id)).apart)), [false, true, true]);
  // What runs later gets the same sign-in.
  const saved = desk.scope(desk.actor).load("profiles", []), env = (id) => deskEnv(desk.options(desk.scope(desk.actor), saved.find((p) => p.id === id), "w"));
  assert.deepEqual([env(first), env(second)].map((e) => e.AGY_CLI_FORCE_FILE_TOKEN_STORAGE), [undefined, "1"]);
  // Gone from the Hub, gone from the PC. The one in Windows is still there.
  const home = join(desk.scope(desk.actor).root, third);
  await desk.ask("drop", { project, id: third });
  assert.equal(existsSync(home), false);
  // One that cannot keep it apart never gets to the page of Google.
  able = false;
  const before = pages.length, fourth = await add("Bốn");
  await until(async () => (await one(fourth)).state === "failed", "the refusal");
  assert.match((await one(fourth)).issue, /chỉ giữ được một tài khoản Google/);
  assert.deepEqual([pages.length, store], [before, "one@example.test"]);
  // Nobody was signed in on Windows, so only the end shows that it was no use.
  store = "";
  await desk.ask("retry", { project, id: fourth });
  await enter(fourth, "four@example.test");
  await until(async () => (await one(fourth)).state === "failed", "the refusal at the end");
  assert.match((await one(fourth)).issue, /chỉ giữ được một tài khoản Google/);
  assert.deepEqual(readdirSync(desk.dir).filter((n) => /^(?:auth|check)-/.test(n)), []);
});

test("a program gets a home of its own and ends with all it started", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "desk-"));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10 }));
  const env = deskEnv({ id: "codex", home: "H", key: "k" }, { Path: "p", OPENAI_API_KEY: "secret", USERPROFILE: "C:\\me", CODEX_HOME: "mine", FINORA: "x", SystemRoot: "w" });
  assert.deepEqual([env.Path, env.SystemRoot, env.USERPROFILE, env.CODEX_HOME, env.OPENAI_API_KEY, env.FINORA], ["p", "w", "H", join("H", ".codex"), undefined, undefined]);
  assert.equal(deskEnv({ id: "claudecode", home: "H", key: "k" }, {}).ANTHROPIC_API_KEY, "k");
  // A key for Antigravity is named in its settings, or it would ask for a Google account.
  await execute(deskBox({ id: "antigravity", key: "k", home: join(dir, "agy"), work: dir, params: [] }, (_, __, options) => spawn(process.execPath, ["-e", ""], options), () => "agy.exe"));
  assert.match(readFileSync(join(dir, "agy", ".gemini", "antigravity-cli", "settings.json"), "utf8"), /"modelProvider":"gemini"/);
  let pids;
  const child = deskBox({ id: "test", home: join(dir, "home"), work: dir, params: [] }, (file, args, options) =>
    spawn(file, ["-e", `const c = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]); console.log(process.pid + " " + c.pid); setInterval(() => {}, 1000)`], options));
  child.stdout.once("data", (x) => (pids = String(x).trim().split(" ").map(Number)));
  await until(() => pids, "both programs");
  child.kill("SIGKILL");
  const alive = (pid) => { try { return process.kill(pid, 0); } catch { return false; } };
  await until(() => !pids.some(alive), "the end of both");
});

test("the tests of a draft stay in their own folder", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "desk tests ")), work = join(dir, "work");
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10 }));
  mkdirSync(work);
  writeFileSync(join(dir, "ngoai.txt"), "riêng tư");
  writeFileSync(join(work, "a.test.mjs"), `
    import { test } from "node:test"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import cp from "node:child_process";
    test("tính", () => {});
    test("nháp", () => { fs.writeFileSync("b.txt", "x"); fs.mkdtempSync(path.join(os.tmpdir(), "x-")); });
    test("đọc ngoài", () => { fs.readFileSync("../ngoai.txt"); });
    test("ghi ngoài", () => { fs.writeFileSync("../moi.txt", "x"); });
    test("chạy lệnh", () => { cp.execFileSync("cmd.exe", ["/c", "ver"]); });`);
  writeFileSync(join(work, "b.test.mjs"), 'import "./khong-co.mjs";');
  const { code, out } = await execute(deskBox({ id: "test", home: join(dir, "home"), work, params: testArgs }));
  const { report } = testReport(out, code);
  assert.deepEqual([report.passed, report.failed, report.exit], [2, 4, 1]);
  assert.deepEqual(report.failures.map((f) => f.file + " " + f.name), ["a.test.mjs đọc ngoài", "a.test.mjs ghi ngoài", "a.test.mjs chạy lệnh", "b.test.mjs b.test.mjs"]);
  assert.match(report.failures.at(-1).error, /khong-co/);
  assert.ok(!existsSync(join(dir, "moi.txt")));
});

test("R29 R33 · question reaches a file beyond sync, and stop interrupts scanning",async t=>{
  const {pc,send,asked}=await pair(t,()=>"Đã đọc");
  const {desk}=pc.hub.connector;
  for(let i=0;i<602;i++) pc.put(project+"/src/data/"+i+".md","Ví dụ\n".repeat(800));
  pc.put(project+"/.github/guide.md","Bánh đậu xanh");
  await send(pc,"Xem guide.md");
  assert.ok(asked.some(x=>x.prompt.includes("Bánh đậu xanh") && /60[3-9] tệp/.test(x.prompt) && !x.prompt.includes("không xem được, đừng đoán nội dung: .github")));
  const id=[...desk.names.keys()].find(k=>desk.names.get(k)===project);
  const job={};
  const wait=desk.localContext(id,"guide.md",job);
  job.cancelled=true;
  job.halt?.();
  await assert.rejects(wait,/dừng/);
  assert.equal(desk.scans.size,0);
});
