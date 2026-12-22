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
  // Newer Hubs only.
  state?: "ok" | "busy" | "held" | "choose" | "missing" | "wait" | "error";
  heldList?: Held[];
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
};
// "busy" goes on by itself, "off" is calm: nothing is wrong and nothing moves.
export type Say = { text: string; hint?: string; tone: Tone | "busy" | "off" };

const day = 86400000;
const hour = (at: number) => new Date(at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
const date = (at: number) => new Date(at).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
const today = (now: number) => new Date(now).setHours(0, 0, 0, 0);
export const moment = (at: number, now = Date.now()) =>
  at >= today(now) ? "lúc " + hour(at) : at >= today(now) - day ? "hôm qua lúc " + hour(at) : "ngày " + date(at);
const since = (at: number, now: number) =>
  at >= today(now) ? "từ " + hour(at) : at >= today(now) - day ? "từ hôm qua" : "từ ngày " + date(at);
const matched = (files: number, at: number, now: number) =>
  files ? "Đã khớp " + files + " tệp " + moment(at, now) : "Chưa có tệp nào";
const total = <T,>(list: T[], count: (x: T) => number) => list.reduce((n, x) => n + count(x), 0);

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
  if (missing.length + choose.length + held.length)
    return {
      text: "Cần bạn quyết định",
      hint: [
        choose.length && total(choose, (p) => p.mirror!.conflicts.length) + " tệp khác nhau ở hai bên",
        held.length && total(held, (p) => p.mirror!.held) + " tệp đổi cùng lúc",
        missing.length && missing.length + " dự án thiếu thư mục",
      ]
        .filter(Boolean)
        .join(" · "),
      tone: "warn",
    };
  const on = root.projects.filter((p) => p.mirror).map((p) => ({ p, say: placed(p, false, now) }));
  if (!on.length) return { text: "Chưa có dự án nào đồng bộ", hint: "Bật dự án bạn cần trong danh sách.", tone: "off" };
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
// True once every machine that is on has looked at its files again and moves
// none. Only changes are compared, because the clocks of two machines may differ.
export const lookedAgain = (before: Device[], after: Device[], now = Date.now()) =>
  after
    .filter((d) => alive(d, now))
    .every(
      (d) =>
        !d.mirror?.some((m) => m.state === "busy") &&
        JSON.stringify(d.mirror) !== JSON.stringify(before.find((x) => x.id === d.id)?.mirror),
    );
