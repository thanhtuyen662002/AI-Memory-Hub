// The accounts of one person, named on every machine and signed in on each.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { elsewhere, signIns } from "../server/profile-routing.mjs";
import { world } from "./pair-world.mjs";

const project = "Cá nhân", person = (agent, name, more = {}) => ({ id: randomUUID(), agent, name, method: "browser", state: "ready", created: 1, ...more });

test("one account counts once, by its key or by its name", () => {
  const a = person("codex", "Nắng"), b = person("codex", "Mưa"), c = person("antigravity", "Nắng");
  assert.deepEqual(signIns([a, person("codex", "Khóa", { method: "api", key: "k" }), person("codex", "Bão", { method: "token", token: "t" }), person("codex", "Dở", { state: "pending" })]), [{ key: a.id, agent: "codex", name: "Nắng" }]);
  const places = [{ name: "VPS", accounts: signIns([a, b, c]) }, { name: "PC", accounts: signIns([{ ...b, id: randomUUID() }, a]) }];
  assert.deepEqual(elsewhere([], places).map((x) => [x.agent, x.name, x.at]), [["codex", "Nắng", ["VPS", "PC"]], ["codex", "Mưa", ["VPS", "PC"]], ["antigravity", "Nắng", ["VPS"]]]);
  // Under another name here, and by the same name without a link.
  assert.deepEqual(elsewhere([person("codex", "Khác", { link: a.id }), person("codex", "mưa")], places).map((x) => [x.agent, x.name]), [["antigravity", "Nắng"]]);
});

test("the VPS, the PC and the laptop name what the others have, and no sign-in leaves a machine", async (t) => {
  const w = await world(t), pc = w.machine("pc"), laptop = w.machine("laptop"), sent = [];
  w.net.refuse = (a) => (a.op === "roster" && sent.push(JSON.stringify(a)), "");
  const vault = (m) => m.hub.connector.desk.scope(m.hub.connector.desk.actor);
  pc.hub.connector.cfg.name = "PC";
  laptop.hub.connector.cfg.name = "Laptop";
  const nang = person("codex", "Nắng", { issue: "", secret: "never" }), gio = person("antigravity", "Gió");
  vault(pc).save("profiles", [nang, person("codex", "Khóa", { method: "api", key: "sk-never" })]);
  w.engine.scope(w.actor).save("profiles", [gio]);
  const cloud = () => w.engine.handle(w.actor, { op: "info", project });
  const missing = async (m) => {
    await m.hub.connector.roster(true);
    return (await m.act("state")).elsewhere.map((x) => [x.name, x.at]);
  };
  await pc.hub.connector.roster();
  assert.deepEqual(await missing(laptop), [["Gió", ["VPS"]], ["Nắng", ["PC"]]]);
  assert.deepEqual(await missing(pc), [["Gió", ["VPS"]]]);
  assert.deepEqual((await cloud()).elsewhere.map((x) => [x.name, x.at]), [["Nắng", ["PC"]]]);
  assert.ok(sent.length && !/never|Khóa|state|method/.test(sent.join()), sent.join());
  // Nothing new is not told again, a change is told at once.
  const count = sent.length;
  await pc.hub.connector.roster();
  assert.equal(sent.length, count);
  // Signed in on the laptop under the same account, then renamed there.
  const { key } = (await laptop.act("state")).elsewhere.find((x) => x.name === "Nắng");
  const { desk } = laptop.hub.connector;
  desk.login = () => {};
  const { id } = await laptop.act("add", { agent: "codex", method: "browser", name: "Nắng", link: key });
  desk.update(vault(laptop), id, { state: "ready" });
  await laptop.act("account", { id, actionType: "rename", name: "Nắng riêng", previous: "Nắng" });
  assert.deepEqual(await missing(laptop), [["Gió", ["VPS"]]]);
  await laptop.hub.connector.roster();
  assert.deepEqual((await cloud()).elsewhere.map((x) => [x.name, x.at]), [["Nắng riêng", ["Laptop", "PC"]]]);
  assert.deepEqual(await missing(pc), [["Gió", ["VPS"]]]);
  // Removed on the PC, it is still on the laptop, so the PC offers it again.
  await pc.act("drop", { id: nang.id });
  pc.hub.connector.nextRoster = 0;
  assert.deepEqual(await missing(pc), [["Gió", ["VPS"]], ["Nắng riêng", ["Laptop"]]]);
  // A machine that was taken off the list takes its names with it.
  await pc.hub.connector.rpc("roster", { forget: laptop.hub.log.device });
  assert.deepEqual((await cloud()).elsewhere, []);
  // Another person sees nothing of it, and nonsense is refused.
  assert.deepEqual((await w.engine.handle(randomUUID(), { op: "info", project })).elsewhere, []);
  const say = (x) => w.engine.handle(w.actor, { op: "roster", device: randomUUID(), name: "X", accounts: [x] });
  await assert.rejects(say({ key: "x", agent: "codex", name: "A" }));
  await assert.rejects(say({ key: randomUUID(), agent: "gemini", name: "A" }));
  await assert.rejects(say({ key: randomUUID(), agent: "codex", name: "sk-" + "a1B2".repeat(12) }));
});

test("without a network or with an older VPS the accounts of the PC work as ever", async (t) => {
  const w = await world(t), pc = w.machine("pc"), { connector } = pc.hub;
  connector.desk.scope(connector.desk.actor).save("profiles", [person("codex", "Nắng")]);
  w.net.refuse = (a) => (a.op === "roster" ? "Yêu cầu không hợp lệ." : "");
  await connector.roster();
  const tries = () => w.calls.filter((c) => c === "pc:roster").length;
  assert.equal(tries(), 1);
  await connector.roster(true);
  assert.equal(tries(), 1);
  const state = await pc.act("state");
  assert.deepEqual([state.profiles.length, state.elsewhere], [1, []]);
});
