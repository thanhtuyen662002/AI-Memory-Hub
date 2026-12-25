// Which account an AI is signed in to: read from the files its program leaves,
// shown on this PC and nowhere else. Invented people only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Hub } from "../agent/hub.mjs";
import { identity } from "../agent/identity.mjs";
import { world } from "./pair-world.mjs";
import { person } from "./run-world.mjs";

const put = (path, v) => (mkdirSync(dirname(path), { recursive: true }), writeFileSync(path, typeof v === "string" ? v : JSON.stringify(v)));
const ticket = (v) => ["e30", Buffer.from(JSON.stringify(v)).toString("base64url"), "x"].join(".");
const home = () => mkdtempSync(join(tmpdir(), "hub-who-"));
const line = (who) => "I1225 server_oauth.go:12] applyAuthResult: email=" + who + ", authMethod=consumer, quotaProject=\n";

test("each AI says who is signed in, and nothing is made up", () => {
  const codex = { agent: "codex", method: "device" }, a = home();
  assert.equal(identity(codex, a), "");
  put(join(a, ".codex/auth.json"), { tokens: { id_token: ticket({ email: "may@example.test", name: "Mây" }) } });
  assert.equal(identity(codex, a), "may@example.test");
  assert.equal(identity({ ...codex, method: "api" }, a), "");
  assert.equal(identity({ ...codex, method: "token" }, a), "");
  put(join(a, ".codex/auth.json"), { tokens: { id_token: ticket({ name: "Mây" }) } });
  assert.equal(identity(codex, a), "Mây");
  for (const broken of ["{", "null", { tokens: { id_token: "không phải vé" } }]) {
    put(join(a, ".codex/auth.json"), broken);
    assert.equal(identity(codex, a), "");
  }
  const claude = { agent: "claudecode", method: "subscription" }, b = home();
  put(join(b, ".claude/.claude.json"), { oauthAccount: { emailAddress: "bo@example.test", displayName: "Bơ" } });
  assert.equal(identity(claude, b), "bo@example.test");
  put(join(b, ".claude/.claude.json"), {});
  assert.equal(identity(claude, b), "");
});
test("Antigravity: the newest sign-in of its own home, and the file of one kept apart", () => {
  const agy = { agent: "antigravity", method: "device" }, h = home(), dir = join(h, ".gemini/antigravity-cli");
  put(join(dir, "log/cli-20260101_100000.log"), line("cu@example.test"));
  put(join(dir, "log/cli-20260102_100000.log"), "I1225 start\n" + line("moi@example.test"));
  put(join(dir, "log/cli-20260103_100000.log"), "I1225 start\n" + line(""));
  assert.equal(identity(agy, h), "moi@example.test");
  put(join(dir, "antigravity-oauth-token-unified"), { id_token_email: "rieng@example.test", token: "bí mật" });
  assert.equal(identity(agy, h), "moi@example.test");
  assert.equal(identity({ ...agy, apart: true }, h), "rieng@example.test");
});
test("the name stays on the PC: not in the list for other machines, for AIs or in the memory", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), { hub } = pc, { desk } = hub.connector;
  await hub.dispatch({ op: "project", project: "Quán Mây" });
  const s = desk.scope(desk.actor), who = person("Mây");
  s.save("profiles", [who]);
  put(join(s.root, who.id, ".codex/auth.json"), { tokens: { id_token: ticket({ email: "rieng.tu@example.test" }) } });
  const ask = (more) => desk.handle(desk.actor, { op: "info", project: "Quán Mây", hub: 2, ...more });
  assert.equal((await ask()).profiles[0].who, "rieng.tu@example.test");
  assert(!JSON.stringify(await ask({ rosterOnly: true })).includes("rieng.tu"));
  assert(!JSON.stringify([desk.roster(), s.load("profiles", []), hub.log.all]).includes("rieng.tu"));
  for (let i = 0; i < 2; i++) await hub.sync();
  assert(!JSON.stringify(w.room().hub.log.all).includes("rieng.tu"));
});
