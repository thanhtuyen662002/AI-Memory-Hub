// An approved plan on the VPS. AIs write it as a draft, the Hub there tests it,
// others review it, and only then the project changes. Here is what the
// conversation keeps of that, and what the owner can do before and after.
import { setTimeout as delay } from "node:timers/promises";
import { stable } from "./log.mjs";
import { decision, outdated, pending, requested } from "./approval.mjs";
import { Run, check, paid, place, settled, trouble } from "./vps-run.mjs";

const replan = "Nhắn “Lập lại kế hoạch” để làm tiếp.";

export class Build extends Run {
  kind = "build";
  // `from`: the end of an earlier run. Its draft goes on, within the same plan.
  constructor(hub, plan, from) {
    super(hub, plan.project, plan.task, (from || plan).id);
    this.plan = plan;
    this.from = from;
    this.since = hub.log.events.get(this.row("start"))?.at || this.since;
  }
  // The owner approved the files, the people and what they cost. The VPS checks
  // the first two again, now and when it starts.
  async order() {
    const { hub, project, task, plan, from } = this, { connector } = hub, { paid: agreed = [], ...edit } = plan.approval;
    const info = await connector.prepare(project, true);
    check(info.teamBuildVersion > 1, "VPS chưa có bản mới để các AI sửa tệp. Hãy cập nhật VPS.");
    const unsaid = [...edit.parts, ...edit.reviewers].find((s) =>
      !agreed.includes(s.alias) && info.profiles.some((p) => p.id === s.profileId && paid(p)));
    check(!unsaid, unsaid?.alias + " tính phí theo lượt mà kế hoạch chưa nêu. " + replan);
    const { stale = [] } = await connector.rpc("checkPlan", { project, plan: edit });
    if (stale.length) throw Object.assign(Error("Tệp đã đổi sau khi lập kế hoạch: " + stale.join(", ") + ". " + replan), { stale });
    const rows = hub.log.rows(task);
    return {
      agent: edit.parts[0].agent, task, models: this.tuning().models,
      teamBuild: {
        plan: edit, request: requested(rows, plan), draft: from?.draft,
        analysis: rows.findLast((e) => e.run === plan.run && e.conclusion)?.text.slice(0, 12000),
      },
    };
  }
  accepted(state) {
    const { hub, project, task, run, plan, from } = this;
    this.source = state.agent;
    if (!from) hub.log.add(task, { project, run, ...decision(plan.id, "granted") }, { id: stable("granted/" + plan.id) });
    this.add("start", { type: "start", source: state.agent, ref: run, write: true, text: "Bắt đầu" });
  }
  hear(state) {
    for (const [i, out] of (state.outputs || []).entries()) {
      if (i < this.heard) continue;
      this.heard = i + 1;
      this.add("out" + i, {
        type: out.agent === "test" ? "test" : "answer", source: out.agent, alias: out.used, text: out.text,
        ok: out.ok, failed: out.failed, report: out.report, tuning: out.tuning, reported: out.reported, usage: out.usage,
      });
    }
    this.source = state.agent || this.source;
    this.speaker = state.speaker;
    this.stage = this.step = state.stage || state.step || "Đang sửa tệp";
  }
  heard = 0;
  async end(state, error) {
    const { hub, project, task, plan, from } = this, { log } = hub;
    // It never began. The plan, or the draft, waits as before.
    if (!log.events.has(this.row("start"))) {
      if (error?.stale?.length && !from)
        log.add(task, { project, ...outdated(plan.id, error.stale) }, { id: stable("stale/" + plan.id + error.stale.join()) });
      if (this.unwatched) log.add(task, { project, type: "finish", ...trouble(error) });
      return;
    }
    const result = state?.summary;
    if (result?.applied)
      this.add("progress", {
        type: "progress", cloud: true, revision: result.revision,
        text: "Yêu cầu · " + requested(log.rows(task), plan).slice(0, 400) + "\n" + result.text,
      }, { kind: "checkpoint", base: log.rows(task).filter((e) => e.kind === "checkpoint").length });
    const kept = {
      ref: plan.id, turns: result?.turns, people: result?.people,
      draft: result ? result.draft : await this.left(),
      ...(result?.problems?.length > 0 && { missing: result.problems }),
    };
    const who = [...plan.approval.parts, ...plan.approval.reviewers].find((p) => p.profileId === result?.account)?.alias;
    this.finish({
      ...kept,
      ...(result?.applied
        ? { state: "done", saved: result.paths, save: result.save, text: result.text }
        : this.stopped(state)
          ? { state: "cancelled", text: result?.draft ? result.text : "Đã dừng. Chưa có tệp nào thay đổi." }
          : result && state.status === "done"
            ? {
                state: ["test", "review"].includes(result.error) || (!result.error && result.draft) ? "unverified" : result.error ? "failed" : "partial",
                text: result.text, error: result.error, account: who,
              }
            : trouble(error || Object.assign(Error(state.error), { kind: state.kind }))),
    });
  }
  // The VPS keeps the draft of a run that broke off, under the id of the job.
  async left() {
    const { hub, project, run, from } = this;
    for (const draft of [run, from?.draft])
      if (draft && (await hub.connector.rpc("changes", { project, draft }).catch(() => null))) return draft;
  }
}

// The page waits until the VPS has the job, not until the work is done. When
// even that takes long, a refusal goes into the conversation instead.
async function start(build) {
  void build.go(() => build.order());
  const there = await Promise.race([build.known, delay(15000, "late", { ref: false })]);
  build.unwatched = there === "late";
  if (!there) throw build.error || Error("Đã dừng trước khi bắt đầu.");
}
export async function grant(hub, task, id) {
  const { log } = hub;
  await settled(hub, task);
  if (log.events.has(stable("granted/" + id)) || hub.runs.get(task)?.run === id) return;
  const plan = pending(log.rows(task));
  check(plan?.id === id, "Kế hoạch này không còn chờ duyệt.");
  place(hub, task);
  await start(new Build(hub, plan));
}
export function decline(hub, project, task, id) {
  const { log } = hub, row = stable("declined/" + id), plan = pending(log.rows(task));
  if (log.events.has(row)) return;
  check(plan?.id === id && !hub.runs.has(task), "Kế hoạch này không còn chờ duyệt.");
  const more = { project, run: plan.run };
  log.addAll([
    [task, { ...more, ...decision(id, "declined") }, { id: row }],
    [task, { ...more, type: "finish", state: "declined", ref: id, text: "Chưa có tệp nào thay đổi." }, { id: stable("declined-end/" + id) }],
  ]);
}

// The end of a run by its id, with the save or the draft it left.
function ended(hub, task, id, handle, missing) {
  const end = hub.log.events.get(id);
  check(end?.type === "finish" && end.task === task && end[handle], missing);
  return end;
}
// A draft goes on or is dropped once. After that its newest end counts.
function open(hub, task, from) {
  const later = hub.log.rows(task).some((e) => e.type === "finish" && e.at > from.at && [from.id, from.ref].includes(e.ref));
  check(!later && !hub.runs.has(task), "Bản nháp này đã được làm tiếp hoặc đã bỏ.");
}
export async function resume(hub, task, id) {
  const { log } = hub, from = ended(hub, task, id, "draft", "Không còn bản nháp để làm tiếp."), plan = log.events.get(from.ref);
  check(plan?.approval, "Không còn kế hoạch của bản nháp này.");
  await settled(hub, task);
  if (log.events.has(stable(id + ":start")) || hub.runs.get(task)?.run === id) return;
  open(hub, task, from);
  place(hub, task);
  await start(new Build(hub, plan, from));
}
export async function dropDraft(hub, project, task, id) {
  const { log } = hub, end = ended(hub, task, id, "draft", "Không còn bản nháp để bỏ."), row = stable("dropped/" + id);
  if (log.events.has(row)) return;
  open(hub, task, end);
  await hub.connector.rpc("dropDraft", { project, draft: end.draft });
  log.add(task, { project, run: end.run, type: "finish", state: "declined", ref: id, text: "Đã bỏ bản nháp. Chưa có tệp nào thay đổi." }, { id: row });
}
export function changes(hub, project, task, id) {
  const end = hub.log.events.get(id);
  check(end?.type === "finish" && end.task === task && (end.save || end.draft), "Lượt này không có thay đổi để xem.");
  return hub.connector.rpc("changes", { project, ...(end.save ? { save: end.save } : { draft: end.draft }) });
}
export async function undo(hub, project, task, id) {
  const { log } = hub, end = ended(hub, task, id, "save", "Lượt này không lưu tệp nào."), row = stable("undone/" + id);
  if (log.events.has(row)) return;
  await hub.connector.rpc("undo", { project, save: end.save, confirm: true });
  log.add(task, { project, run: end.run, type: "undone", source: "Hub", ref: id, text: "Bạn đã hoàn tác." }, { id: row });
}
