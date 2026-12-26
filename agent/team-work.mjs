// An approved plan on the VPS. AIs write it as a draft, the Hub there tests it,
// others review it, and only then the project changes. Here is what the
// conversation keeps of that, and what the owner can do before and after.
import { setTimeout as delay } from "node:timers/promises";
import { attachmentReader } from "./attachments.mjs";
import { stable } from "./log.mjs";
import { roomContext } from "./memory.mjs";
import { decision, outdated, pending, requested } from "./approval.mjs";
import { Run, check, latest, paid, place, settled, trouble } from "./vps-run.mjs";

const replan = "Nhắn “Lập lại kế hoạch” để làm tiếp.";
const answered = "Kế hoạch này không còn chờ duyệt.", taken = "Bản nháp này đã được làm tiếp hoặc đã bỏ.";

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
    const { hub, project, task, plan, from } = this, { connector, log } = hub, { paid: agreed = [], ...edit } = plan.approval;
    // The lease brought what other machines did meanwhile.
    if (from) check(newest(log, task, from), taken);
    else check(pending(log.rows(task))?.id === plan.id, answered);
    const info = await connector.prepare(project, true);
    check(info.teamBuildVersion > 1, "VPS chưa có bản mới để các AI sửa tệp. Hãy cập nhật VPS.");
    const unsaid = [...edit.parts, ...edit.reviewers].find((s) =>
      !agreed.includes(s.alias) && info.profiles.some((p) => p.id === s.profileId && paid(p)));
    check(!unsaid, unsaid?.alias + " tính phí theo lượt mà kế hoạch chưa nêu. " + replan);
    const { stale = [] } = await connector.ai("checkPlan", { project, plan: edit });
    if (stale.length) throw Object.assign(Error("Tệp đã đổi sau khi lập kế hoạch: " + stale.join(", ") + ". " + replan), { stale });
    const rows = log.rows(task), ask = log.events.get(plan.ref) || plan;
    // Rules bind those who write and review as well, and what was said before the
    // request may explain it.
    const { memory } = roomContext(log, project, task, ask.text, hub.semantic, await hub.meaning(ask.text), ask.at);
    if(this.box){
      check(connector.here(project) && edit.hubTools && edit.disk?.commands,"Chưa có thẻ chạy lệnh trên máy.");
      connector.desk.allowBox(project,this.run,edit.disk.commands,this.box.download,this.box.shareQA);
    }
    return {
      agent: edit.parts[0].agent, task, models: this.tuning().models,
      teamBuild: {
        plan: edit, ...(this.box && {box:true}), request: requested(rows,plan,await attachmentReader(hub,rows)), memory, draft: from?.draft,
        analysis: rows.findLast((e) => e.run === plan.run && e.conclusion)?.text.slice(0, 12000),
      },
    };
  }
  accepted(state) {
    const { hub, project, task, run, plan, from } = this;
    this.source = state.agent;
    if (!from) hub.log.add(task, { project, run, ...decision(plan.id, "granted", undefined, this.self) }, { id: stable("granted/" + plan.id) });
    this.add("start", { type: "start", source: state.agent, ref: run, write: true, text: "Bắt đầu", ...(this.self && { self: this.self }) });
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
    if (this.plan.approval.hubTools) {
      this.recent = state.steps?.filter(v=>/^(Codex|Claude Code) · /.test(v)).slice(-3);
      this.stage = this.step = state.step || state.stage || "Đang sửa bản nháp";
    } else this.stage = this.step = state.stage || state.step || "Đang sửa tệp";
  }
  heard = 0;
  async end(state, error) {
    const { hub, project, task, plan, from } = this, { log } = hub;
    // It never began. The plan, or the draft, waits as before.
    if (!log.events.has(this.row("start"))) {
      if (error?.stale?.length && !from)
        log.add(task, { project, ...outdated(plan.id, error.stale) }, { id: stable("stale/" + plan.id + error.stale.join()) });
      if (this.unwatched)
        log.add(task, { project, type: "finish", ...trouble(error), ...(from && newest(log, task, from) && { ref: plan.id, draft: from.draft, missing: from.missing, need: from.need }) });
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
      ...(result?.ready ? { ready:true } : result?.savable && { savable:true }),
      draft: result ? result.draft : await this.left(),
      ...(result?.problems?.length > 0 && { missing: result.problems }),
      // Files the approved plan does not have. Only a new plan can add them.
      ...(result?.need?.length > 0 && { need: result.need }),
    };
    const who = [...plan.approval.parts, ...plan.approval.reviewers].find((p) => p.profileId === result?.account)?.alias;
    this.finish({
      ...kept,
      ...(result?.ready ? {state:"done",text:result.text} : result?.applied
        ? { state: "done", saved: result.paths, save: result.save, text: result.text }
        // Nothing had to change, and nothing is left to do.
        : result && !result.error && !result.draft && !result.need && !result.problems?.length && state.status === "done"
          ? { state: "done", text: result.text }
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
      if (draft && (await hub.connector.ai("changes", { project, draft }).catch(() => null))) return draft;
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
export async function grant(hub, task, id,box,self) {
  const { log } = hub;
  await settled(hub, task);
  if (log.events.has(stable("granted/" + id)) || hub.runs.get(task)?.run === id) return;
  const plan = pending(log.rows(task));
  check(plan?.id === id, answered);
  place(hub, task,plan.project);
  const build=new Build(hub,plan);
  build.box=box;
  build.self=self;
  await start(build);
}
// "Nothing changed" is only true while nobody works on it, here or elsewhere.
function quiet(hub, task, id, begun) {
  const run = hub.runs.get(task)?.run || hub.log.lease(task)?.ref;
  check(run !== id, begun + " Bấm Dừng nếu không muốn làm nữa.");
  check(!hub.runs.has(task) && !hub.log.lease(task), "Cuộc trò chuyện này đang có lượt chạy. Đợi xong hoặc bấm Dừng rồi thử lại.");
}
export async function decline(hub, project, task, id) {
  const { log } = hub, row = stable("declined/" + id);
  await latest(hub);
  if (log.events.has(row)) return;
  quiet(hub, task, id, "Kế hoạch này vừa được duyệt.");
  const plan = pending(log.rows(task));
  check(plan?.id === id, answered);
  const more = { project, run: plan.run };
  log.addAll([
    [task, { ...more, ...decision(id, "declined") }, { id: row }],
    [task, { ...more, type: "finish", state: "declined", ref: id, text: "Chưa có tệp nào thay đổi." }, { id: stable("declined-end/" + id) }],
  ]);
}

// What a PC saved or kept as a draft is known only there.
function reach(hub, { pc, project, ...end }, handle) {
  check(!pc || hub.connector.desk?.knows(project, end[handle]), "Lượt này chạy trên " + pc + ". Mở Hub Windows ở máy đó để làm tiếp việc này.");
}
// The end of a run by its id, with the save or the draft it left.
function ended(hub, task, id, handle, missing) {
  const end = hub.log.events.get(id);
  check(end?.type === "finish" && end.task === task && end[handle], missing);
  reach(hub, end, handle);
  return end;
}
// A draft goes on or is dropped once. After that its newest end counts.
const newest = (log, task, from) => !log.rows(task).some((e) => e.type === "finish" && e.at > from.at && [from.id, from.ref].includes(e.ref));
export async function resume(hub, task, id, self) {
  const { log } = hub, from = ended(hub, task, id, "draft", "Không còn bản nháp để làm tiếp."), plan = log.events.get(from.ref);
  check(plan?.approval, "Không còn kế hoạch của bản nháp này.");
  await settled(hub, task);
  if (log.events.has(stable(id + ":start")) || hub.runs.get(task)?.run === id) return;
  check(newest(log, task, from) && !hub.runs.has(task), taken);
  place(hub, task,plan.project);
  await start(Object.assign(new Build(hub, plan, from), { self }));
}
export async function saveDraft(hub,project,task,id,confirmed,anyway,self) {
  const {log}=hub, row=stable("stored/"+id);
  if (log.events.has(row)) return;
  const end=ended(hub,task,id,"draft","Không có bản nháp để lưu.");
  check(end.project===project && (end.ready || (anyway && end.savable)) && newest(log,task,end) && !hub.runs.has(task) && hub.connector.desk, taken);
  const saved=await hub.connector.desk.saveDraft(project,end.draft,confirmed,anyway), rows=log.rows(task), plan=log.events.get(end.ref);
  if(log.events.has(row))return;
  const text="Đã lưu "+saved.length+" tệp."+(self?" Hub tự lưu, bạn vẫn hoàn tác được.":"");
  log.addAll([
    // The other conversations and machines hear of it, as after every saved edit.
    [task,{project,run:end.run,type:"progress",cloud:true,text:"Yêu cầu · "+(plan ? requested(rows,plan) : "").slice(0,400)+"\n"+
      text+" "+saved.slice(0,20).join(", ")+(saved.length>20 ? " và "+(saved.length-20)+" tệp khác" : "")+(plan?.approval?.summary ? "\n"+plan.approval.summary.slice(0,800) : "")},
      {id:stable("stored-progress/"+id),kind:"checkpoint",base:rows.filter((e)=>e.kind==="checkpoint").length}],
    [task,{project,run:end.run,ref:id,pc:end.pc,type:"finish",state:"done",save:end.draft,saved,text,...(self && {self})},{id:row}],
  ]);
}
export async function dropDraft(hub, project, task, id) {
  const { log } = hub, end = ended(hub, task, id, "draft", "Không còn bản nháp để bỏ."), row = stable("dropped/" + id);
  await latest(hub);
  if (log.events.has(row)) return;
  quiet(hub, task, id, "Bản nháp này vừa được làm tiếp.");
  check(newest(log, task, end), taken);
  await hub.connector.ai("dropDraft", { project, draft: end.draft });
  log.add(task, { project, run: end.run, type: "finish", state: "declined", ref: id, text: "Đã bỏ bản nháp. Chưa có tệp nào thay đổi." }, { id: row });
}
export function changes(hub, project, task, id) {
  const end = hub.log.events.get(id);
  check(end?.type === "finish" && end.task === task && (end.save || end.draft), "Lượt này không có thay đổi để xem.");
  reach(hub, end, end.save ? "save" : "draft");
  return hub.connector.ai("changes", { project, ...(end.save ? { save: end.save } : { draft: end.draft }) });
}
export async function undo(hub, project, task, id) {
  const { log } = hub, end = ended(hub, task, id, "save", "Lượt này không lưu tệp nào."), row = stable("undone/" + id);
  if (log.events.has(row)) return;
  await hub.connector.ai("undo", { project, save: end.save, confirm: true });
  log.add(task, { project, run: end.run, type: "undone", source: "Hub", ref: id, text: "Bạn đã hoàn tác." }, { id: row });
}
