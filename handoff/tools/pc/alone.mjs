// The older personal Hub: its own sign-in, with a pretend VPS in this process.
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { from } from "./base.mjs";
import { world } from "./world.mjs";
const { Gate } = await from("agent/gate.mjs");
const { Accounts } = await from("server/accounts.mjs");

export async function alone({ owner } = {}) {
  const w = world();
  const accounts = new Accounts(w.dir);
  // An in-memory box for the sealed key instead of a file on the VPS.
  let raw = null;
  const crypto = await import("node:crypto");
  const revision = (x) => (x === null ? "none" : crypto.createHash("sha256").update(x).digest("hex"));
  const pc = await w.machine("PC-01", false);
  writeFileSync(join(pc.base, "profile.json"), JSON.stringify({ ip: "192.0.2.1", key: "x" }));
  const call = async (path, body) => {
    if (w.net.down) throw new TypeError("fetch failed");
    if (path !== "/api/account") return pc.call(path, body);
    try {
      return Response.json(accounts.act(JSON.parse(body), true));
    } catch (e) {
      return Response.json({ error: e.message }, { status: 403 });
    }
  };
  const gate = new Gate(pc.hub, {}, call);
  gate.id = "owner";
  const { url, origin } = await pc.open(gate);
  // These need ssh on this PC. The page gets the same shapes from here.
  const pretend = {
    invite: (a) => ({ file: JSON.stringify({ invited: accounts.act({ op: "invite", email: a.email }, true).email }) }),
    cancel: (a) => accounts.act({ op: "cancel", id: a.id }, true),
    prepareDirect: () => ({ device: accounts.act({ op: "companion" }, true).id.slice(0, 12) }),
    companion: () => ({ file: "{}", device: accounts.act({ op: "companion" }, true).id.slice(0, 12) }),
    recoveryStatus: () => ({ enabled: raw !== null, revision: revision(raw) }),
    recoverySave: (a) => {
      if (a.adminPassword !== "mat-khau-chu") throw Error("Email hoặc mật khẩu chưa đúng.");
      raw = a.password;
      return { enabled: true, revision: revision(raw) };
    },
    recoveryRemove: (a) => {
      if (a.adminPassword !== "mat-khau-chu") throw Error("Email hoặc mật khẩu chưa đúng.");
      raw = null;
      return { enabled: false, revision: "none" };
    },
  };
  const intercept = (p, more = {}) =>
    p.route("**/hub/account", async (route) => {
      const a = JSON.parse(route.request().postData()),
        f = more[a.op] || pretend[a.op];
      if (!f) return route.continue();
      try {
        await route.fulfill({ json: await f(a) });
      } catch (e) {
        await route.fulfill({ status: 400, json: { error: e.message } });
      }
    });
  const close = async () => {
    accounts.db.close();
    await w.close();
  };
  return { ...w, pc, gate, accounts, url, origin, intercept, close };
}
