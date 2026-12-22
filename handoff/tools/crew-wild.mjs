// Random rooms with calls for help, limits, words of the owner and broken sessions.
// node handoff/tools/crew-wild.mjs <first seed> <rooms> wild   must say bad: 0
// Random rooms with invented AIs that answer, ask, call helpers, break, or say nothing.
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { Crew, MAX_TURNS } from "../../server/crew.mjs";
import { RAW } from "../../server/sandbox.mjs";
import { editPlan } from "../../agent/team-plan.mjs";
const from = Number(process.argv[2] || 1), count = Number(process.argv[3] || 400), verbose = process.argv[4] === "v", wild = process.argv[4] === "wild";
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hub = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";
const files = [{ path: "src/a.ts", text: "export const a = 1;\n" }, { path: "src/b.ts", text: "export const b = 1;\n" }];
const stats = {};
const tick = (k) => { stats[k] = (stats[k] || 0) + 1; };
async function one(seed) {
  const r = rng(seed), pick = (a) => a[Math.floor(r() * a.length)], chance = (p) => r() < p;
  const all = [
    { id: "p1", tag: "Mây", name: "Mây ☁️", agent: "codex" }, { id: "p2", tag: "Bơ", name: "Bơ", agent: "codex" },
    { id: "p3", tag: "Mochi", name: "Mochi", agent: "antigravity" }, { id: "p4", tag: "Na", name: "Na", agent: "codex" },
  ].slice(0, 1 + Math.floor(r() * 4));
  const paid = { id: "p9", tag: "Quế", name: "Quế", agent: "claudecode", method: "api" };
  const named = chance(0.5) ? all.slice(0, 1 + Math.floor(r() * all.length)) : all.slice(0, 1);
  const pool = [...named, ...all.filter((p) => !named.includes(p))];
  const usePaid = chance(0.15);
  if (usePaid) { named.push(paid); pool.splice(named.length - 1, 0, paid); }
  if (named.length > 4) named.length = 4;
  const spare = chance(0.2) ? { id: "p8", tag: "Dừa", name: "Dừa", agent: "claudecode", method: "api" } : undefined;
  const limit = Math.max(named.length + 1, pick([2, 3, 4, 5, 6, 8, 10, 12, 16]));
  const request = chance(0.3) && named.length > 1 ? named.map((p, i) => (i ? pick([" rồi @", ", sau đó @", " và @"]) : "@") + p.tag + " làm phần " + i).join("") : "yêu cầu gốc";
  const dead = new Set(), errorRate = pick([0, 0, 0.1, 0.3]), chaos = pick([0.2, 0.5, 0.8]);
  const busy = new Map(), accountBusy = new Map();
  let running = 0, opened = 0, closed = 0, says = 0, stopped = false, turn = 0;
  // The room takes an error inside a turn for a failing AI, so a broken rule is only noted there.
  const heard = [], said = [], broken = [], rule = (ok, text) => ok || broken.push(text);
  let clock = 0;
  const crew = new Crew({
    members: named.map((p) => p.id), pool, limit, auto: chance(0.8), request, spare, stays: chance(0.5), instead: "",
    plans: chance(0.6) ? (raw, o) => editPlan(raw, { ...o, files }) : false,
    pause: () => delay(r() * 6), now: () => clock,
    open: (actor) => {
      opened++;
      const persistent = chance(0.7);
      const s = {
        persistent, closed: false,
        ...(persistent && chance(0.6) && { steer: async (t) => { if (!busy.get(actor)) return false; await delay(r() * 2); if (busy.get(actor) && chance(0.7)) { heard.push(t); return true; } return false; } }),
        async ask(prompt) {
          rule(!s.closed, "asked a closed session");
          rule(!busy.get(actor), "two turns of one person at once");
          busy.set(actor, true);
          running++;
          const at = actor.profile.id;
          accountBusy.set(at, (accountBusy.get(at) || 0) + 1);
          rule(running <= 4 && accountBusy.get(at) <= 3, "too many at once");
          heard.push(prompt);
          turn++;
          rule(turn < 200, "endless");
          try {
            if (chance(0.5)) actor.seat.partial = "đang viết " + turn;
            if (chance(wild ? 0.3 : 0.12) && says < 8) {
              const to = chance(0.5) ? undefined : pick(crew.actors).tag, text = "tin-" + ++says + "-" + seed;
              const done = crew.say(text, to);
              if (done) said.push([text, done]);
            }
            if (chance(0.01)) { stopped = true; crew.stop(); }
            if (wild && chance(0.02)) clock = 9e9;
            await delay(r() * 3);
            if (chance(0.05) && says < 6) { const text = "tin-" + ++says + "-" + seed; const done = crew.say(text); if (done) said.push([text, done]); }
            if (dead.has(at)) throw Object.assign(Error("QUOTA"), { kind: "quota" });
            if (chance(errorRate)) {
              const kind = pick(["busy", "lost", "empty", "empty", "quota", "login", "model", undefined]);
              if (kind === "quota" || kind === "login") dead.add(at);
              if (kind === "lost" && chance(0.5)) s.closed = true;
              tick("error " + kind);
              throw Object.assign(Error(kind === "quota" ? "QUOTA" : "lạ"), kind ? { kind, ...(kind === "lost" && chance(0.3) && { late: true }) } : {});
            }
            const v = {}, names = [...crew.actors.map((a) => "@" + a.tag), ...pool.map((p) => "@" + p.tag), "@Lạ"];
            if (chance(chaos * 0.6)) v.send = Array.from({ length: 1 + Math.floor(r() * 3) }, () => ({ to: pick(names), text: chance(0.05) ? "" : "hỏi " + turn, effort: pick(["low", "high", "sai"]) }));
            if (chance(chaos * 0.4)) v.spawn = Array.from({ length: 1 + Math.floor(r() * 4) }, (_, i) => ({ name: "việc " + i, task: chance(0.05) ? "" : "làm " + turn, ...(chance(0.5) && { account: pick(["a1", "a2", "a3", "a9", "Quế"]) }) }));
            if (chance(0.2)) v.edit = { summary: "Đổi", work: [{ member: pick(["a1", "a2", "@Mây", "@Mochi"]), paths: [pick(["src/a.ts", "src/b.ts", ".env", "src/A.ts"])], task: "đổi" }], reviews: chance(0.5) ? [{ member: pick(["a1", "a2", "a3"]), task: "soát" }] : [] };
            if (chance(0.1)) v.remember = [{ text: "nhớ " + turn, always: true }];
            const text = chance(0.12) ? "" : "Lời " + actor.tag + " " + turn;
            const raw = text + (Object.keys(v).length ? chance(0.1) ? "\n```hub\n{hỏng\n```" : hub(v) : "");
            return chance(0.1) ? { text: raw, cut: true, [RAW]: raw } : { text: raw };
          } finally {
            running--;
            accountBusy.set(at, accountBusy.get(at) - 1);
            busy.set(actor, false);
          }
        },
        close() { if (!s.shut) closed++; s.shut = s.closed = true; },
      };
      return s;
    },
  });
  // Every session that was opened must be closed, except the lead's when it may stay.
  let out, error;
  const result = await Promise.race([crew.run().then((v) => { out = v; }, (e) => { error = e; }), delay(8000).then(() => "hang")]);
  assert.notEqual(result, "hang", "the room never ended");
  await delay(4);
  const why = () => crew.events.map((e) => e.n + " " + e.kind + " " + e.from?.tag + " → " + (e.to || []).map((t) => t.tag) + ": " + e.text + (e.conclusion ? " [KẾT]" : "")).join("\n");
  try {
    assert(!broken.length, "broken: " + broken);
    assert(crew.used <= crew.limit, "over the limit " + crew.used + "/" + crew.limit);
    assert(crew.limit <= limit + 40, "limit grew");
    const last = crew.events.filter((e) => e.conclusion);
    assert(crew.events.every((e, i) => e.n === i && typeof e.text === "string" && e.text && !/undefined|\[object|```hub/.test(e.text)), "bad event");
    if (out) {
      tick(out.edit ? "edit" : out.cut ? "cut" : "done");
      assert.equal(last.length, 1, "conclusions " + last.length);
      assert.equal(last[0].text, out.text);
      assert(out.text.trim() && out.turns === crew.used);
      if (!out.edit && crew.left() > 1) for (const a of crew.actors) assert(!crew.pending(a) && !a.owes.size && !a.waiting.size, "unfinished " + a.tag + " owes " + [...a.owes].map((x) => x.tag || x) + " waits " + [...a.waiting].map((x) => x.tag));
      if (out.cut) assert(last[0].cut || crew.left() < 3 || crew.actors.some((a) => crew.pending(a)) || crew.lead.inbox.some((m) => m.kind === "reply"), "cut without a reason");
      // What the user wrote was read by that person, or the summary says that it was not.
      for (const [text, to] of said) assert(heard.some((h) => h.includes(text)) || out.missed.includes(to), "lost message " + text + " to " + to + " missed " + out.missed);
      assert(out.missed.every((tag) => crew.actors.some((a) => a.tag === tag)));
      if (out.edit) assert(!out.missed.includes(crew.lead.tag));
      for (const f of out.failed) assert(f.name && f.error, "failed " + JSON.stringify(f));
      // Whoever was named worked, came as reviewer, failed, or had no turn left.
      const idle = crew.actors.filter((a) => a.role === "member" && !a.turns && !a.failed && !(out.edit?.reviewers.some((x) => x.profileId === a.profile.id)));
      if (idle.length) { tick("idle member"); assert(crew.limit - crew.used <= 1 || dead.size || out.edit, "idle " + idle.map((a) => a.tag) + " with turns left " + (crew.limit - crew.used)); }
      const open = opened - closed;
      assert(crew.stays ? open <= 1 : open === 0, "left open " + open);
      if (crew.stays && open) assert(crew.lead.session && !crew.lead.session.shut);
    } else {
      tick(stopped ? "stopped" : "failed " + error.kind);
      assert(stopped ? /Đã dừng/.test(error.message) : error.kind || /lạ/.test(error.message), String(error.stack));
      assert.equal(opened, closed, "left open");
      if (!stopped) assert(error.account, "no account on " + error);
      // Nobody else could have answered.
      if (!stopped) assert(!crew.actors.some((a) => a !== crew.lead && a.role === "member" && !a.failed && !a.replaced), "somebody could still answer: " + error);
    }
    if (!usePaid && !spare) assert(!crew.actors.some((a) => a.profile.method === "api"), "paid account used");
    if (!usePaid && spare) assert(crew.actors.filter((a) => a.profile.method === "api").every((a) => a.profile.id === "p8" && a === crew.lead || a.parent?.profile.id === "p8" || a.replaced), "paid helper");
    if (verbose) console.log(why(), "\n", out || error);
  } catch (e) {
    console.log("SEED " + seed + ": " + e.message + "\n" + JSON.stringify({ limit, used: crew.used, named: named.map((p) => p.tag), request, missed: out?.missed, failed: out?.failed, error: error?.message }) + "\n" + why() + "\n");
    return false;
  }
  return true;
}
let bad = 0;
for (let i = from; i < from + count; i += 40) {
  const done = await Promise.all(Array.from({ length: Math.min(40, from + count - i) }, (_, k) => one(i + k).catch((e) => (console.log("SEED " + (i + k) + " threw " + e.stack), false))));
  bad += done.filter((x) => !x).length;
  if (bad > 6) break;
}
console.log({ bad, stats });
