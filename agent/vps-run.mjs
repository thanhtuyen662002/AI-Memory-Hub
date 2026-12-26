// One run on the VPS, from the owner's press to the row that says how it ended.
// Its id is the id of the row the owner acted on: the message, the approved
// plan, or the end of the run whose draft goes on. The VPS knows the job by
// that id, and every row of the run has an id made from it. So a second press,
// a lost connection and a restart of this Hub all meet the same run: nothing is
// started twice and nothing is written twice.
import { alone, goOn } from "./autopilot.mjs";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { clean, stable } from "./log.mjs";
import { preferences } from "./models.mjs";
import { offline, unreachable } from "./network.mjs";

export const check = (ok, text) => {
  if (!ok) throw Error(text);
};
export const ready = (p) => p.enabled !== false && (!p.state || p.state === "ready");
export const paid = (p) => p.method === "api";
// What an error means for the owner, as fields of the finish row.
export const trouble = (e) => ({
  state: "failed",
  text: unreachable(e) && !e.transient ? offline : clean(e.message || "Lượt chạy bị ngắt.").slice(0, 500),
  error: e.kind || (unreachable(e) ? "lost" : undefined),
  account: e.account,
});

export class Run {
  controller = new AbortController();
  since = Date.now();
  // `step` says the same as `stage`, for pages from before it existed.
  stage = "Đang chuẩn bị";
  step = "Đang chuẩn bị";
  source = "codex";
  partial = "";
  folder = "";
  constructor(hub, project, task, id) {
    Object.assign(this, { hub, project, task, cloud: project, run: id });
    // The name of the PC that works. Its saves and drafts lie only there.
    if (hub.connector.here(project)) this.pc = hub.connector.cfg.name;
    const known = Promise.withResolvers(), done = Promise.withResolvers();
    // True once the VPS has the job, false when it never got there.
    this.known = known.promise;
    this.know = known.resolve;
    this.done = done.promise;
    this.close = done.resolve;
  }
  row(part) {
    return stable(this.run + ":" + part);
  }
  add(part, data, opt) {
    return this.hub.log.add(this.task, { project: this.project, run: this.run, ...data }, { id: this.row(part), ...opt });
  }
  finish(fields) {
    this.add("end", { type: "finish", took: Date.now() - this.since, ...(this.pc && { pc: this.pc, ...this.hub.connector.desk?.trace?.(this) }), ...fields });
  }
  tell(stage) {
    this.stage = this.step = stage;
    this.hub.ping();
  }
  // Here, or on another page of the same person.
  stopped(state) {
    return this.controller.signal.aborted || state?.status === "cancelled";
  }
  // `prepare` makes the order for the VPS. Without it the job is there already,
  // so only its result is fetched. The page never waits for any of this.
  async go(prepare) {
    const { hub, project, task, run } = this, { signal } = this.controller;
    hub.runs.set(task, this);
    hub.ping();
    let state, shown;
    try {
      if (prepare) await this.claim();
      state = await hub.connector.run(project, run, prepare && (await prepare()), {
        signal,
        onStage: (text) => this.tell(text),
        onState: (now) => {
          if (!shown) this.accepted(now);
          this.know(true);
          this.crew = now.crew;
          this.hear(now);
          const look = JSON.stringify([this.stage, this.live, this.crew]);
          if (look !== shown) hub.ping();
          shown = look;
        },
      });
    } catch (e) {
      this.error = e;
    }
    this.ending = true;
    try {
      // A Hub that closes writes no end. The next one gets it from the VPS.
      if (hub.suspended) return;
      await this.end(state, this.error).catch((e) => this.finish(trouble(e)));
      if(this.pc && hub.connector.desk?.notice){
        const last=hub.log.rows(task).findLast(x=>x.type==="finish" && x.run===run);
        if(last && !((last.state==="approval" || last.ready) && alone(hub,project,task)))hub.connector.desk.notice(project,task,last.id,last.state==="approval");
      }
      if (this.ticket)
        hub.log.add(task, { project, type: "unlease" }, { kind: "release", id: this.ticket.slice(0, 24) + randomUUID().slice(24) });
    } finally {
      if(this.box)hub.connector.desk?.tickets?.delete(run);
      hub.runs.delete(task);
      hub.ping();
      this.know(false);
      this.close();
    }
    void goOn(hub, this);
  }
  // A message into the run. `{ ended }` when it came too late for that.
  async say(text, to, id) {
    const { hub, project, run } = this;
    if (!(await this.known)) return { ended: true };
    const send = () => hub.connector.ai("say", { project, job: run, text, to, id });
    try {
      // The VPS knows the message by its id, so a lost reply may be asked for again.
      for (let n = 1; ; n++)
        try {
          return await send();
        } catch (e) {
          if (!unreachable(e) || n > 3) throw e;
          await delay(700 * n);
        }
    } catch (e) {
      check(!unreachable(e), "Mất kết nối VPS nên tin chưa gửi được. Thử lại sau ít giây.");
      // A run that is about to end refuses too. One that goes on had a reason.
      for (let i = 0; i < 4; i++) {
        const state = await hub.connector.ai("poll", { project, job: run }).catch(() => null);
        if (state?.status !== "running") return { ended: (this.ending = true) };
        await delay(300);
      }
      throw e;
    }
  }
  // Only one machine works in a conversation. The lease names the job, so the
  // next Hub of this machine can go on with it.
  async claim() {
    const { hub, project, task } = this, { log } = hub, id = randomUUID();
    // Nobody else has this conversation, so nobody has to be asked.
    if (hub.memoryOnly) {
      this.ticket = log.add(task, { project, type: "lease", machine: hub.connector.cfg.name, ref: this.run }, { kind: "claim", id, base: 0 });
      return;
    }
    await latest(hub);
    const base = log.rows(task).filter((e) => e.kind === "checkpoint").length;
    const lease = log.make(task, { project, type: "lease", machine: hub.connector.here(project) ? hub.connector.cfg.name : "Oracle VPS", ref: this.run }, { kind: "claim", id, base });
    const { ack, items } = await hub.send({ cursor: log.cursor, batch: [lease] });
    check(ack?.[0]?.seq, "Máy khác vừa làm việc trong cuộc trò chuyện này. Đợi xong rồi gửi lại.");
    log.record(lease, ack[0].seq);
    this.ticket = id;
    // What was decided elsewhere between the two calls.
    if (items?.some((x) => x.id !== id)) await latest(hub);
  }
  // What the owner set for the models of this project.
  tuning() {
    const { cfg } = this.hub.connector, key = stable("workspace:" + this.project);
    return { models: preferences(cfg.models?.[key]), auto: cfg.fixedModels?.[key] !== true };
  }
}

// What other machines did up to now. Without it nobody can decide anything.
export const latest = async (hub) => {
  const news = hub.sync();
  // The AIs of this PC work with what it knows, also without a network.
  if (hub.memoryOnly) return void news.catch(() => {});
  return news.catch((e) => {
    throw e.kind === "full" ? e : Object.assign(Error(offline), { transient: true });
  });
};
// The run before this one may just be ending.
export async function settled(hub, task) {
  const before = hub.runs.get(task) || hub.recover(hub.log.lease(task) || {});
  if (before?.ending) await Promise.race([before.done, delay(10000, undefined, { ref: false })]);
}
// Asked right before a run is stored, without a pause in between.
export function place(hub, task, project) {
  check(!hub.suspended, "Phiên máy đã bị khóa.");
  check(!hub.runs.has(task), "Cuộc trò chuyện này đang có lượt chạy. Đợi xong hoặc bấm Dừng rồi gửi lại.");
  const lease = hub.log.lease(task);
  check(!lease, lease?.device === hub.log.device
    ? "Lượt trước bị ngắt giữa chừng. Bấm “Đã kiểm tra, làm tiếp” rồi gửi lại."
    : (lease?.machine || "Máy khác") + " đang làm việc trong cuộc trò chuyện này. Đợi xong rồi gửi lại.");
  if(project && hub.connector.here(project) && hub.connector.desk?.queued)
    return check(hub.runs.size<48,"Hàng chờ đã đủ 48 việc.");
  check([...hub.runs.values()].filter((r) => r.cloud).length < 3, "Đang có 3 lượt chạy. Đợi một lượt xong rồi gửi lại.");
}
