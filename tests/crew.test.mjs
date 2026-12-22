import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, basename } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { Crew, splitReply } from "../server/crew.mjs";
import { CodexSession } from "../server/codex-live.mjs";
import { Engine } from "../server/engine.mjs";
import { helpers, repairArm } from "../server/arm.mjs";
import { assignedModels } from "../server/profile-routing.mjs";
import { catalog, preferences, suggested, choices, strengths } from "../agent/models.mjs";
import { revision } from "../server/files.mjs";

const pool = [
  { id: "p1", tag: "Mây", name: "Mây ☁️", agent: "codex" },
  { id: "p2", tag: "Bơ", name: "Bơ", agent: "codex" },
  { id: "p3", tag: "Mochi", name: "Mochi", agent: "antigravity" },
];
const hub = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";
// Each person answers from a script. A function sees the prompt it was sent.
function room(script, options = {}) {
  const calls = [], seen = {}, closed = [];
  let running = 0, peak = 0;
  const crew = new Crew({
    members: ["p1"], pool, limit: 10, context: "", request: "yêu cầu gốc",
    open: (actor) => ({
      persistent: options.persistent !== false,
      steer: options.steer?.(actor),
      ask: async (prompt, tuning) => {
        const turn = (seen[actor.tag] = (seen[actor.tag] || 0) + 1);
        calls.push({ tag: actor.tag, account: actor.profile.id, prompt, tuning });
        peak = Math.max(peak, ++running);
        await delay(2);
        running--;
        const line = (script[actor.tag] || [])[turn - 1];
        const text = typeof line === "function" ? await line(prompt, crew) : line;
        if (text instanceof Error) throw text;
        assert(text !== undefined, "unexpected turn " + actor.tag + " " + turn);
        return { text };
      },
      close: () => closed.push(actor.tag),
    }),
    ...options.crew,
  });
  return { crew, calls, closed, get peak() { return peak; }, order: () => calls.map((c) => c.tag) };
}

test("A simple question costs one turn and calls nobody", async () => {
  const r = room({ Mây: ["Chào bạn."] });
  const out = await r.crew.run();
  assert.deepEqual([out.text, out.turns, out.people, out.cut], ["Chào bạn.", 1, 1, false]);
  assert(r.calls[0].prompt.includes("[NGƯỜI DÙNG]\nyêu cầu gốc") && r.calls[0].prompt.includes("gpt-6-luna"));
  assert.equal(r.crew.say("muộn"), null);
});

test("The assigner picks a model per task and helpers work side by side", async () => {
  const r = room({
    Mây: ["Mình chia việc." + hub({ spawn: [
      { name: "Liệt kê tệp", task: "liệt kê", model: "gpt-6-luna", effort: "low" },
      { name: "Tìm lỗi khó", task: "tìm lỗi", account: "a2", model: "gpt-6.3-astra", effort: "max" },
      { name: "Đọc tài liệu", task: "đọc", account: "a3", model: "gpt-6.3-astra", effort: "low" },
    ] }), (p) => {
      for (const part of ["@Mây_1 trả lời bạn", "ba tệp", "lỗi ở dòng 9", "tài liệu cũ"]) assert(p.includes(part));
      return "Tổng hợp.";
    }],
    Mây_1: ["ba tệp"], Mây_2: ["lỗi ở dòng 9"], Mây_3: ["tài liệu cũ"],
  });
  const out = await r.crew.run();
  assert.deepEqual([out.text, out.turns, out.people], ["Tổng hợp.", 5, 4]);
  // Parallel answers keep the number of the turn they started in.
  assert.deepEqual(r.crew.events.filter((e) => e.kind === "say").map((e) => e.turn).toSorted(), [1, 2, 3, 4, 5]);
  assert.equal(r.peak, 3);
  const by = Object.fromEntries(r.calls.slice(1, 4).map((c) => [c.tag, c]));
  assert.deepEqual(by.Mây_1.tuning, { model: "gpt-6-luna", effort: "low" });
  assert.deepEqual([by.Mây_2.account, by.Mây_2.tuning], ["p2", { model: "gpt-6.3-astra", effort: "max" }]);
  // Another provider's model name is dropped, not sent.
  assert.deepEqual([by.Mây_3.account, by.Mây_3.tuning], ["p3", { effort: "low" }]);
  assert(!by.Mây_1.prompt.includes('"spawn"'));
  assert.equal(new Set(r.closed).size, 4);
});

test("Peers question each other directly and only the asker is answered", async () => {
  const r = room({
    Mây: [hub({ send: [{ to: "@Bơ", text: "tính chi phí" }, { to: "@Mochi", text: "tìm rủi ro", effort: "high" }] }),
      (p) => (assert(p.includes("đã tính cả dự phòng 10%")), "Kết luận.")],
    Bơ: ["120 triệu", "10%"],
    Mochi: ["Cần rõ dự phòng." + hub({ send: [{ to: "@Bơ", text: "dự phòng bao nhiêu?" }] }), "đã tính cả dự phòng 10%"],
  }, { crew: { members: ["p1", "p2", "p3"], limit: 12 } });
  const out = await r.crew.run();
  assert.equal(out.text, "Kết luận.");
  assert.deepEqual(r.order().filter((t) => t === "Mây").length, 2);
  assert(r.calls.filter((c) => c.tag === "Bơ")[1].prompt.includes("[@Mochi nhắn bạn]\ndự phòng bao nhiêu?"));
  assert(r.calls.filter((c) => c.tag === "Mochi")[1].prompt.includes("[@Bơ trả lời bạn]\n10%"));
});

test("Two people waiting for each other, or endless questions, still end inside the limit", async () => {
  const ping = (to) => "hỏi" + hub({ send: [{ to, text: "còn gì nữa?" }] });
  const loop = { Mây: Array(20).fill(ping("@Bơ")), Bơ: Array(20).fill(ping("@Mây")), Mochi: Array(20).fill(ping("@Bơ")) };
  for (const limit of [4, 7, 16]) {
    const r = room(loop, { crew: { members: ["p1", "p2", "p3"], limit } });
    const out = await r.crew.run();
    assert(out.turns <= limit, limit + " " + out.turns);
    assert(r.order().includes("Mochi") && r.order().includes("Bơ"));
    assert.equal(r.order().at(-1), "Mây");
  }
});

test("A named member who was never asked still speaks before the end", async () => {
  const r = room({ Mây: ["Theo mình là A.", "Chốt B."], Bơ: ["Nên là B."], Mochi: ["Đồng ý B."] },
    { crew: { members: ["p1", "p2", "p3"], limit: 8 } });
  assert.equal((await r.crew.run()).text, "Chốt B.");
  assert.deepEqual(r.order(), ["Mây", "Bơ", "Mochi", "Mây"]);
});

test("Helpers are capped, cannot call helpers, and bad requests are explained once", async () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ name: "v" + i, task: "t" + i }));
  const r = room({
    Mây: [hub({ spawn: many }), "Xong."],
    ...Object.fromEntries(many.map((_, i) => ["Mây_" + (i + 1), ["ok" + hub({ spawn: [{ name: "x", task: "y" }] })]])),
  }, { crew: { limit: 16 } });
  await r.crew.run();
  assert.equal(r.crew.actors.length, 7);
  assert(r.peak <= 3);
  const bad = room({ Mây: ["Trả lời.\n```hub\n{sai\n```", (p) => (assert(p.includes("không phải JSON")), "Trả lời lại.\n```hub\n{sai\n```")] });
  const out = await bad.crew.run();
  assert.deepEqual([out.text, out.turns], ["Trả lời lại.", 2]);
  const lost = room({ Mây: [hub({ send: [{ to: "@Lạ", text: "x" }], spawn: [{ name: "a", task: "b", account: "a9" }] }), "Tự làm."] });
  assert.equal((await lost.crew.run()).text, "Tự làm.");
  assert.equal(splitReply("```hub\n{}\n```\nnói tiếp").spawn.length, 0);
});

test("A failed helper is reported to its caller, a failed lead ends the run", async () => {
  const quota = Error("QUOTA");
  const r = room({ Mây: [hub({ spawn: [{ name: "a", task: "b" }] }), (p) => (assert(p.includes("đã hết hạn mức")), "Tự làm tiếp.")], Mây_1: [quota] });
  assert.equal((await r.crew.run()).text, "Tự làm tiếp.");
  assert(r.crew.events.some((e) => e.kind === "error" && e.from.tag === "Mây_1"));
  await assert.rejects(room({ Mây: [quota] }).crew.run(), /QUOTA/);
  const model = Object.assign(Error("x"), { model: true });
  const swap = room({ Mây: [hub({ spawn: [{ name: "a", task: "b", model: "gpt-6-luna" }] }), "Xong."], Mây_1: [model, "ok"] });
  assert.equal((await swap.crew.run()).text, "Xong.");
  assert.deepEqual(swap.calls.filter((c) => c.tag === "Mây_1").map((c) => c.tuning), [{ model: "gpt-6-luna" }, {}]);
});

test("The user can speak to the lead or a helper while they work", async () => {
  const joined = [];
  const r = room({
    Mây: [hub({ spawn: [{ name: "a", task: "b" }] }), "Đã nhận thêm yêu cầu.", "Xong cả hai."],
    Mây_1: [async (_p, crew) => {
      assert.equal(crew.say("đổi sang phương án C"), "Mây");
      assert.equal(crew.say("xem thêm mục 2", "@mây_1"), "Mây_1");
      assert.throws(() => crew.say("x", "@Lạ"));
      await delay(15);
      return "kết quả a";
    }],
  }, { steer: (actor) => actor.role === "helper" ? async (t) => (joined.push(t), true) : undefined });
  const out = await r.crew.run();
  assert.equal(out.text, "Xong cả hai.");
  // The helper heard it inside its own turn. The lead answered without waiting.
  assert.deepEqual(joined, ["[NGƯỜI DÙNG]\nxem thêm mục 2"]);
  assert(r.calls[2].prompt.includes("[NGƯỜI DÙNG]\nđổi sang phương án C"));
  assert.equal(r.crew.limit, 12);
});

test("A message Codex could not take in time is kept for the next turn", async () => {
  const r = room({
    Mây: [async (_p, crew) => (crew.say("tin chen"), "Một."), (p) => (assert(p.includes("tin chen")), "Hai.")],
  }, { steer: () => async () => (await delay(5), false) });
  const out = await r.crew.run();
  assert.deepEqual([out.text, out.turns], ["Hai.", 2]);
});

test("Stop ends every session at once, and edits become a plan to approve", async () => {
  const r = room({ Mây: [hub({ spawn: [{ name: "a", task: "b" }] })], Mây_1: [async (_p, crew) => (crew.stop(), delay(5), "muộn")] });
  await assert.rejects(r.crew.run(), /Đã dừng/);
  assert(r.closed.includes("Mây") && r.closed.includes("Mây_1"));
  const steps = [{ source: "a1", mode: "do", task: "sửa", write: true }];
  const plan = room({ Mây: [hub({ steps })] }, { crew: { plans: { test: true } } });
  const out = await plan.crew.run();
  assert.deepEqual([out.steps, out.roster[0]], [steps, { key: "a1", id: "p1" }]);
  const team = room({ Mây: ["Nói." + hub({ steps })] });
  assert.equal((await team.crew.run()).steps, undefined);
});

test("Without automatic choice nobody is offered a model", async () => {
  const r = room({ Mây: [hub({ spawn: [{ name: "a", task: "b", model: "gpt-6-luna" }] }), "Xong."], Mây_1: ["ok"] }, { crew: { auto: false }, persistent: false });
  await r.crew.run();
  assert(!r.calls[0].prompt.includes("gpt-6-luna"));
  assert.deepEqual(r.calls[1].tuning, {});
  // A provider without a lasting session gets its own history again.
  assert(r.calls[2].prompt.includes("yêu cầu gốc") && r.calls[2].prompt.includes("Trao đổi trước đó"));
});

test("Only known models and levels survive, and a pinned model stays", () => {
  for (const m of Object.keys(strengths)) assert(Object.values(choices).flat().includes(m), m);
  assert(catalog(Object.keys(choices)).every((c) => c.models.length && c.models.every((m) => m.use)));
  assert.deepEqual(catalog(["codex", "codex", "test"]).map((c) => c.ai), ["codex"]);
  assert.deepEqual(suggested("codex", { model: "--danger", effort: "ultra" }), {});
  assert.deepEqual(suggested("antigravity", { model: "gemini-4-carbon", effort: "xhigh" }), { model: "gemini-4-carbon" });
  assert.equal(preferences({ codex: { effort: "max" } }).codex.effort, "max");
  const saved = { codex: { model: "gpt-6.1-terra", effort: "medium", speed: "fast" } };
  assert.deepEqual(assignedModels(saved, { agent: "codex" }, { model: "gpt-6-luna" }).codex, { model: "gpt-6-luna", effort: "medium", speed: "fast" });
  assert.deepEqual(assignedModels(saved, { agent: "codex", model: "gpt-6.2-sol" }, { model: "gpt-6-luna", effort: "low" }).codex, { model: "gpt-6.2-sol", effort: "low", speed: "fast" });
});

test("Codex session keeps one thread, refuses rights, and tells quota from a wrong model", async () => {
  const sent = [], child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough() });
  child.kill = () => (child.stdout.end(), child.stderr.end(), child.emit("close", null));
  const say = (v) => child.stdout.write(JSON.stringify(v) + "\n");
  let turns = 0, tokens = 0;
  child.stdin.on("data", (d) => {
    for (const line of d.toString().trim().split("\n")) {
      const m = JSON.parse(line);
      sent.push(m);
      const ok = (result) => say({ id: m.id, result });
      if (m.method === "initialize") ok({});
      if (m.method === "thread/start") ok({ thread: { id: "t" } });
      if (m.method === "turn/steer") ok({ turnId: m.params.expectedTurnId });
      if (m.method === "turn/start") {
        const id = "u" + ++turns;
        ok({ turn: { id } });
        const done = (status, error) => say({ method: "turn/completed", params: { threadId: "t", turn: { id, status, error } } });
        if (turns === 1) say({ id: 900, method: "item/commandExecution/requestApproval", params: {} });
        setTimeout(() => {
          if (turns === 3) return done("failed", { message: "", codexErrorInfo: "usageLimitExceeded" });
          if (turns === 4) return done("failed", { message: "nope", codexErrorInfo: "modelNotFound" });
          tokens += 100;
          say({ method: "item/completed", params: { threadId: "t", item: { type: "agentMessage", text: "đáp " + turns, phase: null } } });
          say({ method: "thread/tokenUsage/updated", params: { threadId: "t", tokenUsage: { total: { totalTokens: tokens, inputTokens: tokens - 10, outputTokens: 10 } } } });
          done("completed");
        }, 20);
      }
    }
  });
  const s = new CodexSession({ id: "codex" }, {}, () => child);
  const first = s.ask("một", { model: "gpt-6-luna", effort: "low" });
  await delay(8);
  assert.equal(await s.steer("chen"), true);
  assert.deepEqual([(await first).text, (await first).usage.total], ["đáp 1", 100]);
  assert.equal(await s.steer("rảnh"), false);
  assert.deepEqual([(await s.ask("hai", {})).text, tokens], ["đáp 2", 200]);
  await assert.rejects(s.ask("ba"), /QUOTA/);
  await assert.rejects(s.ask("bốn"), (e) => e.model === true);
  const start = sent.find((m) => m.method === "thread/start").params;
  assert.deepEqual([start.sandbox, start.approvalPolicy, start.config.agents.enabled], ["read-only", "never", false]);
  assert.deepEqual(sent.find((m) => m.id === 900).result, { decision: "decline" });
  assert.equal(sent.filter((m) => m.method === "thread/start").length, 1);
  const last = s.ask("năm");
  s.close();
  await assert.rejects(last, /Đã dừng/);
});

async function engineRoom(t, reply, change = {}) {
  const dir = mkdtempSync(join(tmpdir(), "crew-engine-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const actor = randomUUID(), calls = [];
  const profiles = [["Mây", "codex", "browser"], ["Bơ", "codex", "browser"], ["An", "codex", "api"]].map(([name, agent, method]) => ({ id: randomUUID(), name, agent, method, state: "ready", ...(method === "api" && { key: "private-api-key" }) }));
  const engine = new Engine(dir, randomBytes(32).toString("hex"), async (opts, seat, prompt) => {
    const name = profiles.find((p) => p.id === basename(opts.home)).name;
    calls.push({ name, write: opts.write, models: opts.models, prompt, key: opts.key, accessToken: opts.accessToken });
    return { text: await reply({ name, prompt, n: calls.length, op }) };
  });
  engine.scope(actor).save("profiles", profiles);
  const op = (name, args) => engine.handle(actor, { op: name, project: "A", ...args });
  const job = randomUUID();
  const start = { agent: "codex", profileId: profiles[0].id, prompt: "hỏi", task: randomUUID(), job, base: revision([]), write: false,
    models: {}, crew: { members: [profiles[0].id], limit: 8, auto: true, plans: true, context: "{}", ...change } };
  return { engine, op, job, start, calls, profiles, actor };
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
      assert(!prompt.includes('"name":"An"') && prompt.includes('"name":"Bơ"') && !prompt.includes("private-api-key"));
      return hub({ spawn: [{ name: "Đếm", task: "đếm", account: "a2", model: "gpt-6-luna", effort: "low" }] });
    }
    if (n === 2) return await gate, "bảy";
    return n === 3 ? (assert(prompt.includes("nhanh lên")), "Đang chờ.") : (assert(prompt.includes("bảy")), "Bảy.");
  });
  await r.op("start", r.start);
  while (r.calls.length < 2) await delay(2);
  const live = await r.op("poll", { job: r.job });
  assert.deepEqual(live.crew.members.map((m) => [m.tag, m.state]), [["Mây", "waiting"], ["Mây_1", "working"]]);
  assert.deepEqual((await r.op("poll", { job: r.job, since: 1 })).events, []);
  assert.deepEqual(await r.op("say", { job: r.job, text: "nhanh lên" }), { to: "Mây" });
  await assert.rejects(r.op("say", { job: r.job, text: "x", project: "B" }));
  while (r.calls.length < 3) await delay(2);
  release();
  const j = await settle(r.op, r.job);
  assert.deepEqual([j.status, j.summary.text, j.summary.turns], ["done", "Bảy.", 4]);
  assert.deepEqual([r.calls[1].name, r.calls[1].models.codex.model, r.calls[1].write], ["Bơ", "gpt-6-luna", false]);
  await assert.rejects(r.op("say", { job: r.job, text: "muộn" }), /vừa kết thúc/);
});

test("Engine room refuses forged members, limits and rights, and stops cleanly", async (t) => {
  const r = await engineRoom(t, () => new Promise(() => {}));
  const start = (change, top = {}) => r.op("start", { ...r.start, ...top, crew: { ...r.start.crew, ...change } });
  const [me] = r.start.crew.members;
  for (const change of [{ members: [] }, { members: [me, me] }, { members: [randomUUID()] }, { limit: 1 }, { limit: 17 }, { auto: "yes" }, { context: 1 }])
    await assert.rejects(start(change));
  await assert.rejects(start({}, { write: true }));
  await assert.rejects(r.op("start", { ...r.start, tuning: { model: "--x" } }));
  await r.op("start", r.start);
  while (!r.calls.length) await delay(2);
  await r.op("stop", { job: r.job });
  const pending = r.engine.jobs.get(r.actor + r.job);
  assert(pending.cancelled && pending.crew.stopped);
});

test("Each account signs in with its own credential inside a room", async (t) => {
  const r = await engineRoom(t, ({ n }) => n === 1 ? hub({ spawn: [{ name: "a", task: "b", account: "a2" }, { name: "c", task: "d", account: "a3" }] }) : "ok");
  const [may, bo, an] = r.profiles;
  Object.assign(bo, { method: "token", token: "sample-token" });
  r.engine.scope(r.actor).save("profiles", r.profiles);
  // The user named both May and the paid account.
  await r.op("start", { ...r.start, crew: { ...r.start.crew, members: [may.id, an.id] } });
  const j = await settle(r.op, r.job);
  assert.equal(j.status, "done", j.error);
  const used = (name) => r.calls.filter((c) => c.name === name).map((c) => [c.key, c.accessToken]);
  assert(used("Mây").every(([k, a]) => k === undefined && a === undefined));
  assert(used("An").length && used("An").every(([k, a]) => k === "private-api-key" && a === undefined));
  assert(used("Bơ").length && used("Bơ").every(([k, a]) => k === undefined && a === "sample-token"));
  assert(!JSON.stringify([j, r.calls.map((c) => c.prompt)]).match(/private-api-key|sample-token/));
});

test("A message to a member is delivered even when the lead is on the last turn", async () => {
  const r = room({
    Mây: [hub({ send: [{ to: "@Bơ", text: "xem" }] }), async (_p, crew) => (assert.equal(crew.say("còn mục này", "@Bơ"), "Bơ"), "Chốt.")],
    Bơ: ["xong", (p) => (assert(p.includes("còn mục này")), "đã xem")],
  }, { crew: { members: ["p1", "p2"], limit: 3 } });
  const out = await r.crew.run();
  assert.deepEqual([out.turns, out.missed, r.order().at(-1)], [4, [], "Bơ"]);
  // Once time has run out, the user is told whose message was not read.
  let now = 0;
  const late = room({ Mây: [async (_p, crew) => (crew.say("a", "@Bơ"), crew.say("b"), now = 9e9, "Một."), "Hai."] },
    { crew: { members: ["p1", "p2"], limit: 8, now: () => now } });
  assert.deepEqual((await late.crew.run()).missed, ["Bơ"]);
});

test("A process that ended between turns is replaced and told the history", async () => {
  let opened = 0;
  const prompts = [];
  const crew = new Crew({
    members: ["p1"], pool, limit: 10, context: "", request: "yêu cầu gốc",
    open: (actor) => {
      const n = ++opened;
      const session = {
        persistent: true, closed: false, close() {},
        ask: async (p) => {
          prompts.push(p);
          if (actor.role === "helper") return crew.lead.session.closed = true, { text: "kết quả phụ" };
          assert.equal(session.closed, false);
          return { text: n === 1 ? "Chia việc." + hub({ spawn: [{ name: "a", task: "b" }] }) : "Tổng hợp." };
        },
      };
      return session;
    },
  });
  assert.equal((await crew.run()).text, "Tổng hợp.");
  assert.equal(opened, 3);
  assert(prompts.at(-1).includes("Trao đổi trước đó") && prompts.at(-1).includes("kết quả phụ"));
});

test("Several answers in one turn keep every text and request", () => {
  const one = (to) => hub({ send: [{ to, text: "x" }] });
  const v = splitReply(["Một." + one("@Bơ"), "Hai." + one("@Mochi")]);
  assert.deepEqual([v.text, v.send.map((m) => m.to), v.bad], ["Một.\n\nHai.", ["@Bơ", "@Mochi"], false]);
  const steps = [{ source: "a1", mode: "do", task: "t", write: true }];
  assert.equal(splitReply(["A" + hub({ steps }), "Thôi không sửa."]).steps, undefined);
  assert.deepEqual(splitReply(["Xem đã.", "B" + hub({ steps })]).steps, steps);
  // A block quoted in the middle of an answer is text, not a request.
  assert.equal(splitReply("Ví dụ" + one("@Bơ") + "\nhết").send.length, 0);
  // Two blocks in one text: the last one is the request.
  assert.deepEqual(splitReply("A" + one("@Bơ") + "\nB" + one("@Mochi")).send.map((m) => m.to), ["@Mochi"]);
});

test("A plan is dropped when the user objects, and reading is never a plan", async () => {
  const steps = [{ source: "a1", mode: "do", task: "sửa", write: true }];
  const plans = { test: true };
  const r = room({ Mây: [async (_p, crew) => (crew.say("khoan, đừng sửa gì"), "Kế hoạch." + hub({ steps })), "Đã bỏ kế hoạch."] }, { crew: { plans } });
  const out = await r.crew.run();
  assert.deepEqual([out.steps, out.text], [undefined, "Đã bỏ kế hoạch."]);
  const read = room({ Mây: [hub({ steps: [{ source: "a1", mode: "do", task: "đọc" }] }), (p) => (assert(p.includes("chỉ đọc")), "Tự đọc xong.")] }, { crew: { plans } });
  assert.deepEqual([(await read.crew.run()).steps, read.calls.length], [undefined, 2]);
});

test("Repairing CLI helpers waits for an upgrade and never undoes it", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "crew-arm-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "codex", "1.0.0"), { recursive: true });
  writeFileSync(join(dir, "codex", "active"), "1.0.0");
  writeFileSync(join(dir, "codex", "1.0.0", "codex"), "");
  assert(Object.keys(helpers.codex).length);
  const asked = [], busy = { antigravity: "Đang cài…" }, updates = {};
  await repairArm(dir, busy, async (...a) => asked.push(a));
  assert.deepEqual([asked, busy], [[], { antigravity: "Đang cài…" }]);
  await repairArm(dir, updates, async (...a) => (assert.equal(updates.codex, "Đang cài…"), asked.push(a)));
  assert.deepEqual([asked, updates], [[[dir, "codex", "1.0.0", "1.0.0"]], {}]);
  await assert.rejects(repairArm(dir, updates, async () => { throw Error("mạng"); }));
  assert.deepEqual(updates, {});
});
