// The owner speaks while helpers work, and they finish during the lead's answer to that.
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
const { Crew } = await import(pathToFileURL(process.argv[2] || "server/crew.mjs").href);
const pool = [{ id: "p1", tag: "Mây", name: "Mây ☁️", agent: "codex" }, { id: "p2", tag: "Bơ", name: "Bơ", agent: "codex" }];
const hub = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";
async function run(name, script, extra = {}) {
  const seen = {}, order = [];
  const crew = new Crew({ members: ["p1"], pool, limit: 10, request: "yêu cầu gốc", pause: async () => {}, ...extra,
    open: (actor) => ({ persistent: true, ask: async (prompt) => {
      const n = (seen[actor.tag] = (seen[actor.tag] || 0) + 1);
      order.push(actor.tag);
      const line = script[actor.tag]?.[n - 1];
      const text = typeof line === "function" ? await line(prompt, crew, actor) : line;
      if (text === undefined) throw Error("unexpected turn " + actor.tag + " " + n + "\n" + prompt.slice(-300));
      return { text };
    }, close() {} }) });
  const out = await crew.run().catch((e) => ({ text: "ERROR " + e.message }));
  console.log(name + "\n  result: " + out.text.replace(/\n/g, " ⏎ ") + "\n  order:  " + order.join(" ") + "\n  said:   " + crew.events.filter((e) => e.kind === "say").map((e) => e.from.tag + (e.conclusion ? "✓" : "") + ":" + e.text.replace(/\n/g, " ").slice(0, 40)).join(" | "));
}
await run("helpers end during the answer to the owner", {
  Mây: ["Chia việc." + hub({ spawn: [{ name: "a", task: "x" }, { name: "b", task: "y" }] }), async () => (await delay(40), "Đã nhận, mình sẽ gộp."), (p) => "Kết luận. " + (p.includes("kết quả 1") && p.includes("kết quả 2") ? "đủ hai phần" : "THIẾU PHẦN")],
  Mây_1: [async (_p, crew) => (crew.say("xem cả phần quên mật khẩu"), await delay(12), "kết quả 1")],
  Mây_2: [async () => (await delay(15), "kết quả 2")],
});
await run("a named member ends during the answer to the owner", {
  Mây: [async (_p, crew) => (await delay(5), "Phần A."), async () => (await delay(40), "Đã nhận."), (p) => "Kết luận. " + (p.includes("Phần B") ? "đủ" : "THIẾU")],
  Bơ: [async (_p, crew) => (await delay(12), crew.say("thêm ý này"), await delay(12), "Phần B.")],
}, { members: ["p1", "p2"], limit: 12 });
await run("a named member is faster than the lead", {
  Mây: [async () => (await delay(40), "Phần A."), (p) => "Kết luận. " + (p.includes("Phần B") ? "đủ" : "THIẾU")],
  Bơ: ["Phần B."],
}, { members: ["p1", "p2"], limit: 12 });
await run("nothing left to spend: the answer still counts", {
  Mây: [async () => (await delay(40), "Phần A."), (p) => "Kết luận. " + (p.includes("Phần B") ? "đủ" : "THIẾU")],
  Bơ: ["Phần B."],
}, { members: ["p1", "p2"], limit: 2 });
