import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { TOTP } from "otpauth";
import { createPortal, digest } from "../enterprise/service.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { Log } from "../agent/log.mjs";
import { hasActiveRun } from "../ops/web/check-idle.mjs";
import { preferences, modelArgs, reportedModel } from "../agent/models.mjs";

test("Only provider-specific model options can reach the runtime", () => {
  const config = preferences({
    codex: { model:"gpt-6.3-astra", effort:"low", speed:"fast" },
    antigravity: { model:"gemini-4-neon", effort:"low" },
    claudecode: { model:"sonnet", effort:"high" },
  });
  assert.deepEqual(modelArgs("codex",config),["--model","gpt-6.3-astra","-c",'model_reasoning_effort="low"',"-c",'service_tier="fast"']);
  assert.deepEqual(modelArgs("antigravity",config),["--model","gemini-4-neon-low"]);
  assert.deepEqual(modelArgs("claudecode",config),["--model","sonnet","--effort","high"]);
  assert.deepEqual(modelArgs("test",config),[]);
  assert.equal(reportedModel("claudecode",{message:{model:"sonnet"}}),"sonnet");
  assert.equal(reportedModel("codex",{model:"untrusted value"}),undefined);
  for (const invalid of [
    {codex:{model:"--help"}},{codex:{speed:"sudo"}},{test:{}},
    {gemini:{effort:"high"}},{antigravity:{speed:"fast"}},{codex:{args:[]}},
    {claudecode:{model:"haiku",effort:"high"}},
  ]) assert.throws(()=>preferences(invalid));
});

test("Web Hub runs a room of AIs, isolates users, syncs Windows and revokes sessions", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "rooms-"));
  const token = () => randomBytes(32).toString("hex");
  const jobs = [], rested = [];
  const people = ["codex", "antigravity"].map((agent, i) => ({
    id: randomUUID(), agent, name: ["Mây", "Bơ"][i], tag: ["Mây", "Bơ"][i], method: "device", enabled: true, state: "ready",
  }));
  let hold = false;
  let service, updating = false;
  const portal = createPortal(
    dir,
    randomBytes(32),
    (d, k, db) =>
      (service = rooms(d, k, db, async (actor, a) => {
        if (a.op === "info")
          return Response.json({
            revision: "1",
            files: [],
            routes: {},
            profiles: people,
            crewVersion: 2,
            teamBuildVersion: 2,
          });
        if (a.op === "start") {
          jobs.push({ actor, ...a });
          return Response.json({ id: a.job });
        }
        if (a.op === "poll") {
          const j = jobs.find((j) => j.job === a.job && j.actor === actor);
          await delay(20);
          const ids = j.crew.members.length ? j.crew.members : [j.crew.lead];
          const members = ids.map((id, i) => {
            const { tag, name, agent } = people.find((p) => p.id === id);
            return { tag, name, account: name, agent, role: i ? "member" : "lead", state: "working", step: "", partial: "" };
          });
          const crew = { used: 1, limit: j.crew.limit, members };
          if (hold) return Response.json({ id: a.job, status: "running", agent: "codex", version: 1, events: [], crew });
          const text = "Reply " + members[0].agent;
          return Response.json({
            id: a.job, status: "done", agent: "codex", version: 2, crew,
            events: [{ n: 0, at: Date.now(), kind: "say", from: members[0], to: [], asks: [], text, turn: 1, conclusion: true }].slice(a.since || 0),
            summary: { text, turns: 1, people: ids.length, lead: ids[0], roster: [], missed: [], failed: [], cut: false, revision: "1" },
          });
        }
        if (a.op === "rest") {
          rested.push({ actor, stop: a.stop });
          return Response.json({ ok: true });
        }
        throw Error("Unexpected call " + a.op);
      }, undefined, () => updating)),
  );
  const email = "one@example.test",
    ticket = token();
  portal.bootstrap(email, digest(ticket));
  t.after(async () => {
    await delay(400);
    portal.close();
    rmSync(dir, { force: true, recursive: true, maxRetries: 5 });
  });
  async function activate(email, ticket, proof = token()) {
    const ctx = {
      ip: "127.0.0.1",
      setCookie(value) {
        this.cookie = value;
      },
    };
    const act = (op, args) => portal.act({ op, ...args }, ctx);
    ctx.sid = (
      await (ticket ? act("activate", {
        ticket,
        email,
        proof,
        wrapped: randomBytes(100).toString("base64"),
        pub: randomBytes(65).toString("base64"),
      }) : act("login", { email, proof }))
    ).sid;
    return {
      act,
      sid: ctx.sid,
      again: () => activate(email, "", proof),
      hub: (data) => act("hub", { data: { project: "Sample", ...data } }),
    };
  }
  const { act, hub } = await activate(email, ticket);
  const r = service.room(email);
  const fresh = () => ({ op: "run", task: randomUUID(), id: randomUUID(), new: true });
  const run = { text: "@Mây đọc bản mẫu, @Bơ phản biện", members: people.map((p) => p.id) };
  for (const data of [
    { op: "bind" },
    { op: "settings" },
    { op: "hybrid", action: "configure", target: "local" },
    { op: "hybrid", action: "start" },
    { op: "hybrid", action: "codexBrowser" },
    { op: "hybrid", action: "codexToken" },
    { op: "codexToken", consent:true, action:"commit" },
    { op: "codexToken", consent:false },
    { op: "codexBrowser", action: "commit" },
    { op: "hybrid", action: "upgrade" },
    {
      op: "hybrid",
      action: "upload",
      files: [{ path: ".env", text: "demo" }],
      confirm: true,
      remove: [],
    },
    { ...fresh(), ...run, id: undefined },
    { ...fresh(), ...run, id: "1" },
    { ...fresh(), ...run, task: "x" },
    { ...fresh(), ...run, members: [{}] },
    { ...fresh(), ...run, members: Array(5).fill(people[0].id) },
    { ...fresh(), ...run, members: [randomUUID()] },
    { ...fresh(), ...run, file: { name: "a.txt", text: "x".repeat(60001) } },
    { op: "say", id: "1", text: "Thêm" },
    { op: "note", id: "../1", remove: true },
  ])
    await assert.rejects(hub(data), { status: 400 });
  assert.deepEqual(r.hub.log.all, []);
  // Whatever else a page sends along has no effect.
  const sent = { ...fresh(), ...run }, extra = { write: true, approved: true, flow: ["codex"], target: "local", folder: "C:/" };
  const { task } = await hub({ ...sent, ...extra });
  assert.equal(task, sent.task);
  for (let i = 0; i < 100 && r.hub.runs.size; i++) await delay(80);
  const rows = r.hub.log.rows(task);
  assert.deepEqual(
    rows.filter((x) => x.type === "answer").map((x) => [x.source, x.text, x.conclusion]),
    [["codex", "Reply codex", true]],
    rows.find((x) => x.type === "finish")?.text,
  );
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].actor, r.id);
  assert.equal(jobs[0].write, false);
  assert.deepEqual(jobs[0].crew.members, run.members);
  assert.deepEqual(await hub({ ...sent, ...extra }), { task, id: sent.id });
  assert.equal(jobs.length, 1);
  // The draft of a PC is saved there. The page says where, not that it cannot.
  const kept = r.hub.log.add(task, { project: "Sample", type: "finish", state: "done", ready: true, draft: randomUUID(), pc: "MAY-BAN", text: "Đã sửa 1 tệp" });
  await assert.rejects(hub({ op: "saveDraft", task, id: kept, confirmed: true }), /Lượt này chạy trên MAY-BAN\. Mở Hub Windows/);
  const { secret } = await act("setup");
  await act("confirm", { code: new TOTP({ secret }).generate() });
  const second = "two@example.test";
  const member = await activate(
    second,
    (await act("invite", { email: second, team: "Finora" })).ticket,
  );
  assert.notEqual(service.room(second).id, r.id);
  await assert.rejects(member.hub({ op: "hybrid", action: "upgrade" }));
  await assert.rejects(member.hub({ op: "rename", task, text: "other" }));
  const { id } = await hub({ op: "note", text: "A private note" });
  assert.equal(service.room(second).hub.log.all.length, 0);
  await hub({ op: "hybrid", action: "teamSend", ref: id, email: second });
  const { items } = await member.hub({ op: "hybrid", action: "teamList" });
  assert.equal(items[0].text, "A private note");
  const pair = async () => {
    const { code } = await member.hub({ op: "pairWindows", challenge: digest("1".repeat(64)) });
    const enroll = () =>
      portal.device({ op: "enroll", code, verifier: "1".repeat(64) }, { ip: "127.0.0.1" });
    const s = await enroll();
    await assert.rejects(enroll(), { status: 403 });
    await assert.rejects(
      portal.act(
        { op: "hub", data: { op: "view" } },
        { cookie: s.access, sid: s.sid },
      ),
      { status: 401 },
    );
    return s;
  };
  const s = await pair();
  const local = join(dir, "windows");
  mkdirSync(local);
  const log = new Log(local, () => {}, Buffer.from(s.vault, "hex"));
  try {
    const sync = () =>
      log.sync((data) => portal.device({ op: "sync", data }, s));
    const task = randomUUID();
    log.add(task, {
      project: "Sample",
      type: "note",
      text: "From Windows",
      status: "accepted",
    });
    await sync();
    assert.equal(
      service.room(second).hub.log.rows(task)[0].text,
      "From Windows",
    );
    const note = await member.hub({ op: "note", text: "From browser" });
    await member.hub({ op: "sync" });
    await sync();
    await sync();
    assert.equal(log.rows(note.task).length, 1);
    assert.equal(log.rows(note.task)[0].text, "From browser");
    assert.equal(
      log.all.some((x) => x.text === "A private note"),
      false,
    );
    // A machine that reports wakes the page that shows it.
    let page = await member.hub({ op: "view", seen: {} });
    const pulse = { op: "pulse", device: log.device, name: "Máy bàn", projects: [], mirror: [{ project: randomUUID(), files: 12, waiting: 1, at: 1 }] };
    const heard = (async () => {
      while (!page.machines?.length) page = { ...page, ...(await member.hub({ op: "view", seen: page.seen })) };
      return Date.now();
    })();
    await delay(900);
    const reported = Date.now();
    await portal.device({ op: "hybrid", data: pulse }, s);
    assert((await heard) - reported < 900);
    const [{ name, live, files, waiting }] = page.machines;
    assert.deepEqual([name, live, files, waiting], ["Máy bàn", true, 12, 1]);
    await assert.rejects(
      portal.device({ op: "hybrid", data: { op: "upload", files: [] } }, s),
    );
    // A PC from before this version shows this text as it is.
    await assert.rejects(
      portal.device({ op: "hybrid", data: { op: "upload", confirm: true, files: [{ path: "a.js", text: "1" }, { path: ".env", text: "x" }] } }, s),
      /Không nhận tệp \.env\..*Các tệp khác.*Cập nhật Hub Windows/,
    );
    await assert.rejects(
      portal.device({ op: "hybrid", data: { op: "codexBrowser", action:"begin" } }, s),
    );
    await assert.rejects(
      portal.device({ op: "hybrid", data: { op: "codexToken", action:"commit" } }, s),
    );
    await member.act("revoke", { id: s.sid });
    await assert.rejects(sync(), { status: 401 });
    // A page whose session is ended hears of it at once, not after its wait.
    const tab = await member.again();
    page = await tab.hub({ op: "view", seen: {} });
    service.room(second).hub.patience = 300;
    while (!page.same) page = { ...page, ...(await tab.hub({ op: "view", seen: page.seen })) };
    service.room(second).hub.patience = 20000;
    const ended = assert.rejects(tab.hub({ op: "view", seen: page.seen }), { status: 401 }), since = Date.now();
    await delay(50);
    await member.act("revoke", { id: tab.sid });
    await ended;
    assert(Date.now() - since < 2000);
    // The administrator empties what one member has. Nobody else can, and the
    // account goes on as before.
    const theirs = service.room(second).hub, mine = service.room(email).hub, before = mine.log.all.length;
    await theirs.dispatch({ op: "project", project: "Riêng của họ" });
    assert(before > 0 && theirs.log.all.some((x) => x.text === "From browser"));
    const boss = await member.again();
    await assert.rejects(boss.act("empty", { email, confirm: true }), { status: 403 });
    await assert.rejects(act("empty", { email: second }));
    await assert.rejects(act("empty", { email, confirm: true }));
    // Clearing belongs to a VPS that only keeps the memory (`memory-only.test.mjs`).
    theirs.memoryOnly = true;
    await act("empty", { email: second, confirm: true });
    theirs.memoryOnly = false;
    assert.deepEqual(theirs.projects(), ["Cá nhân"]);
    assert.deepEqual(theirs.log.all.filter((x) => x.type !== "project"), []);
    assert.equal(mine.log.all.length, before);
    await (await member.again()).hub({ op: "note", text: "Dùng tiếp được" });
    const other = await pair();
    await act("block", { email: second });
    // Also what the PC of a blocked person has started ends at once.
    assert.deepEqual(rested.map((x) => x.stop), [true]);
    await assert.rejects(portal.device({ op: "status" }, other), {
      status: 401,
    });
    await assert.rejects(member.hub({ op: "view" }), { status: 401 });
  } finally {
    log.db.close();
  }
  // Deleting makes room, although the file stays as large as it was.
  const role = (v) => {
    const web = new DatabaseSync(join(dir, "web.db"));
    web.prepare("UPDATE users SET role=? WHERE email=?").run(v, email);
    web.close();
  };
  const { db } = r.hub.log, prepare = db.prepare.bind(db);
  const pages = { page_count: 600000, freelist_count: 0, page_size: 4096 };
  db.prepare = (sql) => {
    const name = sql.replace("PRAGMA ", "");
    return name in pages ? { get: () => ({ [name]: pages[name] }) } : prepare(sql);
  };
  await hub({ op: "note", text: "Chủ máy chủ không giới hạn" });
  role("member");
  await assert.rejects(hub({ op: "note", text: "Hết chỗ" }), /Xóa bớt cuộc trò chuyện cũ/);
  await assert.rejects(hub({ ...fresh(), ...run }), /Xóa bớt cuộc trò chuyện cũ/);
  await hub({ op: "delete", task });
  pages.freelist_count = 200000;
  await hub({ op: "note", text: "Có chỗ lại" });
  role("admin");
  delete db.prepare;
  const direct = () => ({
    ...fresh(),
    text: "@Bơ bạn nhận được tin nhắn không?",
    members: [people[1].id],
  });
  const root = join(dir, "rooms");
  const models = { antigravity: { model:"gemini-4-neon", effort:"low" } };
  const saved = await hub({op:"models",previous:{},models});
  assert.deepEqual((await hub({op:"view"})).models,saved.models);
  await assert.rejects(hub({op:"models",previous:{},models:{}}));
  // A tab from before the update still sends its own shape.
  const tab = { op: "run", text: "@Codex chào bạn", tagged: true, flow: [], modes: [], write: false, approved: false, target: "cloud" };
  await assert.rejects(hub({ ...tab, models: {} }));
  const answered = await hub(tab);
  for (let i = 0; i < 100 && r.hub.runs.size; i++) await delay(20);
  assert.equal(r.hub.log.rows(answered.task).find((x) => x.conclusion).text, "Reply codex");
  await hub({ op: "sync" });
  assert.equal(hasActiveRun(root), false);
  updating = true;
  for (const op of [direct(), { op: "grant", id: randomUUID(), confirmed: true }, { op: "resume", id: randomUUID(), confirmed: true }])
    await assert.rejects(hub(op), /đang cập nhật/);
  updating = false;
  hold = true;
  const short = await hub(direct());
  for (let i = 0; i < 100 && jobs.length < 3; i++) await delay(10);
  assert.equal(hasActiveRun(root), true);
  // Neither the run nor a page that waits for news is work the service has to
  // wait for before it stops.
  const view = (seen) => hub({ op: "view", task: short.task, seen });
  const page = await view({});
  assert.equal(page.running.kind, "room");
  // Another window waits where nothing happens.
  const quiet = (seen) => hub({ op: "view", project: "Khác", seen });
  let other = await quiet({});
  r.hub.patience = 600;
  while (!other.same) other = await quiet(other.seen);
  r.hub.patience = 20000;
  const idle = quiet(other.seen), begin = Date.now();
  const drain = service.drain();
  await assert.rejects(hub(direct()), /đang cập nhật/);
  await drain;
  assert(Date.now() - begin < 3000);
  assert.equal((await idle).same, true);
  await assert.rejects(view(page.seen), /tự kết nối lại/);
  await assert.rejects(hub({ op: "note", text: "Muộn" }), /chưa được gửi/);
  assert.equal(r.hub.waiting.size, 0);
  assert.equal(jobs.length, 3);
  assert.equal(jobs[2].models.antigravity.effort, "low");
  assert.deepEqual(jobs[2].crew.members, [people[1].id]);
  // The AIs go on without the service. The next one writes how it ended.
  assert.equal(hasActiveRun(root), true);
  const types = r.hub.log.rows(short.task).map((x) => x.type);
  assert(types.includes("start") && !types.some((x) => ["answer", "finish", "unlease"].includes(x)), types.join());
});

test("A loaded workspace stays for hours, and with many people the longest idle one makes room", (t) => {
  let tidy;
  const every = setInterval;
  t.mock.method(globalThis, "setInterval", (job, ms) => {
    if (ms === 60000) tidy = job;
    return every(job, ms);
  });
  const service = rooms(mkdtempSync(join(tmpdir(), "idle-")), randomBytes(32), new DatabaseSync(":memory:"), async () => Response.json({}));
  t.after(() => service.close());
  const of = (name) => service.room(name + "@example.test"), hour = 3600000;
  const a = of("a"), b = of("b");
  a.last = Date.now() - hour;
  b.last = Date.now() - 7 * hour;
  tidy();
  assert.equal(of("a"), a);
  assert.notEqual(of("b"), b);
  for (let i = 0; i < 20; i++) of("p" + i);
  const waits = of("c");
  a.last = waits.last = Date.now() - hour;
  // Somebody still looks at this one.
  waits.hub.waiting.add(() => {});
  tidy();
  assert.notEqual(of("a"), a);
  assert.equal(of("c"), waits);
});
