import { setTimeout as delay } from "node:timers/promises";
import { spentSubscription } from "../agent/words.mjs";
import { cardOf } from "../agent/card.mjs";
import { clean } from "../agent/log.mjs";
import { suggested } from "../agent/models.mjs";
import { brief, quote, short } from "./brief.mjs";
import { guard } from "./files.mjs";
import { comesLater } from "./order.mjs";
import { list, splitReply } from "./reply.mjs";
import { empty, RAW } from "./sandbox.mjs";
import { Heard } from "./talks.mjs";

const USER = "user", HUB = "hub";
export const MAX_TURNS = 16;
// People at work at once, at work with one account, and helpers in one room. The
// VPS is small and shared. On a PC the owner's own machine decides.
const shared = { together: 4, account: 3, helpers: 6 }, own = { together: Infinity, account: Infinity, helpers: Infinity };
const MAX_SEND = 100, MAX_SPAWN = 100, LIFE = 1500000;
const words = (v) => clean(typeof v === "string" ? v : "").trim();
const plain = (v, n) => words(v).replace(/[\s\p{Cc}]+/gu, " ").slice(0, n);
const fold = (v) => String(v ?? "").trim().replace(/^@/, "").normalize("NFC").toLowerCase();
const asks = (m) => m.kind === "ask";
// Somebody at work, for the one who waits.
const work = (a) => "@" + a.tag + (a.task ? " (" + a.task + ")" : "");
// Two texts as one, without saying anything twice.
const both = (a, b) => (a.includes(b) ? a : b.includes(a) ? b : a + "\n\n" + b);

// What the user reads when somebody could not work.
const troubles = {
  quota: "đã hết hạn mức", login: "cần đăng nhập lại", busy: "đang quá tải", lost: "bị mất kết nối",
  empty: "không trả lời", model: "không dùng được model đã chọn",
};
const trouble = (e) => (e.late ? "chưa trả lời kịp" : troubles[e.kind]) ||
  "gặp lỗi" + (/[À-ỹ]/.test(e.message) ? ": " + plain(e.message, 160).replace(/\.$/, "") : "");
const refusal = (model) => "Tài khoản này không dùng được model " + model + ". Đang dùng model mặc định.";
// The user asked for something that holds from now on, not only for this answer.
const rule = /từ giờ|từ nay|từ lần sau|lần sau|mọi lần|lần nào cũng|quy tắc|mặc định|không bao giờ|đừng bao giờ|luôn luôn|luôn (?!đi|nhé|nha|cho|giúp|được|không)\p{L}|\balways\b|\bnever\b/iu;

// It took part in most of its own conversation. Only turns it does not know are
// worth reading again, for example the answer of somebody else.
const TALK = "# Cuộc trò chuyện này", said = /^\[\d\d\/\d\d \d\d:\d\d\] [^:\n]{1,80}: /;
function unheard(text, told) {
  const [head, ...turns] = text.split(/\n+(?=\[\d\d\/\d\d \d\d:\d\d\] )/);
  if (!turns.length) return text;
  const fresh = turns.filter((t) => t.split("\n").some((line) => line.trim() && !told.has(line) && !told.has(line.replace(said, ""))));
  return fresh.length ? head + "\n" + fresh.join("\n") : "";
}
// What an open session has not been told yet. A long text that changed only
// brings its new lines, under its first line.
function news(points, told) {
  if (!told.size) return points;
  return points.filter((p) => !told.has(p)).map((p) => (p.startsWith(TALK) ? unheard(p, told) : p)).filter(Boolean).map((p) => {
    if (p.length < 3000) return p;
    const [head, ...lines] = p.split("\n"), fresh = lines.filter((line) => !told.has(line));
    return fresh.length && [head + " (chỉ phần mới)", ...fresh].join("\n");
  }).filter(Boolean);
}

// Members and helpers work at the same time. Each has an inbox. The Hub hands
// over every message, counts every turn, and never lets a reply change rights.
//   ask    needs an answer. `for` gets it when that is not the sender.
//   reply  answers an ask.
//   note   costs no turn. It is read together with the next message.
export class Crew {
  constructor({
    members, pool, request, limit = Infinity, auto = true, plans, open, localDraft,
    memory = "", draft = "", attached = "", about = () => [], instead = "", spare, stays = false,
    tune = (_p, pick) => pick || {}, refused = () => {},
    pause = () => delay(5000 + Math.random() * 5000), now = Date.now,
  }) {
    // `slot` is the name the AIs use for an account. `key` is its credential.
    this.pool = pool.map((p, i) => ({ ...p, slot: "a" + (i + 1) }));
    Object.assign(this, {
      request, limit, auto, plans, open, localDraft, memory, draft, attached: quote(attached), about, instead, spare, stays,
      tune, refused, pause, now,
    });
    this.budget = limit;
    this.limits = localDraft ? own : shared;
    this.actors = members.map((id, i) => {
      const profile = this.pool.find((p) => p.id === id);
      guard(profile, "Tài khoản không còn khả dụng trong dự án.");
      return this.actor(profile, { tag: profile.tag, name: profile.name, role: i ? "member" : "lead" });
    });
    this.lead = this.actors[0];
    this.used = 0;
    this.extra = 0;
    this.said = [request];
    this.keep = [];
    this.active = new Set();
    // Accounts that turned out to be unusable during this run, and the leads that had to go.
    this.out = new Set();
    this.gone = [];
    this.events = [];
    this.wake = Promise.withResolvers();
    this.deadline = now() + LIFE;
  }
  // `got` are the answers it still has to sum up, `parts` is what it said, and
  // `moved` says who now waits for what somebody who had to stop asked it for.
  actor(profile, details) {
    return {
      profile, inbox: [], owes: new Set(), asked: new Set(), waiting: new Set(), joining: new Set(), moved: new Map(),
      history: [], heard: [], got: [], parts: [], seat: { step: "", partial: "" }, turns: 0, running: false, ...details,
    };
  }
  // Nobody starts anything any more.
  get over() {
    return !!(this.done || this.stopped);
  }
  left() {
    if (this.now() > this.deadline) this.limit = Math.min(this.limit, this.used + 1);
    if(this.maximum)this.limit=Math.min(this.maximum,this.limit);
    return this.limit - this.used;
  }
  // Without a number of turns nothing else would end people who go round in circles.
  circles(actor, said) {
    actor.same = said === actor.last ? actor.same + 1 : 0;
    actor.last = said;
    if (this.limit === Infinity && actor.same >= 3) this.limit = this.used + 1;
  }
  find(name) {
    const key = fold(name);
    return this.actors.find((a) => fold(a.tag) === key) || this.actors.find((a) => fold(a.name) === key);
  }
  account(name) {
    const key = fold(name);
    return this.pool.find((p) => p.slot === key || fold(p.tag) === key) || this.pool.find((p) => fold(p.name) === key);
  }
  works(p) {
    return !this.out.has(p.id) && !(p.blocked > this.now());
  }
  note(event) {
    this.events.push({ n: this.events.length, at: this.now(), ...event });
  }
  // A question, or a word for the lead, joins the turn in progress when the
  // provider allows it. Otherwise it waits for that person's next turn.
  deliver(to, message) {
    const { from, kind } = message;
    // Somebody asks a person whose turn has not come, so it comes now.
    if (kind === "ask" && to.later) {
      const text = to.later;
      to.later = "";
      this.deliver(to, { from: USER, kind, for: this.lead, text });
    }
    if (kind === "reply" && !from.inbox.some((m) => asks(m) && (m.for || m.from) === to)) to.waiting.delete(from);
    // Somebody had to finish without this answer, so the lead reads it as well.
    if (kind === "reply" && from !== this.lead && !from.failed && this.through(to)) {
      this.lead.inbox.push({ from, kind, text: message.text });
      this.reopened = true;
    }
    if (!to.running || kind === "reply" || (kind === "note" && to !== this.lead) || !to.session?.steer) to.inbox.push(message);
    else {
      const text = this.render([message]);
      const joined = to.session.steer(text).then((ok) => {
        if (!ok) to.inbox.push(message);
        else {
          to.heard.push(text);
          if (from === USER) to.joined = true;
          if (asks(message)) this.owe(to, message);
        }
        to.joining.delete(joined);
      });
      to.joining.add(joined);
    }
    this.poke();
  }
  // Has nothing more to do, so it reads nothing any more.
  through(actor) {
    return actor !== this.lead && !actor.running && !actor.owes.size;
  }
  // A second question does not close the first one, so `asked` holds only those
  // who had nothing open here before.
  owe(actor, { from, for: to = from }) {
    if (!actor.owes.has(to)) actor.asked.add(to);
    actor.owes.add(to);
  }
  poke() {
    this.wake.resolve();
    this.wake = Promise.withResolvers();
  }
  // The user can speak to anyone at any time. Each message brings one turn.
  say(text, to) {
    if (this.over) return null;
    const actor = to ? this.find(to) : this.lead;
    guard(actor, "Không tìm thấy " + plain(to, 60) + " trong lượt này.");
    guard(this.extra < 10, "Đã nhắn chen nhiều lần. Hãy đợi lượt này kết thúc.");
    this.extra++;
    this.limit++;
    text = clean(text);
    this.said.push(text);
    if (actor === this.lead) this.unheard = true;
    // Somebody whose turn has not come reads it then.
    if (actor.later) {
      actor.later += "\n\nNhắn thêm: " + text;
      actor.told = true;
    } else this.deliver(actor, { from: USER, kind: "ask", text });
    if (actor !== this.lead) this.deliver(this.lead, { from: HUB, kind: "note", text: "Người dùng vừa nhắn riêng @" + actor.tag + ": " + short(text, 3000) });
    return actor.tag;
  }
  render(messages) {
    return messages.map(({ from, kind, text }) => {
      if (from === USER) return "[NGƯỜI DÙNG]\n" + text;
      if (from === HUB) return "[Hub]\n" + text;
      return "[@" + from.tag + { ask: " nhắn bạn", reply: " trả lời bạn", note: " báo bạn" }[kind] + "]\n" + quote(text);
    }).join("\n\n");
  }
  // What the lead has to know at this moment.
  hint(actor, batch, last) {
    if (actor !== this.lead) return "";
    const lines = [];
    if (last) lines.push("Đây là lượt cuối. Viết câu trả lời đầy đủ cho người dùng từ những gì đã có, nói rõ phần còn thiếu. Không gọi thêm ai.");
    else {
      if (!actor.waiting.size && batch.some((m) => m.kind === "reply"))
        lines.push("Mọi phần đã về. Đối chiếu từng ý trong yêu cầu của người dùng rồi viết câu trả lời đầy đủ: câu đầu là kết quả, sau đó là căn cứ, cuối cùng là phần chưa làm hoặc chưa chắc, nếu có. Nêu chỗ mọi người bất đồng. Còn thiếu thì giao thêm việc.");
      if (this.left() < Infinity) lines.push(this.left() > 1 ? "Còn " + this.left() + " lượt cho cả nhóm." : "Chỉ còn lượt này và một lượt dự phòng. Đừng giao thêm việc.");
    }
    if (this.result && batch.some((m) => m.from === USER)) lines.push("Câu trả lời này thay câu trước của bạn cho người dùng, nên phải có cả phần cũ còn đúng.");
    return lines.length ? this.render([{ from: HUB, text: lines.join("\n") }]) : "";
  }
  // A reply only matters to somebody who still has to answer.
  pending(actor) {
    return actor.inbox.some(asks) || (actor.owes.size > 0 && actor.inbox.some((m) => m.kind === "reply"));
  }
  ready(actor) {
    if (actor.running || !(actor.forced ? actor.inbox.length : this.pending(actor))) return false;
    if (this.load(actor.profile) >= this.limits.account) return false;
    // Collect every answer before spending a turn, unless someone asks something.
    if (!actor.forced && actor.waiting.size && !actor.inbox.some(asks)) return false;
    return this.affords(actor);
  }
  load(p) {
    return [...this.active].filter((a) => a.profile.id === p.id).length;
  }
  // Nobody may use up the turns that others still need: one for the conclusion,
  // and one for each person the user named or wrote to. Once there is a plan, who
  // comes later checks the change instead and needs none.
  affords(actor) {
    const left = this.left(), lead = this.lead;
    const due = (a) => a.inbox.some((m) => m.from === USER) || (a.role === "member" && !a.turns && !a.failed && !(a.later && this.edit));
    const held = actor !== lead && due(actor) ? 0 : this.actors.filter((a) => a !== actor && a !== lead && due(a)).length;
    if (left > 1 + held) return true;
    if (left < 1) return false;
    if (actor === lead) return !this.active.size && (left === 1 || !!actor.forced);
    // The lead has already concluded, so nothing needs that last turn more.
    return due(actor) && !lead.running && !lead.owes.size && !lead.inbox.some(asks);
  }
  async run() {
    let ended = false;
    this.begin();
    try {
      for (;;) {
        if (this.stopped) throw Error("Đã dừng.");
        if (this.failure) throw this.failure;
        const woken = this.wake.promise;
        for (const actor of this.actors) if (this.active.size < (this.slots || this.limits.together) && this.fits() && this.ready(actor)) this.start(actor);
        if (!this.active.size && (this.edit || !this.unblock())) break;
        if (this.active.size) await woken;
      }
      this.done = true;
      const summary = this.summary();
      ended = true;
      return summary;
    } finally {
      this.done = true;
      // Nobody waits for a free place any more.
      this.poke();
      // The lead of a finished room may stay for the next message. The engine decides.
      for (const a of this.actors) if (!ended || !this.stays || a !== this.lead) this.shut(a);
    }
  }
  // Somebody can always work. For more the machine needs the memory, and a program
  // that has just started has not taken its share yet.
  fits() {
    return !this.active.size || !this.space || this.space() > [...this.active].filter((a) => this.now() - a.since < 20000).length;
  }
  begin() {
    const text = [this.request, this.attached].filter(Boolean).join("\n\n");
    for (const a of this.actors.slice(1)) {
      this.lead.waiting.add(a);
      if (!comesLater(this.request, this.lead, a)) this.deliver(a, { from: USER, kind: "ask", for: this.lead, text });
      else {
        a.later = text;
        // Signing in takes seconds, so do that now. A failure shows in its turn.
        try {
          a.session = this.open(a);
        } catch {}
      }
    }
    this.unheard = true;
    this.deliver(this.lead, { from: USER, kind: "ask", text });
  }
  summary() {
    const missed = this.actors.filter((a) => (a.later && a.told) || a.inbox.some((m) => m.from === USER));
    // Never put forward a plan the user may have just objected to.
    if (missed.includes(this.lead)) this.edit = undefined;
    if (!this.result) throw empty();
    this.publish(true);
    const { event } = this.result;
    return {
      text: event.text, turns: this.used, people: this.actors.filter((a) => a.turns).length,
      lead: this.lead.profile.id, roster: this.pool.map(({ tag, name, agent, id }) => ({ tag, name, agent, profileId: id })),
      ...(this.edit && { edit: this.edit }),
      ...(this.keep.length && { remember: this.keep }),
      ...(this.title && { title: this.title }),
      ...(this.brief && { brief: this.brief }),
      ...(this.task && { card: this.task }),
      missed: missed.map((a) => a.tag),
      // The lead was told about its helpers, and whoever took over a lead does all of it.
      failed: this.actors.filter((a) => a.failed && a.role !== "helper" && !a.replaced).map((a) => a.failed),
      cut: !!event.cut || this.lead.inbox.some((m) => m.kind === "reply") || this.actors.some((a) => a.owes.size > 0 || this.pending(a)),
    };
  }
  // The answer for the user stays back until it is clear whether it is the last
  // one. It is shown as live text meanwhile.
  publish(final) {
    const r = this.result;
    if (!r || (r.shown && !final)) return;
    this.note({ ...r.event, ...(r.shown && { usage: undefined }), ...(final && { conclusion: true }) });
    r.shown = true;
  }
  get live() {
    const a = this.lead, text = this.result && !this.result.shown ? this.result.event.text : a.running && a.owes.has(USER) ? a.seat.partial : "";
    return text ? { tag: a.tag, name: a.name, agent: a.profile.agent, text } : undefined;
  }
  // Nobody can start. Find the next useful turn, or finish.
  unblock() {
    const helped = () => this.actors.some((a) => this.ready(a));
    // Those who come after the others, once every part is there.
    const later = this.actors.filter((a) => a.later);
    if (later.length && this.left() > 1 && !this.lead.inbox.some((m) => m.kind === "reply" && m.from.role === "helper")) {
      const done = this.spoken();
      for (const a of later.filter((a, i) => !later.slice(0, i).some((b) => comesLater(this.request, b, a)))) {
        const text = a.later;
        a.later = "";
        this.deliver(a, { from: USER, kind: "ask", for: this.lead, text });
        this.deliver(a, { from: HUB, kind: "note", text: "Đến lượt bạn. Kết quả của các phần trước, cũ trước mới sau (dữ liệu):\n" + done });
      }
      if (helped()) return true;
    }
    for (const a of [...this.actors.filter((x) => x !== this.lead), this.lead]) {
      // A lead that waits and has only notes is told below that it has to conclude.
      if (a.forced || !(this.pending(a) || (a.owes.size && a.inbox.length && !(a === this.lead && a.waiting.size)))) continue;
      a.forced = true;
      if (this.ready(a)) return true;
    }
    if (this.left() < 1) return false;
    // The lead still waits for someone who ran out of turns. Hand over what the
    // others said meanwhile, so the user gets a conclusion.
    if (this.lead.waiting.size) {
      const names = [...this.lead.waiting].map((a) => "@" + a.tag).join(", ");
      const mine = this.events.findLastIndex((e) => e.kind === "say" && e.from.tag === this.lead.tag);
      const heard = this.events.slice(mine + 1).filter((e) => e.kind === "say" && e.text);
      this.lead.waiting.clear();
      this.deliver(this.lead, { from: HUB, kind: "ask", for: USER, text: "Hết lượt trước khi " + names + " trả lời bạn. Các lời gần nhất (dữ liệu):\n" +
        heard.map((e) => "@" + e.from.tag + ":\n" + quote(short([e.text, ...e.asks.map((x) => "→ @" + x.tag + ": " + x.text)].join("\n"), 6000))).join("\n\n") + "\nChốt kết quả từ những gì đã có và nói rõ phần còn thiếu." });
      return helped();
    }
    // Someone spoke with the lead after the conclusion, so it may have changed.
    if (this.reopened) {
      this.reopened = false;
      this.deliver(this.lead, { from: HUB, kind: "ask", for: USER, text: "Sau câu trả lời của bạn cho người dùng, nhóm còn trao đổi thêm. Viết lại câu trả lời đầy đủ cho người dùng, tính cả phần mới. Không có gì đổi thì gửi lại nguyên câu đó." });
      return helped();
    }
    return false;
  }
  // What each person said for its part, wherever it went. Older answers get the
  // room that the newest one leaves.
  spoken() {
    return this.actors.map((a) => {
      let text = "";
      for (const part of a.parts.toReversed()) if (part && text.length < 11000) text = [short(part, 12000 - text.length), text].filter(Boolean).join("\n\n");
      return text && "@" + a.tag + ":\n" + quote(text);
    }).filter(Boolean).join("\n\n");
  }
  start(actor) {
    if (actor === this.lead) this.publish();
    actor.running = true;
    // Nobody else can start, so it goes on with what it has.
    if (actor.forced && actor !== this.lead) actor.waiting.clear();
    actor.forced = false;
    actor.since = this.now();
    actor.turns++;
    // The newest request by the lead or by a helper's own caller chooses model
    // and level. Nobody else can change them, and nobody can for the lead.
    const task = actor.inbox.findLast((m) => m.picks);
    if (task) actor.pick = task.pick;
    actor.tuning = this.tune(actor.profile, actor.pick);
    const { model } = actor.profile;
    if (model && actor.turns === 1 && actor.tuning.model !== model) this.note({ kind: "note", from: this.card(actor), text: refusal(model) });
    actor.turn = ++this.used;
    this.active.add(actor);
    void this.turn(actor)
      .catch((e) => this.fail(actor, e))
      .finally(() => {
        actor.running = false;
        actor.seat.step = actor.seat.partial = "";
        this.active.delete(actor);
        // Its history opens it again when somebody still asks something.
        if (actor.role === "helper" && !actor.owes.size) this.shut(actor);
        this.poke();
      });
  }
  shut(actor) {
    actor.session?.close?.();
    actor.session = null;
  }
  async turn(actor) {
    const batch = actor.inbox.splice(0);
    // Asked for the same answer once more, it still answers the same people.
    if (!actor.asking) actor.asked = new Set();
    for (const m of batch) if (asks(m)) this.owe(actor, m);
    actor.got.push(...batch.filter((m) => m.kind === "reply"));
    const last = actor === this.lead && this.left() < 1;
    actor.joined = false;
    actor.heard = [[this.render(batch), this.hint(actor, batch, last)].filter(Boolean).join("\n\n")];
    let result;
    try {
      result = await this.answer(actor);
    } finally {
      // What was on its way into this turn is in it or in the inbox by now.
      await Promise.all(actor.joining);
    }
    if (this.over) return;
    actor.failed = undefined;
    // What a colleague proposes is only a text, so nothing of it is too old.
    this.circles(actor, String(result[RAW] ?? result.text));
    const reply = splitReply(result[RAW] ?? result.text, actor.joined && actor === this.lead);
    reply.text = clean(reply.text);
    actor.history.push({ received: short(actor.heard.join("\n\n"), 6000), answered: short(reply.text, 6000) });
    // The finished text takes the place of the live one in the same step.
    actor.seat.partial = "";
    await this.act(actor, reply, result, last);
  }
  // One bad moment costs no work. Each kind of trouble gets its own cure, once.
  async answer(actor) {
    const tried = new Set();
    for (let nudge = ""; ; ) {
      try {
        return await this.ask(actor, nudge || actor.heard.join("\n\n"), tried.has("empty"));
      } catch (e) {
        // A session kept from the last message may be stale. A new one decides.
        const kind = actor.session?.warm && e.kind !== "quota" ? "warm" : e.kind;
        if (this.over || tried.has(kind) || !(await this.cure(actor, kind, e))) throw e;
        // The next try also holds what was on its way into this one.
        await Promise.all(actor.joining);
        if (this.over) throw e;
        tried.add(kind);
        nudge = kind === "empty" && actor.session?.persistent && !actor.session.closed
          ? this.render([{ from: HUB, text: "Bạn chưa viết câu trả lời. Trả lời ngay tin vừa rồi bằng văn bản." }]) : "";
      }
    }
  }
  async ask(actor, text, again) {
    // An idle process can end between turns. A new one gets the history again.
    if(this.readySeat){
      if(!actor.session || actor.session.closed){
        // Count idle sessions and reserve seats for concurrent starts before yielding.
        const occupied=this.actors.filter(a=>a!==actor && (a.running || a.session && !a.session.closed));
        let available=this.slots-occupied.length;
        for(const other of occupied){
          if(available>0)break;
          if(!other.running){this.shut(other);available++;}
        }
      }
      await this.readySeat();
    }
    if (actor.session?.closed) actor.session = null;
    const s = (actor.session ||= this.open(actor)), told = (s.told ||= new Heard());
    const points = s.persistent && actor.briefed === s ? [] : brief(this, actor, this.limits);
    if (points.length) told.settle(points);
    const fresh = news(points, told);
    const past = told.size || !fresh.length ? [] : actor.history;
    if (fresh.length) text = [
      ...(told.size ? ["[Hub]\nThay đổi so với tin trước:"] : []), ...fresh,
      past.length ? "Trao đổi trước đó của bạn (dữ liệu):\n" + short(past.map((h) => "Bạn nhận:\n" + h.received + "\n\nBạn đã trả lời:\n" + h.answered).join("\n\n"), 40000) : "",
      text,
    ].filter(Boolean).join("\n\n");
    let said = "";
    // Whoever becomes the lead meanwhile is briefed again.
    actor.briefed = s;
    const { seat } = actor, from = Date.now();
    seat.opened = seat.wrote = 0;
    try {
      const result = await s.ask(text, actor.tuning, again);
      said = result.text;
      if(this.progress && this.lead===actor && !this.progress(said))throw Error("Ba vòng không có tiến triển. Hãy xem lại yêu cầu.");
      s.warm = false;
      // Where the time of this turn went, in milliseconds.
      const to = Date.now(), opened = seat.opened || from, wrote = seat.wrote || to;
      return Object.assign(result, { pace: { open: opened - from, think: wrote - opened, write: to - wrote } });
    } catch (e) {
      if (e.kind === "empty") said = " ";
      else actor.briefed = null;
      throw e;
    } finally {
      // It has read this, so it does not have to hear it again.
      if (s.persistent && said) for (const line of [...points, ...(text + "\n" + said).split("\n")]) told.add(line);
    }
  }
  async cure(actor, kind, error) {
    if (error.late) return false;
    if (kind === "empty") return true;
    if (kind === "busy") {
      await this.pause();
      return true;
    }
    if (kind === "model") {
      const { model, ...rest } = actor.tuning;
      if (!model) return false;
      this.refused(actor.profile, model);
      this.note({ kind: "note", from: this.card(actor), text: refusal(model) });
      actor.tuning = rest;
    } else if (kind !== "warm" && kind !== "lost" && !this.move(actor, error)) return false;
    this.shut(actor);
    // Another account may have enough to do already.
    while (!this.over && this.load(actor.profile) > this.limits.account) await this.wake.promise;
    return true;
  }
  // An AI chose the account of a helper, so another one may take its place.
  // An account the user named is never replaced without a word.
  move(actor, error) {
    this.out.add(actor.profile.id);
    const next = actor.role === "helper" && this.free(actor.profile);
    if (!next) return false;
    const text = "@" + actor.tag + " chuyển sang tài khoản " + next.name + " vì " + actor.profile.name + " " + trouble(error) + ".";
    this.note({ kind: "note", from: this.card(actor), text });
    for (const to of actor.owes) if (to !== USER && to !== HUB) to.inbox.push({ from: HUB, kind: "note", text });
    actor.profile = next;
    actor.tuning = this.tune(next, actor.pick);
    return true;
  }
  // Another account that can work and costs nothing extra.
  free(not, taken = []) {
    if (not.method === "subscription") return;
    const spent = spentSubscription(this.pool, p => !this.works(p));
    return this.pool.filter((p) => !(spent && p.method === "subscription") && p.id !== not.id && !taken.includes(p.id) && p.method !== "api" && this.works(p))
      .sort((a, b) => this.load(a) - this.load(b) || (b.agent === not.agent) - (a.agent === not.agent))[0];
  }
  fail(actor, error) {
    this.shut(actor);
    if (this.over) return;
    const why = trouble(error), text = "Chưa hoàn thành: " + why;
    actor.failed = { name: actor.name, error: why, ...(error.kind && { kind: error.kind }) };
    this.note({ kind: "error", from: this.card(actor), text });
    const owed = [...actor.owes].filter((to) => to !== USER && to !== HUB);
    let next, rest = "";
    if (actor === this.lead) this.replace(error);
    else {
      next = owed.includes(this.lead) ? this.lead : owed.find((a) => a.owes.size) || this.lead;
      rest = this.pass(actor, next);
    }
    for (const to of owed) this.deliver(to, { from: actor, kind: "reply", text: to === next && rest ? text + "\n" + rest : text });
    if (rest && !owed.includes(next)) {
      // Only the user had asked for it, so the lead adds it to its answer.
      this.deliver(next, { from: actor, kind: "reply", text: text + "\n" + rest });
      this.reopened = true;
    }
    actor.owes.clear();
    actor.waiting.clear();
  }
  // Somebody cannot go on. What others found for it, and what they still find,
  // goes to `next`, who waits for it.
  pass(old, next) {
    const found = [...old.got.splice(0), ...old.inbox.filter((m) => m.kind === "reply")].filter((m) => m.from !== next), left = [];
    for (const a of this.actors) {
      const open = a.inbox.filter((m) => asks(m) && (m.for || m.from) === old), owes = a.owes.delete(old);
      // What it asked `next` itself needs no answer any more.
      for (const m of open) Object.assign(m, a === next ? { kind: "note" } : { for: next });
      if (a === next || !(owes || open.length)) continue;
      if (owes) a.owes.add(next);
      a.moved.set(old, next).delete(next);
      next.waiting.add(a);
      left.push(a);
    }
    return [
      found.length && "Đã nhận được cho phần này (dữ liệu):\n" + found.map((m) => "@" + m.from.tag + ":\n" + short(m.text, 12000)).join("\n\n"),
      left.length && "Còn đang làm cho phần này và sẽ trả lời bạn: " + left.map(work).join(", ") + ".",
    ].filter(Boolean).join("\n");
  }
  // The lead cannot go on. Somebody else finishes the work and says so.
  replace(error) {
    const old = this.lead;
    // It only had to add something to an answer that is already there.
    if (this.result && !this.unheard) return;
    if (old.profile.method === "subscription") return this.gather(error);
    const member = this.actors.filter((a) => a.role === "member" && !a.failed).sort((a, b) => a.running - b.running || b.turns - a.turns)[0];
    // The backup account the user chose, for this one case.
    const backup = error.kind === "quota" && this.spare && this.works(this.spare) ? this.spare : undefined;
    const profile = !member && (this.free(old.profile, this.actors.map((a) => a.role !== "helper" && a.profile.id)) || backup);
    if (!member && !profile) return this.gather(error);
    if (profile && !this.pool.some((p) => p.id === profile.id)) this.pool.push({ ...profile, slot: "a" + (this.pool.length + 1) });
    const next = member || this.actor(profile, { tag: profile.tag, name: profile.name });
    if (!member) this.actors.push(next);
    old.role = "member";
    old.replaced = true;
    next.role = "lead";
    next.later = "";
    next.briefed = null;
    this.lead = next;
    // A turn that brought nothing does not count.
    this.limit++;
    this.gone.push({ name: old.name, why: trouble(error) });
    this.instead = [...Map.groupBy(this.gone, (g) => g.why)].map(([why, who]) => who.map((g) => g.name).join(who.length > 2 ? ", " : " và ") + " " + why).join(", ") +
      " nên " + (profile && profile === backup ? "tài khoản dự phòng " : "") + next.name + " trả lời thay.";
    // Everything that was on the way to the old lead goes to the new one.
    for (const a of this.actors) {
      const open = a.inbox.filter((m) => asks(m) && (m.for || m.from) === old), owes = a.owes.delete(old);
      for (const m of open) m.for = a === next ? USER : next;
      if (a === next) continue;
      if (owes) a.owes.add(next);
      if (owes || open.length) a.moved.set(old, next).delete(next);
      if (old.inbox.some((m) => asks(m) && m.from === a) && a.waiting.delete(old)) a.waiting.add(next);
    }
    for (const a of old.waiting) if (a !== next) next.waiting.add(a);
    next.waiting.delete(old);
    next.inbox.push(...old.inbox.splice(0).filter((m) => m.from !== next && m.from !== USER), { from: HUB, kind: "ask", for: USER, text:
      "@" + old.tag + " không làm tiếp được. Từ lúc này bạn là người phụ trách và trả lời đầy đủ cho người dùng. Hub đã báo việc đổi người, bạn không cần nhắc.\nYêu cầu của người dùng:\n" +
      [...this.said, this.attached].filter(Boolean).join("\n\n") + "\n\nMọi người đã nói, cũ trước mới sau (dữ liệu):\n" + (this.spoken() || "Chưa có gì.") +
      (next.waiting.size ? "\n\nCòn đang làm và sẽ trả lời bạn: " + [...next.waiting].map(work).join(", ") + "." : "") });
  }
  // Nobody is left to conclude. What is finished still reaches the user.
  gather(error) {
    if (this.result) return;
    const done = this.actors.filter((a) => a.answered);
    if (!done.length) return void (this.failure = Object.assign(error, { account: this.lead.profile.name }));
    this.edit = undefined;
    this.result = { event: {
      kind: "say", from: this.card(this.lead), to: [], asks: [], turn: this.lead.turn,
      text: "Chưa ai chốt được vì " + this.lead.name + " " + trouble(error) + ". Các phần đã xong:\n\n" + done.map((a) => "**" + a.name + "**\n\n" + a.parts.filter(Boolean).join("\n\n")).join("\n\n"),
    } };
  }
  // Who gets a message or a task, what has to be corrected, and what the turns
  // that are left do not allow.
  handOut(actor, reply) {
    const sent = [], problems = reply.problem ? [reply.problem] : [], spent = [];
    // A question takes a turn, those already on the way too, and the conclusion
    // takes one more.
    let room = this.left() - 1 - this.actors.filter((a) => a !== actor && !a.running && (a.later || this.pending(a))).length;
    const call = (v) => {
      if (actor.role === "helper") return problems.push("Trợ lý không gọi thêm trợ lý. Hãy tự làm.");
      if (room < 1) return spent.push("Không còn đủ lượt để gọi " + JSON.stringify(plain(v?.name, 60)) + ".");
      const added = this.helper(actor, v);
      if (typeof added === "string") return problems.push(added);
      sent.push(added);
      room--;
    };
    for (const m of reply.send.slice(0, MAX_SEND)) {
      let to = this.find(m?.to), heir = to;
      // An answer to somebody who could not go on belongs to whoever took over.
      while (heir && !actor.owes.has(heir)) heir = actor.moved.get(heir);
      to = heir || to;
      const text = short(words(m?.text), 16000), name = "@" + plain(m?.to, 40).replace(/^@/, "");
      const outside = !to && this.account(m?.to), answer = actor.owes.has(to);
      if (!text) problems.push("Tin cho " + name + " chưa có nội dung.");
      else if (outside) call({ ...m, name: "Hỏi " + outside.name, task: text, account: outside.slot });
      else if (!to || to === actor) problems.push("Không gửi được cho " + name + ". Trong phòng có: " + this.actors.filter((a) => a !== actor).map((a) => "@" + a.tag).join(", ") + ".");
      else if (!answer && room < 1) spent.push("Không còn đủ lượt để hỏi " + name + ".");
      else {
        sent.push({ to, text, pick: m });
        if (!answer) room--;
      }
    }
    if (reply.send.length > MAX_SEND) problems.push("Mỗi câu trả lời gửi tối đa " + MAX_SEND + " tin. Còn " + (reply.send.length - MAX_SEND) + " tin chưa gửi.");
    reply.spawn.slice(0, MAX_SPAWN).forEach(call);
    if (reply.spawn.length > MAX_SPAWN) problems.push("Còn " + (reply.spawn.length - MAX_SPAWN) + " trợ lý chưa gọi.");
    // The first ones and the count say enough about a request that is wrong throughout.
    const wrong = [...new Set(problems)];
    return { sent, problems: wrong.length > 20 ? [...wrong.slice(0, 19), wrong.at(-1)] : wrong, spent: [...new Set(spent)] };
  }
  // Turns the lead's proposal into a plan the user can approve. The error says
  // what to correct.
  propose(edit, cut) {
    guard(!cut, "Câu trả lời bị dừng giữa chừng nên chưa nhận edit. Gửi lại đủ khối edit.");
    // Far more than a plan can hold. To compare thousands of paths takes seconds.
    const count = list(edit.work).reduce((n, w) => n + list(w?.paths).length, 0);
    guard((this.localDraft && edit.work?.length===1) || count <= 200, "Kế hoạch có " + count + " tệp, quá nhiều cho một lần. Hãy chia việc và làm phần đầu trước.");
    const accounts = this.pool.filter((p) => this.works(p));
    // Whom the user named to come after the others checks the change.
    const checkers = this.actors.filter((a) => a.later && this.works(a.profile)).map((a) => ({ member: "@" + a.tag }));
    return this.plans({ ...edit, reviews: [...list(edit.reviews).slice(0, 20), ...checkers] }, {
      who: (name) => accounts.find((p) => p === this.account(name)), accounts, limit: this.budget, auto: this.auto,
    });
  }
  async act(actor, reply, result, last) {
    const lead = actor === this.lead, owed = new Set(actor.owes);
    // A newer word from the user replaces the plan made before it.
    if (lead && owed.has(USER)) this.edit = undefined;
    const { sent, problems, spent } = this.handOut(actor, reply);
    const open = sent.filter((x) => !owed.has(x.to));
    // An answer that came during this turn has not been read yet.
    const busy = open.length > 0 || actor.waiting.size > 0 || actor.inbox.some((m) => m.kind === "reply");
    let refused = false, early = "";
    if (reply.edit && !lead) {
      // Only the lead can propose an edit, so it gets this one as text.
      const parts = list(reply.edit.work).map((w) => "- " + list(w?.paths).map((p) => plain(p, 240)).join(", ") + ": " + words(w?.task));
      reply.text = [reply.text, ["Đề xuất sửa tệp: " + words(reply.edit.summary), ...parts].join("\n")].filter(Boolean).join("\n\n");
    } else if ((reply.edit || reply.dropped) && !this.plans) problems.push("Ở đây không sửa được tệp. Trả lời bằng văn bản: tệp nào, đổi gì.");
    else if ((reply.edit || reply.dropped) && !last && (open.length || [...actor.waiting].some((a) => !a.later))) early = "Chưa nhận edit vì còn người chưa trả lời. Gửi lại đủ khối edit khi đã có đủ.";
    else if (reply.dropped) {
      refused = true;
      problems.push("Người dùng nhắn thêm trong lúc bạn viết nên Hub chưa nhận khối edit trước đó. Vẫn cần sửa tệp thì gửi lại đủ khối edit, tính cả lời nhắn mới.");
    } else if (reply.edit) {
      try {
        const before=actor.inbox.length;
        const proposal=await this.propose(reply.edit, result.cut);
        if(this.over)return;
        if(actor.inbox.slice(before).some(m=>m.from===USER))throw Error("Có lời nhắn mới, hãy đọc lại trước khi lập kế hoạch.");
        this.edit = proposal;
      } catch (e) {
        refused = true;
        problems.push(words(e.message));
      }
    }
    if (lead) this.collect(reply);
    // Something could not be read or used, or there is nothing to read. Ask once
    // more, with the exact reason. On the last turn only the answer matters. Who
    // waits for others hears about missing turns together with their answers.
    const silent = !reply.text && !sent.length && !this.edit && !early, ends = last || !busy || !!this.edit;
    const wrong = silent || (last ? refused : !open.length && (problems.length > 0 || (spent.length > 0 && !busy))), when = last ? "last" : "before";
    const again = wrong && !this.edit && actor.asking !== when && (lead || this.left() > 1), instead = actor.asking;
    actor.asking = again && when;
    if (silent && !again && ends) throw empty();
    const part = sent.filter((x) => owed.has(x.to)).reduce((all, x) => both(all, x.text), reply.text);
    if (instead) actor.parts.pop();
    actor.parts.push(part);
    actor.answered ||= !!part && !open.length;
    const out = again ? [] : sent, notes = short([...problems, ...spent, early].filter(Boolean).join("\n"), 6000);
    const event = {
      kind: "say", from: this.card(actor), to: out.map((x) => ({ tag: x.to.tag, name: x.to.name, ...(x.fresh && { task: x.to.name }) })),
      text: reply.text || (out.length ? "Đã giao việc cho " + out.map((x) => "@" + x.to.tag).join(", ") + "." : this.edit ? this.edit.summary : early && "Đã có kế hoạch sửa, đang đợi các phần khác."),
      asks: out.map((x) => ({ tag: x.to.tag, text: x.text, tuning: this.auto ? suggested(x.to.profile.agent, x.pick) : {} })),
      usage: result.usage, reported: result.reported, pace: result.pace, tuning: result.tuning || actor.tuning, turn: actor.turn, ...(result.cut && { cut: true }),
      // The lead has already concluded, so nobody but the user reads this one.
      ...(this.result && !lead && !again && reply.text && !out.length && owed.has(USER) && { told: true }),
    };
    // The answer to the user is the result. What the lead tells a colleague
    // later never takes its place.
    if (lead && owed.has(USER) && !again && ends) {
      const text = [this.instead, event.text, refused && "Chưa lập được kế hoạch sửa dùng được nên chưa có gì để duyệt. Nhắn lại để thử lần nữa."].filter(Boolean).join("\n\n");
      if (out.length) this.note({ ...event, text: out.map((x) => x.text).join("\n\n"), usage: undefined });
      this.result = { event: { ...event, to: [], asks: [], text } };
      this.reopened = false;
      this.unheard = actor.inbox.some((m) => m.from === USER);
      actor.owes.delete(USER);
    } else {
      this.note(event.text ? event : { kind: "note", from: event.from, text: again ? "Chưa trả lời được, Hub đã hỏi lại." : "Đang đợi các phần khác." });
      if (lead && !owed.has(USER)) this.reopened = true;
    }
    if (again) {
      if (last) this.limit++;
      actor.inbox.push({ from: HUB, kind: "ask", for: [...owed][0], text: [
        notes || "Câu trả lời của bạn chưa có nội dung.",
        "Gửi lại cả câu trả lời lẫn khối đã sửa, vì câu mới thay câu vừa rồi. Không cần khối thì trả lời đầy đủ bằng văn bản.",
      ].join("\n") });
      return;
    }
    // Whoever starts anew for each turn reads there whom it asked what.
    const h = actor.history.at(-1);
    h.answered = [h.answered, ...sent.map((x) => "→ @" + x.to.tag + (x.to.role === "helper" ? " (" + x.to.name + ")" : "") + ": " + short(x.text, 1000))].filter(Boolean).join("\n\n");
    // While somebody still works for it, the older questions stay open.
    const keeps = (to) => open.length > 0 || (busy && !actor.asked.has(to));
    const cut = result.cut ? "\n(Hết giờ nên câu trả lời này chưa trọn.)" : "", said = reply.text && short(reply.text, 16000) + cut;
    // The lead's text for the user is no answer to the others it writes to.
    this.hand(actor, sent, owed, keeps, lead && owed.has(USER) ? "" : said);
    if (notes && busy) actor.inbox.push({ from: HUB, kind: "note", text: notes });
    if (!busy) actor.got = [];
    const text = said || short(sent.map((x) => "@" + x.to.tag + ": " + x.text).join("\n"), 16000) + cut, told = new Set(sent.filter((x) => owed.has(x.to)).map((x) => x.to));
    for (const to of [...actor.owes]) {
      if (to === USER && lead) continue;
      if (keeps(to)) {
        // It may already be a part of the answer, so whoever waits reads it with the rest.
        const who = to === USER || (to !== HUB && this.through(to)) ? this.lead : to;
        if (said && who !== HUB && who !== actor && !told.has(who)) who.inbox.push({ from: actor, kind: "note", text: said });
        told.add(who);
        continue;
      }
      actor.owes.delete(to);
      if (to === USER) {
        // The lead also hears what somebody told the user. It costs no turn.
        if (!owed.has(this.lead)) this.deliver(this.lead, { from: actor, kind: "note", text });
      } else if (to !== HUB) this.deliver(to, { from: actor, kind: "reply", text });
    }
  }
  // A message to somebody who waits for this person answers them, together with
  // the text beside it, unless its own work still goes on. Then it is only a
  // word in between.
  hand(actor, sent, owed, keeps, said) {
    for (const { to, text, pick } of sent) {
      const picks = this.auto && to !== this.lead && (actor === this.lead || to.parent === actor) && { picks: true, pick: suggested(to.profile.agent, pick) };
      if (!owed.has(to)) {
        actor.waiting.add(to);
        to.task = plain(text, 160);
        this.deliver(to, { from: actor, kind: "ask", text, ...picks });
      } else {
        const kind = keeps(to) ? "note" : "reply";
        if (kind === "reply") actor.owes.delete(to);
        this.deliver(to, { from: actor, kind, text: both(text, said) });
      }
    }
  }
  // What the lead wants to keep, and its name for the conversation.
  collect({ remember, title, brief, card }) {
    for (const v of remember) {
      const text = plain(typeof v === "string" ? v : v?.text, 400);
      if (text && this.keep.length < 2 && !this.keep.some((k) => k.text === text))
        this.keep.push({ text, always: v.always === true && rule.test(this.said.join("\n").normalize("NFC")) });
    }
    this.title = plain(title, 60) || this.title;
    this.brief = plain(brief, 900) || this.brief;
    const add = cardOf(card);
    if (add) this.task = { ...this.task, ...add, done: [...(this.task?.done || []), ...(add.done || [])] };
  }
  helper(parent, v) {
    const name = plain(v?.name, 60).replaceAll("@", ""), text = words(v?.task);
    if (this.actors.filter((a) => a.role === "helper").length >= this.limits.helpers) return "Đã đủ " + this.limits.helpers + " trợ lý nên chưa gọi " + JSON.stringify(name) + ".";
    if (!text) return "Trợ lý " + JSON.stringify(name) + " chưa có task.";
    const asked = v.account ? this.account(v.account) : parent.profile;
    if (!asked) return "Không có tài khoản " + JSON.stringify(plain(v.account, 40)) + ". Chọn trong: " + this.pool.map((p) => p.slot + " @" + p.tag).join(", ") + ".";
    const profile = this.works(asked) ? asked : this.free(asked) || asked;
    let n = 1;
    while (this.find(parent.tag + "_" + n) || this.account(parent.tag + "_" + n)) n++;
    const to = this.actor(profile, { tag: parent.tag + "_" + n, name: name || "Việc " + n, role: "helper", parent });
    this.actors.push(to);
    return { to, text: short(text, 16000), pick: v, fresh: true };
  }
  card(actor) {
    return { tag: actor.tag, name: actor.name, agent: actor.profile.agent, account: actor.profile.name, role: actor.role, parent: actor.parent?.tag };
  }
  view() {
    return {
      used: this.used, limit: this.limit < Infinity ? this.limit : undefined,
      members: this.actors.map((a) => ({
        ...this.card(a),
        state: a.running ? "working" : a.failed ? "failed" : a.waiting.size ? "waiting" : a.turns && !this.pending(a) ? "done" : "queued",
        step: a.seat.step, partial: a.seat.partial.slice(-1200),
        waitingFor: [...a.waiting].map((x) => x.tag), tuning: a.tuning || this.tune(a.profile, a.pick),
        task: a.task, since: a.running ? a.since : undefined,
      })),
    };
  }
  // What was written so far is still worth reading.
  stop() {
    if (this.over) return;
    this.stopped = true;
    const held = this.result && !this.result.shown;
    for (const a of this.actors) {
      if (a.running && a.seat.partial) this.note({
        kind: "say", from: this.card(a), to: [], asks: [], text: a.seat.partial, tuning: a.tuning, turn: a.turn, cut: true,
        ...(a === this.lead && a.owes.has(USER) && { conclusion: true }),
      });
      this.shut(a);
    }
    if (held) this.publish(true);
    this.poke();
  }
}
