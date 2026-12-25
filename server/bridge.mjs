import { randomUUID, createHash } from "node:crypto";
import { seal, open } from "../agent/log.mjs";
import { guard } from "./files.mjs";
const uuid = (s) => typeof s === "string" && /^[a-f0-9-]{36}$/.test(s);
const str = (x, n) => {
  guard(typeof x === "string" && x.trim().length > 0 && x.length <= n);
  return x.trim();
};
// A machine reports every few seconds. After this long it counts as offline.
const quiet = 35000;
// Counts, a state and one sentence. File names never get here.
const summary = (rows) =>
  (Array.isArray(rows) ? rows : [])
    .filter(
      (m) =>
        uuid(m?.project) &&
        [m.files, m.waiting, m.at].every((n) => Number.isSafeInteger(n) && n >= 0),
    )
    .slice(0, 50)
    .map(({ project, files, waiting, at, state, issue }) => ({
      project,
      files,
      waiting,
      at,
      ...(typeof state === "string" && /^[a-z]{1,12}$/.test(state) && { state }),
      ...(typeof issue === "string" && issue && { issue: issue.slice(0, 120) }),
    }));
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
    accounts.db.exec(
      "CREATE TABLE IF NOT EXISTS computers(actor TEXT,id TEXT,name TEXT,at INTEGER,mirror TEXT,PRIMARY KEY(actor,id))",
    );
    accounts.db.exec("CREATE TABLE IF NOT EXISTS computer_rights(actor TEXT,id TEXT,projects TEXT,PRIMARY KEY(actor,id))");
    // Kept apart from the machines, so the release before this one still runs.
    accounts.db.exec("CREATE TABLE IF NOT EXISTS computer_builds(actor TEXT,id TEXT,build INTEGER,PRIMARY KEY(actor,id))");
  }
  // Machines that are off stay in the list, also after a restart of the service.
  known(actor) {
    const user = { devices: new Map(), requests: new Map() };
    for (const { id, name, at, mirror, build, allowed } of this.accounts.db
      .prepare("SELECT c.*,b.build,r.projects allowed FROM computers c LEFT JOIN computer_rights r ON r.actor=c.actor AND r.id=c.id LEFT JOIN computer_builds b ON b.actor=c.actor AND b.id=c.id WHERE c.actor=?")
      .all(actor))
      user.devices.set(id, { id, name, at, projects: [], ...(allowed && {rights:'read',rightProjects:JSON.parse(allowed)}), mirror: JSON.parse(mirror), build: build ?? undefined });
    this.users.set(actor, user);
    return user;
  }
  forget(actor, devices, id) {
    devices.delete(id);
    for (const table of ["computers", "computer_builds", "computer_rights"]) this.accounts.db.prepare("DELETE FROM " + table + " WHERE actor=? AND id=?").run(actor, id);
  }
  has = (actor, id) => this.users.get(actor)?.devices.get(id)?.have ?? -1;
  peers(actor, a) {
    guard(uuid(a.device));
    const now = Date.now();
    const { devices, requests } = this.users.get(actor) || this.known(actor);
    for (const [k, v] of requests) if (now - v.at > 120000) requests.delete(k);
    const me = a.device,
      live = (d) => now - d.at < quiet,
      // By name, so that no machine changes its place while somebody looks.
      list = () =>
        [...devices.values()]
          .map(({ kept, ...d }) => ({ ...d, live: live(d) }))
          .sort((x, y) => x.name.localeCompare(y.name, "vi") || (x.id < y.id ? -1 : 1));
    if (a.op === "pulse") {
      guard(
        Array.isArray(a.projects) &&
          a.projects.length < 200 &&
          a.projects.every(uuid),
      );
      const old = devices.get(me),
        d = { id: me, name: str(a.name, 48), at: now, projects: a.projects, ...(a.rights==="read" && {rights:"read"}), mirror: summary(a.mirror), build: Number.isSafeInteger(a.build) && a.build >= 0 ? a.build : undefined };
      if (!old && devices.size >= 32) {
        // The one that has been away longest makes room.
        const [away] = [...devices.values()].filter((x) => !live(x)).sort((x, y) => x.at - y.at);
        guard(away, "Đã có 32 máy đang kết nối.");
        this.forget(actor, devices, away.id);
      }
      if (d.rights) d.rightProjects=[...new Set([...d.projects,...d.mirror.map(m=>m.project)])].sort();
      if (JSON.stringify(old?.rightProjects)!==JSON.stringify(d.rightProjects)) {
        if (d.rights) this.accounts.db.prepare("INSERT OR REPLACE INTO computer_rights VALUES(?,?,?)").run(actor,me,JSON.stringify(d.rightProjects));
        else this.accounts.db.prepare("DELETE FROM computer_rights WHERE actor=? AND id=?").run(actor,me);
      }
      // How far this machine has read what the account shares.
      if (Number.isSafeInteger(a.have) && a.have >= 0) d.have = a.have;
      // Once a minute is enough for a list that must survive a restart.
      const fresh = now - (old?.kept || 0) < 60000;
      d.kept = fresh ? old.kept : now;
      devices.set(me, d);
      if (!old || old.build !== d.build) {
        if (d.build === undefined) this.accounts.db.prepare("DELETE FROM computer_builds WHERE actor=? AND id=?").run(actor, me);
        else this.accounts.db.prepare("INSERT OR REPLACE INTO computer_builds VALUES(?,?,?)").run(actor, me, d.build);
      }
      if (!fresh)
        this.accounts.db
          .prepare("INSERT OR REPLACE INTO computers VALUES(?,?,?,?,?)")
          .run(actor, me, d.name, now, JSON.stringify(d.mirror));
      const item = [...requests.values()].find((r) => r.to === me && !r.result);
      return {
        item: item && {
          id: item.id,
          from: item.from,
          to: item.to,
          body: item.body,
        },
        devices: list(),
      };
    }
    if (a.op === "devices") {
      const gone = devices.get(a.forget);
      if (gone) {
        guard(!live(gone), "Máy này đang kết nối. Tắt Hub Windows trên máy đó trước.");
        this.forget(actor, devices, gone.id);
      }
      return { devices: list() };
    }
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
          live(target) &&
          target.projects.includes(a.projectId),
        "Máy đó đang tắt hoặc chưa cho phép nhận việc. Mở Hub trên máy đó, hoặc để VPS trả lời.",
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
            ? "Dịch vụ AI trên VPS chưa trả lời. Thử lại sau ít phút."
            : e.message.slice(0, 180),
      });
    }
  }
}
