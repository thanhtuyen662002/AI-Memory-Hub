import { mkdirSync, statfsSync } from "node:fs";
import { join } from "node:path";
import { arch, totalmem, freemem, uptime, availableParallelism } from "node:os";
import { createHmac, randomUUID } from "node:crypto";
import { transfer,readAttachments,bindAttachments,releaseAttachments } from "../agent/attachments.mjs";
import {pending} from "../agent/approval.mjs";
import { shareable } from "../agent/digest.mjs";
import { Hub } from "../agent/hub.mjs";
import { compact, doomedNow, dropIndex, strip, wipeDue, wipeRow } from "../agent/wipe.mjs";
import { unreachable } from "../agent/network.mjs";
import { stable, clean, open, seal } from "../agent/log.mjs";
import { Ledger } from "../server/ledger.mjs";
import { Bridge } from "../server/bridge.mjs";
import { guard, checkFiles } from "../server/files.mjs";
import { share, used, onDisk, full, forFiles, dropCopies } from "./space.mjs";
import { Semantic } from "../agent/semantic.mjs";
import { Worker } from "node:worker_threads";

// One model for the service. Results are dispatched only to the requesting
// index and the worker never receives credentials or a database handle.
function sharedEncoder(folder) {
  let seq = 0,
    again = 0,
    worker;
  const pending = new Map();
  // A worker that broke is replaced when somebody needs it, once a minute at most.
  function start() {
    const w = (worker = new Worker(new URL("./embedding.mjs", import.meta.url), {
      workerData: folder,
      execArgv: [],
    }));
    again = Date.now() + 60000;
    const fail = () => {
      if (worker !== w) return;
      worker = null;
      for (const p of pending.values()) p.reject(Error("E5"));
      pending.clear();
    };
    w.on("error", fail);
    w.on("exit", fail);
    w.on("message", ({ id, error, vectors }) => {
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (error) p.reject(Error("E5"));
      else p.resolve(vectors);
    });
  }
  start();
  return {
    close() {
      again = Infinity;
      worker?.terminate();
    },
    encode(texts) {
      return new Promise((resolve, reject) => {
        if (!worker && Date.now() > again) start();
        if (!worker || pending.size >= 200) return reject(Error("E5"));
        const id = ++seq;
        pending.set(id, { resolve, reject });
        worker.postMessage({ id, texts });
      });
    },
  };
}

const allowed = new Set(
  "view destination attachment models project sync backup semantic tree branch share search context preview discard import note feedback review release grant decline changes undo resume saveDraft dropDraft stop say delete rename checkpoint reject artifact run hybrid".split(
    " ",
  ),
);
const hybrid = new Set(
  "state configure cloudQuotas info account add finishLogin retry drop limits route versions upgrade stop poll heads forgetMachine teamSend teamImport teamDelete teamList download upload".split(
    " ",
  ),
);
const engineOps = new Set(
  "info account roster add finishLogin retry drop limits route versions upgrade stop poll heads download upload start say checkPlan changes undo dropDraft".split(
    " ",
  ),
);
const peerOps = new Set(
  "pulse devices enqueue respond reply withdraw".split(" "),
);
// What is left of them where the VPS only keeps the memory: no AI works here,
// and neither a conversation nor a file of a project is taken.
const memoryOps = new Set("view project sync backup note review digest doc delete clear wipe hybrid".split(" "));
const memoryHybrid = new Set("state forgetMachine teamSend teamImport teamDelete teamList download upload".split(" "));
// Files that were kept here before can still be fetched and deleted on the website.
const ownRpc = new Set("info download upload".split(" "));
const memoryRpc = new Set("roster pulse devices teamSend teamDelete teamList".split(" "));
const uuid = (v) => typeof v === "string" && /^[a-f0-9-]{36}$/.test(v);
const actor = (email) => stable("finora:web:v1/" + email);
export function engineCall(key) {
  guard(/^[0-9a-f]{64}$/.test(key));
  return (actor, a) =>
    fetch("http://127.0.0.1:47841/execute", {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
      body: JSON.stringify({ actor, a }),
      redirect: "error",
      signal: AbortSignal.timeout(40000),
    });
}
// `newest`: when the release of Hub Windows was packed that this website hands out.
export function rooms(dir, key, db, execute, model, updating = () => false, newest, { memoryOnly = false, clock = Date.now } = {}) {
  let draining = false,
    closing = false;
  const unsent = "Hub đang cập nhật. Yêu cầu chưa được gửi. Vui lòng thử lại sau ít giây.";
  const acceptRun = () => guard(!draining && !updating(), unsent);
  // No answer is not a refusal: the PC keeps its files and asks again.
  const onlyMemory = "VPS chỉ còn giữ bộ nhớ chung. Cập nhật Hub Windows trên máy này để tiếp tục.";
  const silent = () => Object.assign(Error("VPS không phản hồi. Thử lại sau ít phút."), { transient: true });
  // PCs that wait for news of their runs.
  const polls = new Set();
  const shared = memoryOnly || !model ? undefined : sharedEncoder(model);
  const users = new Map(),
    peers = new Bridge({ db }, key.toString("hex"));
  const derive = (name) =>
    createHmac("sha256", key)
      .update("rooms/" + name)
      .digest();
  const teamKey = derive("teams");
  const user = (email) =>
    db
      .prepare(
        "SELECT email,team,role,otp IS NOT NULL AS mfa FROM users WHERE email=? AND blocked=0 AND proof IS NOT NULL",
      )
      .get(email);
  function team(u, a) {
    const email = u.email;
    if (a.op === "teamSend") {
      const other = user(String(a.email).trim().toLowerCase());
      guard(
        typeof a.text === "string" &&
          a.text.length <= 60000 &&
          u.team &&
          other &&
          other.team === u.team &&
          other.email !== email,
        "Chọn một thành viên đang hoạt động trong nhóm.",
      );
      const id = randomUUID();
      const body = seal(
        teamKey,
        { id, task: email, device: other.email, kind: "team" },
        { project: a.project, text: a.text },
      );
      db.prepare("INSERT INTO team_notes VALUES(?,?,?,?,?)").run(
        id,
        email,
        other.email,
        body,
        Date.now(),
      );
      return { id };
    }
    if (a.op === "teamDelete" && uuid(a.id)) {
      db.prepare(
        "DELETE FROM team_notes WHERE id=? AND (source=? OR target=?)",
      ).run(a.id, email, email);
      return { ok: true };
    }
    guard(a.op === "teamList");
    return {
      items: db
        .prepare(
          "SELECT * FROM team_notes WHERE source=? OR target=? ORDER BY at DESC LIMIT 100",
        )
        .all(email, email)
        .map(({ id, source, target, body, at }) => ({
          id,
          at,
          email: email === source ? target : source,
          sent: email === source,
          ...open(teamKey, {
            id,
            task: source,
            device: target,
            kind: "team",
            blob: body,
          }),
        })),
    };
  }
  // The administrator owns the VPS. Everybody else has a share of its disk.
  const unlimited = (email) => user(email)?.role === "admin";
  const noRoom = (r) => full(r, unlimited(r.email));
  function remove(r) {
    r.hub.dismiss();
    clearInterval(r.hub.poll);
    clearInterval(r.hub.heartbeat);
    clearTimeout(r.hub.timer);
    clearTimeout(r.hub.debounce);
    r.hub.semantic?.close();
    r.hub.log.db.close();
    r.ledger.db.close();
    r.hub.log.key.fill(0);
    users.delete(r.email);
  }
  // Loading takes a while and the search by meaning comes back even later, so
  // what was loaded stays for hours. With many people the longest idle one goes.
  const gc = setInterval(() => {
    const idle = [...users.values()]
      .filter(({ busy, hub }) =>
        !busy && !hub.waiting.size && !hub.runs.size && !hub.log.syncing && !hub.log.saving && !hub.semantic?.building)
      .sort((a, b) => a.last - b.last);
    for (const r of idle)
      if (Date.now() - r.last > (users.size > 20 ? 900000 : 6 * 3600000)) remove(r);
  }, 60000);
  gc.unref();
  function room(email) {
    const cached = users.get(email);
    if (cached) {
      cached.last = Date.now();
      return cached;
    }
    guard(users.size < 100, "Đang có quá nhiều người dùng. Thử lại sau ít phút.");
    const id = actor(email),
      folder = join(dir, "rooms", id);
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const ledger = new Ledger(folder);
    const call = async (path, body) => {
      const a = JSON.parse(body);
      if (path === "/api/sync") return Response.json(ledger.sync(a, true));
      guard(path === "/api/hybrid");
      const u = user(email);
      guard(u || a.op === "stop", "Tài khoản đã khóa.");
      guard(!memoryOnly || memoryRpc.has(a.op) || ownRpc.has(a.op), onlyMemory);
      if (peerOps.has(a.op)) return Response.json({ ...peers.peers(id, a), ...(a.op === "devices" && { newest }) });
      if (["teamSend", "teamDelete", "teamList"].includes(a.op))
        return Response.json(team(u, a));
      guard(engineOps.has(a.op));
      if (a.op === "upgrade")
        guard(
          u.role === "admin" && u.mfa,
          "Cần quyền quản trị và xác minh hai bước.",
        );
      // Only upgrades use the maintenance scope. Personal tasks never become owner jobs.
      const response = await execute(a.op === "upgrade" ? "owner" : id, a);
      if (["info", "versions", "upgrade"].includes(a.op) && response.ok) {
        if (a.op === "upgrade") return Response.json({ ok: true });
        return Response.json({
          ...(await response.json()),
          admin: !!(u.role === "admin" && u.mfa),
        });
      }
      return response;
    };
    const hub = new Hub(folder, call, derive("log/" + id), false, memoryOnly);
    hub.member = id;
    hub.ledger = ledger;
    if (shared) hub.semantic = new Semantic(hub.log, model, shared.encode);
    const r = { id, hub, ledger, email, grants:new Map(), last: Date.now(), busy: 0 };
    hub.log.fileRoom = () => forFiles(r, unlimited(email));
    users.set(email, r);
    return r;
  }
  function stop(email) {
    const r = users.get(email);
    if (r) {
      for (const run of r.hub.runs.values()) run.controller.abort();
      r.hub.dismiss();
    }
    peers.users.delete(actor(email));
  }
  // A page that waits for news. That is no work, so nothing waits for it.
  async function watch(r, a) {
    if (!r.hub.online) await r.hub.sync();
    return r.hub.watch(a);
  }
  // The same for a PC. It ends with the service, and the PC asks the next one.
  async function poll(r, data) {
    const { promise, reject } = Promise.withResolvers();
    polls.add(reject);
    try {
      return await Promise.race([r.hub.call("/api/hybrid", JSON.stringify(data)), promise]);
    } finally {
      polls.delete(reject);
    }
  }
  // What a stop of the service would lose or do twice: a request, a message the
  // AI service does not have yet, a stop it has not heard of, a result that is
  // being written. Any other run goes on there, and the next Hub gets its end.
  const midway = ({ hub, busy }) =>
    busy || [...hub.runs.values()].some((run) =>
      run.ending || run.controller.signal.aborted || !hub.log.events.has(run.row("start")));
  async function dispatch(email, a) {
    guard(!closing, a?.op === "view" ? "Hub đang cập nhật. Trang sẽ tự kết nối lại." : unsent);
    guard(user(email));
    guard(
      a && typeof a === "object" && (memoryOnly ? memoryOps : allowed).has(a.op),
      "Thao tác không khả dụng trên web.",
    );
    guard([a.task, a.id].every((v) => !v || uuid(v)));
    guard(
      !a.project ||
        (typeof a.project === "string" &&
          a.project.trim().length > 0 &&
          a.project.length <= 80),
    );
    if (["run", "grant", "resume"].includes(a.op)) acceptRun();
    if (a.op === "run" && Array.isArray(a.members)) {
      const { project, task, id, text, members, file, context, attachments } = a;
      guard(task && id && members.length <= 4 && members.every((m) => typeof m === "string" && m.length <= 60));
      a = { op: "run", project, task, id, new: a.new === true, text, members, paid: a.paid === true, file, context, attachments, ...(a.selected !== undefined && {target:a.target, selected:a.selected}) };
    } else if (a.op === "run") {
      guard(a.target === "cloud" || uuid(a.target));
      guard(typeof a.write === "boolean" && typeof a.approved === "boolean");
      guard(
        Array.isArray(a.modes) &&
          a.modes.length <= 4 &&
          a.modes.every(
            (m) => m === null || (typeof m === "string" && m.length <= 16),
          ),
      );
    }
    if (a.op === "hybrid") {
      guard((memoryOnly ? memoryHybrid : hybrid).has(a.action), "Thao tác không khả dụng trên web.");
      if (a.action === "configure") {
        guard(a.target === "cloud" || uuid(a.target));
        a = {
          op: "hybrid",
          project: a.project,
          action: a.action,
          target: a.target,
        };
      }
      if (a.action === "upload") {
        guard(
          a.confirm === true &&
            Array.isArray(a.remove) &&
            a.remove.every((x) => typeof x === "string"),
        );
        checkFiles(a.files);
        guard(!memoryOnly || !a.files.length, "VPS không nhận tệp của dự án nữa. Tệp nằm trên máy của bạn hoặc trên GitHub.");
      }
    }
    const r = room(email);
    if (a.op === "view" && a.seen) return watch(r, a);
    r.busy++;
    try {
      const { hub } = r;
      if (!hub.online) await hub.sync();
      if (a.op === "clear") {
        guard(a.confirm === true);
        return await (r.clearing ??= clear(r).finally(() => (r.clearing = null)));
      }
      if (a.op === "wipe") {
        guard(a.confirm === true);
        return await (r.clearing ??= anew(r, a.projects === true).finally(() => (r.clearing = null)));
      }
      if (a.op === "semantic" && !hub.semantic) return { state: "unavailable" };
      if (a.action === "download" || a.action === "upload") {
        guard(a.op === "hybrid");
        return hub.connector.rpc(a.action, {
          project: clean(a.project?.trim() || "Cá nhân"),
          files: a.files,
          remove: a.remove,
          base: a.base,
          withheld: a.withheld,
        });
      }
      if (["run", "note", "import", "project"].includes(a.op) || (a.op === "doc" && ["begin", "finish"].includes(a.action)))
      {
        const why = noRoom(r);
        guard(!why, why + (unlimited(email) ? "" : memoryOnly ? " Xóa bớt tài liệu, ghi nhớ hoặc tóm tắt cũ rồi thử lại." : " Xóa bớt cuộc trò chuyện cũ rồi thử lại."));
      }
      if (a.op === "backup") {
        await hub.sync();
        if (hub.log.saving) throw Error("Đang sao lưu, vui lòng đợi.");
      }
      if (["run", "grant", "resume"].includes(a.op)) acceptRun();
      if(a.op==="grant" && hub.log.events.get(a.id)?.deskTicket){
        const plan=pending(hub.log.rows(a.task));
        guard(a.confirmed===true && !a.box && !a.download && plan?.id===a.id && plan.project===a.project &&
          plan.approval.hubTools && !plan.stale && plan.deskTicket,"Cần duyệt đúng kế hoạch trên máy đang mở.");
        // Only this authenticated web request can create a short-lived grant.
        // A sync event or a tool call cannot mint or restore one.
        for(const [k,g] of r.grants)if(g.until<Date.now())r.grants.delete(k);
        guard(r.grants.size<48,"Đang có nhiều yêu cầu chờ.");
        r.grants.set(plan.id,{project:plan.project,task:plan.task,id:plan.id,deskTicket:plan.deskTicket,until:Date.now()+15000});
        return {sent:true};
      }
      return (await hub.dispatch(a)) ?? { ok: true };
    } finally {
      r.busy--;
    }
  }
  // Conversations from before the VPS only kept the memory. They may go once a
  // machine that is on now has every one of them.
  function talks(email) {
    const { log } = room(email).hub, tasks = new Set();
    let last = 0;
    for (const e of log.events.values()) {
      if (shareable(e, e.kind)) continue;
      tasks.add(e.task);
      last = Math.max(last, log.seqs.get(e.id) || 0);
    }
    const holders = !tasks.size ? [] : peers.peers(actor(email), { op: "devices", device: log.device }).devices
      .filter((d) => (d.live ?? Date.now() - d.at < 35000) && peers.has(actor(email), d.id) >= last).map((d) => d.name);
    return { tasks, holders };
  }
  // Everything from before goes, here and on every machine (`wipe.mjs`).
  async function anew(r, projects) {
    const { hub, ledger } = r;
    hub.log.add(...wipeRow(projects));
    strip(ledger.db, "events", doomedNow(hub.log).keys());
    await hub.sync();
    guard(!wipeDue(hub.log), "Chưa xóa xong. Hãy bấm lại sau ít phút.");
    hub.tidy();
    ledger.db.exec("DELETE FROM claims");
    compact(ledger.db);
    hub.ping();
    return {};
  }
  async function clear(r) {
    const { tasks, holders } = talks(r.email), { hub, ledger } = r, { log } = hub;
    guard(tasks.size, "Trên VPS không còn cuộc trò chuyện nào.");
    guard(holders.length, "Chưa có máy nào đang mở có đủ các cuộc trò chuyện này. Mở Hub Windows, đợi đồng bộ xong rồi thử lại.");
    const ids = [...log.events.values()].filter((e) => !shareable(e, e.kind)).map((e) => e.id);
    for (const db of [ledger.db, log.db]) db.exec("PRAGMA secure_delete=FAST");
    try {
      const sent = ledger.db.prepare("DELETE FROM events WHERE id=?"), known = log.db.prepare("DELETE FROM log WHERE id=?");
      for (let i = 0; i < ids.length; i += 400) {
        const some = ids.slice(i, i + 400);
        for (const db of [ledger.db, log.db]) db.exec("BEGIN");
        for (const id of some) (sent.run(id), known.run(id));
        for (const db of [ledger.db, log.db]) db.exec("COMMIT");
        for (const id of some) (log.events.delete(id), log.seqs.delete(id));
        await new Promise((next) => setImmediate(next));
      }
      ledger.db.exec("DELETE FROM claims");
      dropIndex(log.db);
      for (const task of tasks) if (!log.rows(task).length) log.onErase(task);
      // Without this the disk stays as full as it was.
      for (const db of [ledger.db, log.db]) db.exec("VACUUM; PRAGMA wal_checkpoint(TRUNCATE)");
    } finally {
      for (const db of [ledger.db, log.db]) db.exec("PRAGMA secure_delete=ON");
    }
    // The daily copies hold them as well. A new one is made of what is left.
    dropCopies(log.dir);
    await log.snapshot(true);
    hub.ping();
    return { count: tasks.size };
  }
  // What each person takes, for the administrator and for themselves.
  const storage = (email, own) => ({
    ...(own && memoryOnly && (({ tasks, holders }) => tasks.size && { talks: tasks.size, holders })(talks(email))),
    used: users.has(email) ? used(users.get(email)) : onDisk(join(dir, "rooms", actor(email))),
    limit: unlimited(email) ? null : share,
  });
  function status(email) {
    const disk = statfsSync(dir);
    return {
      snapshot: null,
      ...(email && { storage: storage(email, true) }),
      server: {
        at: Date.now(),
        os: "Oracle Linux",
        arch: arch(),
        cpu: availableParallelism(),
        ram: totalmem(),
        available: freemem(),
        disk: disk.blocks * disk.bsize,
        free: disk.bavail * disk.bsize,
        uptime: Math.floor(uptime()),
      },
    };
  }
  // Once a day, and when the room opens.
  function merge(r) {
    const today = Math.floor(clock() / 86400000);
    if (r.merged === today) return;
    r.merged = today;
    if (r.ledger.merge(clock())) r.hub.log.settle(r.ledger.ended);
  }
  async function device(email, a) {
    if (closing) throw silent();
    guard(user(email));
    const r = room(email),
      data = a.data,
      waits = data?.op === "poll";
    if (!waits) r.busy++;
    try {
      if (a.op === "status") return status();
      guard(!memoryOnly || a.op !== "attachment", onlyMemory);
      if(a.op==="attachment") {
        guard(typeof data?.project==="string" && data.project.trim() && data.project.length<=80);
        if(data.action==="release") {
          releaseAttachments(r.hub.log,clean(data.project),data.task,data.token);
          return {};
        }
        if(data.action==="resolve") {
          const {name,text,refs}=readAttachments(r.hub.log,clean(data.project),data.task,data.msg,data.ids,true,data.token);
          return {name,text,refs};
        }
        return await transfer(r.hub.log,clean(data.project),data);
      }
      if (a.op === "sync") {
        guard(Array.isArray(data?.batch) && data.batch.length <= 100);
        // What only takes something away makes room.
        const why = data.batch.some((x) => x?.kind !== "delete") && noRoom(r);
        if (why)
          throw Object.assign(
            Error(unlimited(email) ? why : "Chỗ lưu của bạn trên web đã đầy. Mở trang web và xóa bớt " + (memoryOnly ? "tài liệu, ghi nhớ hoặc tóm tắt cũ" : "cuộc trò chuyện cũ") + ", máy này sẽ tự gửi tiếp."),
            { kind: "full" },
          );
        for (const entry of data.batch) {
          const content = open(r.hub.log.key, entry);
          guard(
            content &&
              typeof content.project === "string" &&
              content.project.length <= 80 &&
              typeof content.type === "string",
          );
          guard(!memoryOnly || shareable(content, entry.kind), onlyMemory);
        }
        merge(r);
        const output = r.ledger.sync(data), { floor } = r.ledger;
        // It was away when these ends were merged. So it gets all of them once,
        // as the rows it knows, before it reads on behind them.
        if (data.cursor < floor && output.items.at(-1)?.seq >= floor) {
          const { log } = r.hub;
          output.items.unshift(...r.ledger.ended.map((task) => {
            const x = { task, id: stable("ended/" + task), kind: "delete", base: 0, device: log.device };
            return { seq: floor, ...x, blob: seal(log.key, x, { at: 0, project: "Cá nhân", type: "erased" }) };
          }));
        }
        if(r.grants.size){
          const now=Date.now();
          for(const [id,g] of r.grants)if(g.until<=now || pending(r.hub.log.rows(g.task))?.id!==id)r.grants.delete(id);
          output.webApprovals=[...r.grants.values()].map(({until,...g})=>({...g,remaining:Math.min(15000,until-now)}));
        }
        if (data.batch.length) {
          await r.hub.log.syncing;
          await r.hub.sync();
        }
        for(const entry of data.batch) {
          const e=r.hub.log.events.get(entry.id);
          if (e?.type==="user" && e.attachments?.length) {
            try {bindAttachments(r.hub.log,e.project,e.task,e.id,e.attachments.map(f=>f.id));}
            catch { /* A message originating on another PC may have only local files. */ }
          }
        }
        return output;
      }
      guard(a.op === "hybrid" && data && data.op !== "upgrade");
      guard(!memoryOnly || memoryRpc.has(data.op), onlyMemory);
      if (data.op === "upload") {
        guard(data.confirm === true);
        try {
          checkFiles(data.files);
        } catch (e) {
          // A PC with the rules of this version leaves such a file out by itself.
          // One from before sends everything at once, so the other files wait too.
          throw Error(e.message + " Các tệp khác của dự án trên máy này cũng phải đợi. Cập nhật Hub Windows để chúng được gửi.");
        }
      }
      const response = await (waits ? poll(r, data) : r.hub.call("/api/hybrid", JSON.stringify(data))).catch((e) => {
        throw unreachable(e) ? silent() : e;
      });
      if (response.status >= 500) throw silent();
      const v = await response.json();
      if (!response.ok)
        throw Object.assign(Error(v.error || "Yêu cầu không hợp lệ."), { kind: v.kind, stale: v.stale, account: v.account });
      if (data.op === "info" || data.op === "versions") v.admin = false;
      // The open pages show which machines are on and what they are waiting for.
      if (data.op === "pulse") r.hub.renew("machines");
      if (data.op === "roster" && v.changed) r.hub.renew("accounts");
      return v;
    } finally {
      if (!waits) r.busy--;
    }
  }
  return {
    async codexToken(email, sid, { action, id, name, token, ticket }) {
      guard(user(email) && uuid(sid));
      const result = await execute(actor(email), {
        op:"codexToken", sid, action, id, name, token, ticket,
      });
      const value = await result.json();
      guard(result.ok, value.error);
      if (action === "commit") users.get(email)?.hub.renew("accounts");
      return value;
    },
    async browser(email, sid, { action, id, name, code, state }) {
      guard(user(email) && uuid(sid));
      const result = await execute(actor(email), {
        op: "codexBrowser", action, sid, id, name, code, state,
      });
      const value = await result.json();
      guard(result.ok, value.error);
      if (action === "commit") users.get(email)?.hub.renew("accounts");
      return value;
    },
    // Before the service stops. `longest`: the AI service may not answer at all.
    async drain(longest = 60000) {
      draining = true;
      const until = Date.now() + longest;
      while ([...users.values()].some(midway) && Date.now() < until)
        await new Promise(resolve => setTimeout(resolve, 150));
      closing = true;
      for (const { hub } of users.values()) {
        hub.suspended = true;
        hub.dismiss();
      }
      for (const end of polls) end(silent());
      for (const { hub } of users.values()) {
        await hub.log.syncing;
        if (hub.log.pending) await hub.sync();
      }
    },
    // The AI service keeps a session open for the next message of this person,
    // which will not come. Nobody waits for this, and it may fail.
    async rest(email, stop) {
      try {
        await (await execute(actor(email), { op: "rest", ...(stop && { stop: true }) })).text();
      } catch {}
    },
    wake: (email) => users.get(email)?.hub.dismiss(),
    dispatch,
    status,
    storage,
    stop,
    // The administrator empties what a member has here. The account stays.
    async empty(email) {
      const r = room(email);
      r.busy++;
      try {
        if (!r.hub.online) await r.hub.sync();
        await (r.clearing ??= anew(r, true).finally(() => (r.clearing = null)));
      } finally {
        r.busy--;
      }
    },
    room,
    device,
    peers,
    close() {
      shared?.close();
      clearInterval(gc);
      for (const r of users.values()) remove(r);
    },
  };
}
