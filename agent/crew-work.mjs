// A message for the AIs on the VPS. One person leads, others join when the
// owner named them or the work needs them, and what each one says goes into the
// conversation as it happens. Nobody changes a file here. An answer may come
// with a plan for that, which then waits for the owner.
import { attachmentReader } from "./attachments.mjs";
import { nextCard } from "./card.mjs";
import { clean, stable } from "./log.mjs";
import { automaticLead, clock } from "./words.mjs";
import { cardAt, notesOf, roomContext, suggest } from "./memory.mjs";
import { decision, earlier, inWords, pending, planRow } from "./approval.mjs";
import { Run, check, paid, place, ready, settled, trouble } from "./vps-run.mjs";

// The file that came with a message, as a row of its own.
export const fileRow = (project, task, id, file) => [task, {
  project, type: "artifact", ref: id, name: file.name, text: "Tệp đầu vào · " + file.name,
  data: Buffer.from(file.text).toString("base64"),
}, { id: stable(id + ":file") }];

const accounts = "Cài đặt → Tài khoản AI";
const gone = "Tài khoản đã chọn không còn. Hãy chọn lại người trả lời.";

// The accounts the owner named. Checked before the message is stored.
function named({ profiles = [] }, ids, agreed) {
  return ids.map((id) => {
    const p = profiles.find((x) => x.id === id);
    check(p, gone);
    check(p.enabled !== false, p.name + " đang tắt trong dự án này. Bật lại trong " + accounts + ".");
    check(ready(p), p.name + " chưa đăng nhập xong. Mở " + accounts + ".");
    check(!paid(p) || agreed, p.name + " tính phí theo lượt. Hãy xác nhận trước khi gửi.");
    return p;
  });
}
// Nobody was named. The one who led here last goes on, then the project's own
// choice, then the first who still has enough. A backup account may be a paid one: choosing it was the owner's yes.
function chosen(rows, { profiles = [], routes = {} }) {
  const last = rows.findLast((e) => e.type === "start" && e.lead)?.lead;
  const { first, spare } = automaticLead(profiles.filter(ready), routes, last);
  const lead = first || spare;
  if (lead) return lead;
  // One that is only signed out has not used up anything. The owner can help there.
  const mine = profiles.filter((p) => p.enabled !== false && !paid(p)), shut = mine.filter((p) => !ready(p));
  throw Object.assign(
    Error(shut.length === mine.length
      ? "Chưa có tài khoản AI nào dùng được. Mở " + accounts + " để đăng nhập."
      : shut.length
        ? shut.map((p) => p.name).join(", ") + " cần đăng nhập, các tài khoản khác đã hết hạn mức. Mở " + accounts + "."
        : "Các tài khoản AI đều đã hết hạn mức. Sớm nhất dùng lại được lúc " + clock(Math.min(...mine.map((p) => p.blockedUntil || p.blocked))) + "."),
    { kind: shut.length || !mine.length ? "login" : "quota" },
  );
}

// Stores the message at once. Everything slow comes after, and always ends
// with a finish row.
export async function message(hub, { project, task, id, text, members, agreed, file, recall, alias, self }) {
  const { log } = hub, known = () => log.events.get(id);
  if (!known()) {
    const people = members.length ? named(await hub.connector.ai("info", { project }), members, agreed) : [];
    if(file?.hasImages)check(hub.connector.here(project) && people.length===1 && people[0].agent==="codex","Hãy chọn đúng một Codex trên máy để xem ảnh.");
    await settled(hub, task);
    if (!known()) {
      place(hub, task,project);
      const labels = people.map(({ tag, name, agent }) => ({ tag, name, agent }));
      file?.bind?.();
      let stored;
      try {
        [stored] = log.addAll([
        [task, {
          project, type: "user", source: "Bạn", alias, text, title: text.replace(/\s+/g, " ").slice(0, 90), ...(self && { self }), file: file?.name, ...(file?.refs && { attachments:file.refs }),
          ...(people.length > 0 && { people: labels.map((p) => p.tag), mentionLabels: labels }),
        }, { id }],
        ...(file && !file.refs ? [fileRow(project, task, id, file)] : []),
      ]);
        check(stored, "Cuộc trò chuyện này đã bị xóa.");
      } catch(e) {
        if(!known()) file?.unbind?.();
        throw e;
      }
      suggest(log, project, task, known());
      const room = new Room(hub, known());
      void room.go(() => room.order(members, file, recall));
    }
  }
  return { task: known().task, id };
}

// Counts from the last edit that went well, or the last time an AI began anew.
export function stuck(rows) {
  const builds = new Set(rows.filter((e) => e.type === "start" && e.write).map((e) => e.run));
  let bad = 0;
  for (const e of rows) {
    if (e.type === "start" && !e.write && bad > 1) bad = 0;
    if (e.type === "finish" && builds.has(e.run) && e.state !== "cancelled") bad = ["failed", "unverified"].includes(e.state) ? bad + 1 : e.saved || e.ready ? 0 : bad;
  }
  return bad > 1;
}
export class Room extends Run {
  kind = "room";
  constructor(hub, ask) {
    super(hub, ask.project, ask.task, ask.id);
    this.ask = ask;
    this.since = ask.at;
  }
  async order(members, file, recall) {
    const { hub, project, task, ask } = this, { log } = hub;
    const info = await hub.connector.prepare(project), rows = log.rows(task);
    check(info.crewVersion, "VPS chưa có bản mới để các AI làm việc chung. Hãy cập nhật VPS.");
    const now = info.crewVersion > 1, old = pending(rows);
    const lead = members.length ? info.profiles.find((p) => p.id === members[0]) : chosen(rows, info);
    check(lead, gone);
    if(file?.hasImages)check(hub.connector.here(project) && lead.agent==="codex","Chọn lại Codex trên máy.");
    if (!members.length) this.lead = lead.id;
    const { used, ...known } = recall
      ? { ...roomContext(log, project, task, ask.text, hub.semantic, await hub.meaning(ask.text)), earlier: earlier(rows,[ask.id],60000,await attachmentReader(hub,rows.filter(e=>e.id!==ask.id))) }
      : { used: [] };
    this.used = used;
    // Two edits went wrong one after the other: somebody with fresh eyes looks at it.
    const fresh = stuck(rows);
    const { models, auto } = this.tuning();
    return {
      agent: lead.agent, profileId: lead.id, prompt: ask.text, task, base: info.revision, write: false, models,
      crew: {
        ...(file?.hasImages && {localImages:true}),
        members: now || members.length ? members : [lead.id],
        ...(now && { lead: lead.id }),
        // On this PC only the time ends a run.
        ...(!hub.connector.here(project) && { limit: members.length > 2 ? 16 : members.length > 1 ? 12 : 10 }),
        auto,
        plans: now ? 2 : false,
        context: JSON.stringify({ ...known, file:file && {name:file.name,text:file.text}, ...(old && { draft: inWords(old) }), ...(fresh && { fresh }) }),
      },
    };
  }
  // The VPS has it. From now on this message answers a plan that waited.
  accepted(state) {
    const { hub, task, project, run } = this, old = pending(hub.log.rows(task));
    this.source = state.agent;
    this.add("start", { type: "start", source: state.agent, ref: run, lead: this.lead, context: this.used, text: "Bắt đầu" });
    if (old && old.run !== run)
      hub.log.add(task, { project, run, ...decision(old.id, "superseded", run) }, { id: stable("superseded/" + old.id) });
  }
  hear(state) {
    const crew = state.crew?.members || [], busy = crew.filter((m) => m.state === "working");
    for (const e of state.events) {
      const spoken = ["say", "error"].includes(e.kind);
      if (spoken) this.flush();
      // The last word of the lead is the result. Only the end shows which one it is.
      if (e.kind === "say" && e.from.role === "lead" && !e.to?.length && !e.asks?.length) this.held = e;
      else this.write(e);
    }
    const lead = crew.find((m) => m.role === "lead"),
      // A VPS from before `live` shows the end of what the lead writes.
      writing = state.live || (!state.version && lead?.partial ? { ...lead, text: lead.partial } : null);
    if (this.held && writing?.text && !this.held.text.startsWith(writing.text.trim())) this.flush();
    this.live = seen(writing || (this.held && { ...this.held.from, text: this.held.text }));
    this.source = busy[0]?.agent || this.source;
    this.speaker = busy.map((m) => m.name).join(", ") || undefined;
    this.stage = this.step =
      state.stage ||
      (busy.length > 1 ? busy.length + " AI đang làm cùng lúc" : busy[0] ? busy[0].name + " · " + (busy[0].step || "Đang làm") : "Đang chờ tới lượt");
  }
  // Writes what the lead said last. The live text goes in the same moment, so
  // it is never on screen twice.
  flush(more) {
    const e = this.held;
    if (!e) return;
    this.held = this.live = undefined;
    this.write(e, more);
  }
  write(e, more) {
    const { from } = e, by = { source: from.agent, alias: from.account || from.name };
    if(e.kind==="extension")return this.add("n"+e.n,{type:"test",source:"test",alias:"Công cụ",ok:e.ok,text:from.name+" · "+e.text});
    if (!["say", "error"].includes(e.kind)) return this.add("n" + e.n, { type: "step", ...by, text: from.name + " · " + e.text });
    this.add("n" + e.n, {
      type: "answer", ...by, text: e.text, to: e.to, asks: e.asks, tuning: e.tuning, reported: e.reported, usage: e.usage, pace: e.pace, teamTurn: e.turn,
      helper: from.role === "helper" ? { tag: from.tag, name: from.name, parent: from.parent } : undefined,
      mentionLabels: this.ask.mentionLabels,
      ...(e.conclusion && { conclusion: true }),
      ...(e.told && { told: true }),
      ...(e.cut && { cut: true }),
      ...(e.kind === "error" && { failed: true }),
      ...more,
    });
  }
  async end(state, error) {
    if (state?.status === "done" && state.summary) return this.conclude(state.summary);
    // Stopped, or broken on the way. What the lead wrote so far stays.
    const { live } = this;
    if (this.held) this.flush();
    else if (live?.text) {
      this.live = undefined;
      this.add("cut", { type: "answer", source: live.agent, alias: live.name, text: live.text, cut: true });
    }
    if (this.stopped(state)) return this.finish({ state: "cancelled", text: "Đã dừng." });
    this.finish(trouble(error || Object.assign(Error(state.error), { kind: state.kind, account: state.account })));
  }
  async conclude(result) {
    const { hub, project, task, run, ask, held } = this, { log } = hub, { text, edit, turns, people } = result;
    const seat = result.roster?.find((p) => p.profileId === result.lead) || this.crew.members[0],
      by = { source: seat.agent, alias: seat.account || seat.name };
    // What the owner asked to keep, and what the lead found worth keeping.
    for (const [i, note] of (result.remember || []).slice(0, 2).entries())
      hub.remember({ project, task, ref: run, text: note.text, always: note.always === true, shared: false, by: by.alias, id: this.row("note" + i) });
    const kept = notesOf(log, project).filter((n) => n.origin === run).map(({ id, text }) => ({ id, text }));
    const card = result.card && nextCard(cardAt(log, task)?.card, result.card);
    const last = { conclusion: true, ...(card && { card }), ...(typeof result.brief === "string" && result.brief && { brief: clean(result.brief).slice(0, 900) }), ...(kept.length > 0 && { remembered: kept }) };
    if (held?.text === text) this.flush(last);
    else {
      if (held && !text.includes(held.text)) this.flush();
      this.held = this.live = undefined;
      this.add("text", { type: "answer", ...by, text, mentionLabels: ask.mentionLabels, ...last });
    }
    const asked = log.rows(task).filter((e) => e.type === "user" && !e.live);
    if (result.title && asked.length === 1 && !log.rows(task).some((e) => e.type === "rename")) this.add("title", { type: "rename", auto: true, text: clean(result.title).slice(0, 100) });
    if (edit) {
      const { profiles = [] } = await hub.connector.ai("info", { project, rosterOnly: true }).catch(() => ({}));
      const names = [...edit.parts, ...edit.reviewers]
        .filter((s) => profiles.some((p) => p.id === s.profileId && paid(p)))
        .map((s) => s.alias);
      const invitation=edit.hubTools && hub.connector.here(project) && hub.connector.desk?.invite?.(project,task,this.row("plan"));
      this.add("plan", planRow(edit, { ...invitation, ...by, ref: run, paid: [...new Set(names)] }));
    }
    this.add("progress", {
      type: "progress", cloud: true, revision: result.revision,
      text: "Yêu cầu · " + ask.text.slice(0, 400) + "\nKết quả · " + text.slice(0, 1200),
    }, { kind: "checkpoint", base: log.rows(task).filter((e) => e.kind === "checkpoint").length });
    const failed = result.failed || [], missing = [
      ...failed.map((f) => f.name + " chưa xong: " + f.error),
      ...(result.missed || []).map((tag) => "Chưa kịp xử lý tin bạn nhắn cho @" + tag + "."),
    ];
    this.finish({
      turns, people,
      ...(missing.length > 0 && { missing, error: failed[0]?.kind, account: failed[0]?.name }),
      ...(edit
        ? { state: "approval", ref: this.row("plan"), text: edit.hubTools ? "Bản nháp đang chờ bạn duyệt phạm vi sửa." : "Kế hoạch sửa " + edit.paths.length + " tệp đang chờ bạn duyệt." }
        : result.cut || missing.length
          ? { state: "partial", text: "Còn phần chưa xong. Nhắn tiếp để làm tiếp." }
          : { state: "done", text: people > 1 ? people + " AI đã cùng trả lời." : "Đã trả lời." }),
    });
  }
}
const seen = (x) => (x ? { tag: x.tag, name: x.name, agent: x.agent, text: x.text } : undefined);
