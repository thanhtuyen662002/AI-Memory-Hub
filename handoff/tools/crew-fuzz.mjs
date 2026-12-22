// Random rooms: every part somebody was asked for must reach the lead before it concludes.
// node handoff/tools/crew-fuzz.mjs server/crew.mjs 2400 [first seed] [v: show this one]
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
const { Crew } = await import(pathToFileURL(process.argv[2]).href);
const rounds = Number(process.argv[3] || 400), first = Number(process.argv[4] || 1);
const hub = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";
const random = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const trouble = (kind) => Object.assign(Error(kind === "quota" ? "QUOTA" : "x"), { kind });
const bad = new Map(), stats = { ok: 0, failed: 0, turns: 0 };
async function round(seed) {
  const r = random(seed * 7919 + 13), pick = (l) => l[Math.floor(r() * l.length)], maybe = (p) => r() < p;
  const pool = ["Mây", "Bơ", "Mochi", "Sen"].slice(0, 1 + Math.floor(r() * 4)).map((tag, i) => ({ id: "p" + i, tag, name: tag, agent: i === 2 ? "antigravity" : "codex" }));
  const members = pool.slice(0, 1 + Math.floor(r() * pool.length)).map((p) => p.id);
  const limit = pick([1, 2, 3, 4, 6, 10, 16]);
  const persistent = maybe(0.5), errors = maybe(0.3), slow = maybe(0.5) ? 14 : 4;
  const log = [], prompts = [], said = [];
  let n = 0, peak = 0, running = 0, extras = 0;
  const per = {};
  const crew = new Crew({
    members, pool, limit, request: "yêu cầu " + (maybe(0.2) && members.length > 1 ? "@Mây viết rồi @Bơ phản biện" : "gốc"), pause: async () => {},
    open: (actor) => ({
      persistent: persistent && actor.profile.agent === "codex",
      ...(persistent && maybe(0.5) && { steer: async (text) => { await delay(1); if (!actor.running || maybe(0.2)) return false; prompts.push({ tag: actor.tag, text, lead: actor === crew.lead }); return true; } }),
      ask: async (prompt) => {
        const id = ++n, acc = actor.profile.id;
        prompts.push({ tag: actor.tag, text: prompt, lead: actor === crew.lead, id });
        peak = Math.max(peak, ++running);
        per[acc] = (per[acc] || 0) + 1;
        if (running > 4) problem("more than four at once");
        if (per[acc] > 3) problem("more than three with one account");
        await delay(Math.floor(r() * slow));
        // The owner says something in the middle.
        if (maybe(0.12) && extras < 3) { extras++; const w = "U" + ++n; try { const to = maybe(0.5) ? crew.actors[Math.floor(r() * crew.actors.length)].tag : undefined; if (crew.say(w, to)) said.push({ w, to }); } catch {} await delay(Math.floor(r() * slow)); }
        running--; per[acc]--;
        if (errors && maybe(0.12)) { log.push(actor.tag + " fails"); throw trouble(pick(["quota", "login", "busy", "lost", "empty"])); }
        const others = crew.actors.filter((a) => a !== actor).map((a) => a.tag), v = {};
        if (crew.left() > 0 && maybe(actor === crew.lead ? 0.4 : 0.15)) {
          if (others.length && maybe(0.5)) v.send = [{ to: "@" + pick(others), text: "Q" + id }];
          if (actor.role !== "helper" && maybe(0.6)) v.spawn = Array.from({ length: 1 + Math.floor(r() * 3) }, (_, i) => ({ name: "v" + id + i, task: "S" + id + i, account: "a" + (1 + Math.floor(r() * pool.length)) }));
        }
        const text = maybe(0.04) ? "" : "T" + id + "!";
        log.push(actor.tag + " #" + id + " " + JSON.stringify(v));
        return { text: text + (Object.keys(v).length ? hub(v) : "") };
      },
      close() {},
    }),
  });
  const mail = [], deliver = crew.deliver.bind(crew);
  crew.deliver = (to, m) => { mail.push({ to, m, lead: to === crew.lead, at: prompts.length }); return deliver(to, m); };
  const problem = (t) => { const l = bad.get(t) || []; l.push(seed); bad.set(t, l); };
  let out, error;
  const timer = delay(4000).then(() => "hang");
  const got = await Promise.race([crew.run().then((v) => (out = v), (e) => (error = e)), timer]);
  if (got === "hang") return problem("never ends");
  stats.turns += crew.used;
  if (crew.used > crew.limit) problem("used " + (crew.used - crew.limit) + " more than allowed");
  if (error) { stats.failed++; if (!errors) problem("error without a cause: " + error.message); return; }
  stats.ok++;
  if (!out.text?.trim()) problem("empty result");
  const final = crew.events.filter((e) => e.conclusion);
  if (final.length !== 1) problem(final.length + " conclusions");
  if (crew.events.at(-1) !== final[0] && crew.events.slice(crew.events.indexOf(final[0]) + 1).some((e) => e.kind === "say")) problem("somebody spoke after the conclusion");
  // Every answer that was sent to the lead has to be in something it read.
  const heard = prompts.filter((p) => p.lead || p.tag === crew.lead.tag).map((p) => p.text).join("\n");
  const spent = crew.limit - crew.used < 1;
  for (const { to, m, lead } of mail) {
    if (!lead || to !== crew.lead || m.kind !== "reply" || !m.from?.tag) continue;
    const key = m.text.match(/T\d+!/)?.[0];
    if (key && !heard.includes(key) && !spent && !crew.lead.replaced && !out.cut && !out.text.includes(key)) problem("an answer for the lead was never read");
    if (key && !heard.includes(key) && spent && !out.cut) problem("(turns used up) an answer for the lead was never read, and the result does not say so");
  }
  for (const { w } of said) if (!prompts.some((p) => p.text.includes(w)) && !out.missed.length && !out.failed.length && !errors) problem("the owner's words were never read");
  if (process.argv[5]) { console.log(log.join("\n")); console.log(crew.events.map((e) => e.kind + " " + e.from.tag + " " + (e.text || "").replace(/\n/g, " ").slice(0, 60) + (e.conclusion ? " ✓" : "") + " → " + (e.to || []).map((t) => t.tag)).join("\n")); console.log(out); }
}
if (process.argv[5]) await round(first);
else for (let i = 0; i < rounds; i += 60) await Promise.all(Array.from({ length: Math.min(60, rounds - i) }, (_, k) => round(first + i + k)));
console.log(JSON.stringify(stats));
for (const [t, l] of bad) console.log(l.length + " × " + t + " · seeds " + l.slice(0, 6).join(", "));
process.exit();
