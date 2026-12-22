import { randomUUID, createHash } from "node:crypto";
import { seal, open } from "../agent/log.mjs";
import { guard } from "./files.mjs";
const uuid = (s) => typeof s === "string" && /^[a-f0-9-]{36}$/.test(s);
const str = (x, n) => {
  guard(typeof x === "string" && x.trim().length > 0 && x.length <= n);
  return x.trim();
};
export class Bridge {
  constructor(accounts, key) {
    this.accounts = accounts;
    this.key = key;
    this.users = new Map();
    this.teamKey = createHash("sha256")
      .update("team:" + key)
      .digest();
    accounts.db.exec(
      "CREATE TABLE IF NOT EXISTS team_notes(id TEXT PRIMARY KEY,source TEXT,target TEXT,body TEXT,at INTEGER)",
    );
  }
  peers(actor, a) {
    guard(uuid(a.device));
    const now = Date.now();
    if (!this.users.has(actor))
      this.users.set(actor, { devices: new Map(), requests: new Map() });
    const { devices, requests } = this.users.get(actor);
    for (const [k, v] of devices) if (now - v.at > 86400000) devices.delete(k);
    for (const [k, v] of requests) if (now - v.at > 120000) requests.delete(k);
    const me = a.device;
    if (a.op === "pulse") {
      guard(devices.has(me) || devices.size < 32);
      guard(
        Array.isArray(a.projects) &&
          a.projects.length < 200 &&
          a.projects.every(uuid),
      );
      devices.set(me, {
        id: me,
        name: str(a.name, 48),
        at: now,
        projects: a.projects,
        mirror: (Array.isArray(a.mirror) ? a.mirror : [])
          .filter(
            (m) =>
              uuid(m?.project) &&
              [m.files, m.waiting, m.at].every(
                (n) => Number.isSafeInteger(n) && n >= 0,
              ),
          )
          .slice(0, 50)
          .map(({ project, files, waiting, at }) => ({ project, files, waiting, at })),
      });
      const item = [...requests.values()].find((r) => r.to === me && !r.result);
      return {
        item: item && {
          id: item.id,
          from: item.from,
          to: item.to,
          body: item.body,
        },
        devices: [...devices.values()],
      };
    }
    if (a.op === "devices") return { devices: [...devices.values()] };
    guard(uuid(a.id));
    const r = requests.get(a.id);
    if (a.op === "enqueue") {
      guard(
        !r && [...requests.values()].filter((x) => !x.result).length < 12,
        "Lệnh trùng hoặc hàng đợi đã đầy.",
      );
      // Completed replies remain available for lost acknowledgements.
      if (requests.size >= 128) {
        const oldest = [...requests.values()].find((x) => x.result);
        if (oldest) requests.delete(oldest.id);
      }
      const target = devices.get(a.to);
      guard(
        target &&
          a.to !== me &&
          now - target.at < 35000 &&
          target.projects.includes(a.projectId),
        "Máy đích đang ngoại tuyến hoặc chưa cấp quyền.",
      );
      requests.set(a.id, {
        id: a.id,
        from: me,
        to: a.to,
        body: str(a.body, 500000),
        at: now,
      });
      return { ok: true };
    }
    guard(r, "Lệnh đã hết hạn.");
    if (a.op === "respond") {
      guard(r.to === me && !r.result);
      r.result = str(a.body, 5000);
      r.at = now;
      return { ok: true };
    }
    guard(r.from === me);
    if (a.op === "withdraw") {
      requests.delete(a.id);
      return { ok: true };
    }
    return { result: r.result || null };
  }
  team(actor, a) {
    const db = this.accounts.db;
    const user = this.accounts.get(actor);
    guard(user?.proof && !user.disabled, "Đăng ký tài khoản Hub để chia sẻ.");
    const actual = this.accounts.actor(actor);
    if (a.op === "teamSend") {
      const target = db
        .prepare(
          "SELECT id FROM people WHERE email=? AND proof IS NOT NULL AND disabled=0",
        )
        .get(str(a.email, 160).toLowerCase());
      guard(
        target && this.accounts.actor(target.id) !== actual,
        "Kiểm tra email người nhận.",
      );
      const id = randomUUID();
      const body = seal(
        this.teamKey,
        { id, kind: "share" },
        { text: str(a.text, 4000), project: str(a.project, 80) },
      );
      db.prepare("INSERT INTO team_notes VALUES(?,?,?,?,?)").run(
        id,
        actual,
        this.accounts.actor(target.id),
        body,
        Date.now(),
      );
      return { id };
    }
    if (a.op === "teamDelete") {
      db.prepare(
        "DELETE FROM team_notes WHERE id=? AND (source=? OR target=?)",
      ).run(a.id, actual, actual);
      return { ok: true };
    }
    return {
      items: db
        .prepare(
          "SELECT * FROM team_notes WHERE source=? OR target=? ORDER BY at DESC LIMIT 100",
        )
        .all(actual, actual)
        .map(({ id, source, target, body, at }) => ({
          id,
          at,
          sent: source === actual,
          email: this.accounts.get(source === actual ? target : source)?.email,
          ...open(this.teamKey, { id, kind: "share", blob: body }),
        })),
    };
  }
  async handle(actor, req, res) {
    const answer = (status, v) => {
      res.writeHead(status, {
        "content-type": "application/json",
        "cache-control": "no-store",
      });
      res.end(JSON.stringify(v));
    };
    try {
      guard(req.method === "POST");
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        guard(raw.length <= 6200000);
      }
      const a = JSON.parse(raw);
      if (
        [
          "pulse",
          "devices",
          "enqueue",
          "respond",
          "reply",
          "withdraw",
        ].includes(a.op)
      )
        return answer(200, this.peers(actor, a));
      if (["teamSend", "teamDelete", "teamList"].includes(a.op))
        return answer(200, this.team(actor, a));
      const r = await fetch("http://127.0.0.1:47833/execute", {
        method: "POST",
        headers: { Authorization: "Bearer " + this.key },
        body: JSON.stringify({ actor, a }),
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      return answer(r.status, await r.json());
    } catch (e) {
      answer(400, {
        error:
          e.code || e instanceof TypeError
            ? "Không kết nối được dịch vụ Hybrid."
            : e.message.slice(0, 180),
      });
    }
  }
}
