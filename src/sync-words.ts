// What the file sync reports, and what that means in the owner's words.
// Only types are imported, so a test can load this file as it is.
import type { Tone } from "./ui";

export type Conflict = {
  path: string;
  kind: "both" | "localGone" | "cloudGone";
  // What each side holds now. A choice is only valid for exactly these.
  local: string | null;
  cloud: string | null;
};
// What a held change would write or delete, and on which side.
export type Held = { path: string; side: "here" | "vps"; gone?: true };
export type MirrorState = {
  count: number;
  fresh: boolean;
  skipped?: number;
  last: number;
  issue: string;
  held: number;
  conflicts: Conflict[];
  blocked: string[];
  // Files that have to go to the VPS and cannot.
  unsent?: number;
  // Newer Hubs only.
  state?: "ok" | "busy" | "held" | "choose" | "missing" | "wait" | "error";
  heldList?: Held[];
  // The list has at most 200 names. These are about all held files.
  heldCount?: Record<Held["side"], { change: number; gone: number }>;
  heldId?: string;
  skippedList?: { path: string; why: string }[];
};
export type Place = {
  name: string;
  folder: string;
  inside: boolean;
  missing: boolean;
  mirror: MirrorState | null;
};
export type RootState = {
  folder: string;
  suggestion: string;
  issue: string;
  // A round that the owner asked for, or files on their way.
  busy?: boolean;
  loose: number;
  projects: Place[];
  ignored?: { name: string; why: string }[];
};
export type Device = {
  id: string;
  name: string;
  at: number;
  live?: boolean;
  // Where it accepts work.
  projects: string[];
  mirror?: { files: number; waiting: number; at: number; state?: string; issue?: string }[];
  // The release of Hub Windows it runs. 0: started from the source. A Hub from
  // before it was told sends none.
  build?: number;
};
// What to say about that release. `newest`: the one the website hands out.
export function edition(build: number | undefined, newest?: number): { text: string; old: boolean } | null {
  if (!newest || build === 0) return null;
  if (!build) return { text: "", old: true };
  const d = new Date(build);
  return build < newest
    ? { text: "Hub Windows bản " + hour(build) + " ngày " + two(d.getDate()) + "/" + two(d.getMonth() + 1) + ", đang có bản mới hơn", old: true }
    : { text: "Hub Windows mới nhất", old: false };
}
// "busy" goes on by itself, "off" is calm: nothing is wrong and nothing moves.
export type Say = { text: string; hint?: string; tone: Tone | "busy" | "off" };

const day = 86400000;
const hour = (at: number) => new Date(at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
const two = (n: number) => String(n).padStart(2, "0");
// Written here, because the language data of Windows puts a dash between them.
const date = (at: number) => two(new Date(at).getDate()) + "/" + two(new Date(at).getMonth() + 1);
const today = (now: number) => new Date(now).setHours(0, 0, 0, 0);
export const moment = (at: number, now = Date.now()) =>
  at >= today(now) ? "lúc " + hour(at) : at >= today(now) - day ? "hôm qua lúc " + hour(at) : "ngày " + date(at);
const since = (at: number, now: number) =>
  at >= today(now) ? "từ " + hour(at) : at >= today(now) - day ? "từ hôm qua" : "từ ngày " + date(at);
const matched = (files: number, at: number, now: number) =>
  files ? "Đã khớp " + files + " tệp " + moment(at, now) : "Chưa có tệp nào";
const total = <T,>(list: T[], count: (x: T) => number) => list.reduce((n, x) => n + count(x), 0);

const kept = (n: number) => "Còn " + n + " tệp chưa đồng bộ được";
export const unsent = (root: RootState) => total(root.projects, (p) => p.mirror?.unsent || 0);

// One project on this PC.
export function placed(p: Place, offline = false, now = Date.now()): Say {
  const m = p.mirror;
  if (!m)
    return p.folder && !p.inside
      ? { text: "Nằm ngoài thư mục đồng bộ: " + p.folder, tone: "off" }
      : { text: "Đang tắt trên máy này", tone: "off" };
  if (p.missing || m.state === "missing") return { text: "Không thấy thư mục của dự án", tone: "warn" };
  if (m.conflicts.length) return { text: m.conflicts.length + " tệp cần bạn chọn", tone: "warn" };
  if (m.held) return { text: m.held + " tệp chờ bạn xác nhận", tone: "warn" };
  if (m.state === "wait") return { text: "Đang có việc ở đây. Hub đồng bộ tiếp khi xong.", tone: "info" };
  if (m.issue && !offline) return { text: m.issue, tone: "bad" };
  if (!m.last) return { text: "Đang đồng bộ lần đầu…", tone: "busy" };
  if (m.state === "busy" && !offline) return { text: "Đang đồng bộ…", tone: "busy" };
  if (m.unsent && !offline) return { text: kept(m.unsent), tone: "warn" };
  return { text: matched(m.count, m.last, now), tone: "good" };
}
// What only the owner can decide.
export function decisions(root: RootState) {
  const on = root.projects.filter((p) => p.mirror);
  const missing = on.filter((p) => p.missing || p.mirror!.state === "missing");
  const there = on.filter((p) => !missing.includes(p));
  return {
    missing,
    choose: there.filter((p) => p.mirror!.conflicts.length),
    held: there.filter((p) => p.mirror!.held),
  };
}
export const undecided = (root: RootState) =>
  total(root.projects, (p) => (p.mirror ? p.mirror.conflicts.length + p.mirror.held : 0));
// What a large change did, and what it means that nothing has moved yet. The
// side tells where the change would go, so it was made on the other one.
export function large({ held, heldList: files = [], heldCount: n }: MirrorState) {
  const [first] = files;
  // A long list names only the first files. The others may tell something else.
  const all = n ? Math.max(n.here.change, n.here.gone, n.vps.change, n.vps.gone) : files.length;
  const alike = !!first && all === held && files.every((f) => f.side === first.side && !!f.gone === !!first.gone);
  const [what, rest] = !alike
    ? ["đổi cùng lúc", "Hub chưa ghi, xóa hay gửi tệp nào."]
    : first.side === "vps"
      ? first.gone
        ? ["đã bị xóa trên máy này", "Trên VPS và các máy khác vẫn còn."]
        : ["đã đổi trên máy này", "Hub chưa gửi tệp nào đi."]
      : first.gone
        ? ["đã bị xóa trên VPS", "Trên máy này vẫn còn."]
        : ["đã đổi trên VPS", "Hub chưa ghi tệp nào vào máy này."];
  return { text: held + " tệp " + what, rest };
}
// The whole PC in one sentence. The most urgent state wins.
export function overall(root: RootState, offline = false, now = Date.now()): Say {
  if (root.issue) {
    const [text, ...rest] = root.issue.split(". ");
    return { text: text.replace(/\.$/, ""), hint: rest.join(". "), tone: "bad" };
  }
  if (offline)
    return {
      text: "Đang ngoại tuyến",
      hint: "Thay đổi vẫn an toàn trên máy này. Hub tự đồng bộ khi có mạng lại.",
      tone: "off",
    };
  const { missing, choose, held } = decisions(root);
  // What it is stands right below, one line for each.
  if (missing.length + choose.length + held.length) return { text: "Cần bạn quyết định", tone: "warn" };
  const on = root.projects.filter((p) => p.mirror).map((p) => ({ p, say: placed(p, false, now) }));
  if (!on.length) return { text: "Chưa có dự án nào đồng bộ", hint: "Bật ít nhất một dự án để Hub đồng bộ tệp.", tone: "off" };
  const bad = on.filter((x) => x.say.tone === "bad");
  if (bad.length)
    return {
      text: (bad.length > 1 ? bad.length + " dự án" : bad[0].p.name) + " chưa đồng bộ được",
      hint: bad[0].say.text,
      tone: "bad",
    };
  const moving = on.filter((x) => x.say.tone === "busy");
  if (moving.length || root.busy)
    return {
      text: "Đang đồng bộ…",
      hint: moving.some((x) => !x.p.mirror!.last) ? "Lần đầu có thể mất vài phút." : moving.map((x) => x.p.name).join(", "),
      tone: "busy",
    };
  const waits = on.find((x) => x.say.tone === "info");
  if (waits)
    return { text: "Đang có việc trong " + waits.p.name, hint: "Dự án này đồng bộ tiếp khi việc xong.", tone: "info" };
  const short = unsent(root);
  if (short) return { text: kept(short), hint: "Lý do nằm trong Cài đặt, mục Đồng bộ.", tone: "warn" };
  const files = total(on, (x) => x.p.mirror!.count);
  return {
    text: "Mọi thứ đã khớp",
    hint: files
      ? files + " tệp trong " + on.length + " dự án, " + moment(Math.min(...on.map((x) => x.p.mirror!.last)), now)
      : "Chưa có tệp nào. Chép tệp vào thư mục con của dự án, Hub tự đồng bộ.",
    tone: "good",
  };
}

export const alive = (d: Device, now = Date.now()) => d.live ?? now - d.at < 35000;
// Another machine. What is wrong there can only be fixed there.
export function machine(d: Device, now = Date.now()): Say {
  const list = d.mirror || [],
    waiting = total(list, (m) => m.waiting),
    issue = list.find((m) => m.issue)?.issue;
  if (!alive(d, now))
    return {
      text: "Ngoại tuyến " + since(d.at, now) + (waiting ? ", còn " + waiting + " tệp cần bạn chọn" : ""),
      tone: "off",
    };
  // A Hub from before says no more than how many files it has.
  if (list.length && !list.some((m) => m.state))
    return {
      text: "Cần cập nhật Hub Windows",
      hint: "Trên máy đó, mở Finora trên web, bấm Thêm máy rồi tải và mở bản mới.",
      tone: "info",
    };
  if (!list.length)
    return { text: "Chưa có dự án nào đồng bộ", hint: "Mở Hub Windows trên máy đó để bật.", tone: "off" };
  if (waiting)
    return { text: waiting + " tệp cần bạn chọn", hint: "Mở Hub Windows trên máy đó để xem và chọn.", tone: "warn" };
  if (issue) return { text: issue, tone: "warn" };
  if (list.some((m) => !m.at)) return { text: "Đang đồng bộ lần đầu…", tone: "busy" };
  if (list.some((m) => m.state === "busy")) return { text: "Đang đồng bộ…", tone: "busy" };
  if (list.some((m) => m.state === "wait")) return { text: "Đang có việc. Máy đó đồng bộ tiếp khi xong.", tone: "info" };
  return { text: matched(total(list, (m) => m.files), Math.min(...list.map((m) => m.at)), now), tone: "good" };
}
// The same where only the memory is shared, so no file waits anywhere.
export const present = (d: Device, now = Date.now()): Say =>
  alive(d, now) ? { text: "Đang mở, nhận bộ nhớ chung", tone: "good" } : { text: "Ngoại tuyến " + since(d.at, now), hint: "Máy tự nhận phần mới khi mở lại", tone: "off" };
// The machines a press of the button is about. One that syncs nothing has no news.
export const syncing = (list: Device[], now = Date.now()) => {
  const on = list.filter((d) => alive(d, now)),
    some = on.filter((d) => d.mirror?.length);
  return some.length ? some : on;
};
// True once every machine that is on has looked at its files again and moves
// none. Only changes are compared, because the clocks of two machines may differ.
export const lookedAgain = (before: Device[], after: Device[], now = Date.now()) =>
  syncing(after, now).every(
    (d) =>
      !d.mirror?.some((m) => m.state === "busy") &&
      JSON.stringify(d.mirror) !== JSON.stringify(before.find((x) => x.id === d.id)?.mirror),
  );

/* Two versions of one text */

// Lines that belong together. Of a long equal part only the number is told.
export type Part = { text: string; changed?: true; hidden?: number };
type Run = { same: string[]; local: string[]; cloud: string[] };
const near = 3;
export function compared(a: string, b: string): { local: Part[]; cloud: Part[] } {
  // How a line ends differs between Windows and the VPS and says nothing here.
  const x = a.split(/\r?\n/),
    y = b.split(/\r?\n/),
    short = Math.min(x.length, y.length);
  let head = 0,
    tail = 0;
  while (head < short && x[head] === y[head]) head++;
  while (tail < short - head && x[x.length - 1 - tail] === y[y.length - 1 - tail]) tail++;
  const p = x.slice(head, x.length - tail),
    q = y.slice(head, y.length - tail),
    n = p.length,
    m = q.length,
    wide = m + 1;
  // Equal lines, then what differs until the next equal one.
  let run: Run = { same: x.slice(0, head), local: [], cloud: [] };
  const runs = [run];
  const equal = (line: string) => {
    if (run.local.length || run.cloud.length) runs.push((run = { same: [], local: [], cloud: [] }));
    run.same.push(line);
  };
  // Two very large texts are not searched for equal lines in between.
  if (n * m > 4e6) [run.local, run.cloud] = [p, q];
  else {
    // How many lines can still be equal from a pair of lines to the end.
    const left = new Uint16Array((n + 1) * wide);
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        left[i * wide + j] =
          p[i] === q[j] ? left[(i + 1) * wide + j + 1] + 1 : Math.max(left[(i + 1) * wide + j], left[i * wide + j + 1]);
    for (let i = 0, j = 0; i < n || j < m; )
      if (i < n && j < m && p[i] === q[j]) {
        equal(p[i++]);
        j++;
      } else if (j >= m || (i < n && left[(i + 1) * wide + j] >= left[i * wide + j + 1])) run.local.push(p[i++]);
      else run.cloud.push(q[j++]);
  }
  for (const line of x.slice(x.length - tail)) equal(line);
  const none = !runs.some((r) => r.local.length || r.cloud.length);
  const parts = (side: "local" | "cloud") => {
    const out: Part[] = [];
    const add = (lines: string[], changed?: true) => {
      if (lines.length) out.push({ text: lines.join("\n"), ...(changed && { changed }) });
    };
    for (const [i, r] of runs.entries()) {
      const before = i ? near : 0,
        after = r.local.length || r.cloud.length ? near : 0,
        hidden = r.same.length - before - after;
      if (hidden > 1 && !none) {
        add(r.same.slice(0, before));
        out.push({ text: "", hidden });
        add(r.same.slice(r.same.length - after));
      } else add(r.same);
      add(r[side], true);
    }
    return out;
  };
  return { local: parts("local"), cloud: parts("cloud") };
}
