// What an account can do right now, in the owner's words.
// Only types are imported, so a test can load this file as it is.
import { low as nearlyOut } from "../agent/words.mjs";
import type { Tone } from "./ui";
import type { Limit, Profile, Vps } from "./vps";

export const providers = ["codex", "antigravity", "claudecode", "gemini"];
const short: Record<string, string> = { codex: "Codex", antigravity: "Antigravity", claudecode: "Claude", gemini: "Gemini" };
export const paid = (p: Profile) => p.method === "api";
export const usable = (p: Profile) => p.state === "ready" && p.enabled !== false && !p.issue;

// The time for something within a day, the date for anything later.
export function when(at: number, now = Date.now()) {
  const d = new Date(at);
  return at - now < 86400000
    ? d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
    : "ngày " + d.getDate() + "/" + (d.getMonth() + 1);
}

const way = (p: Profile) =>
  paid(p)
    ? "Khóa API, tính phí theo lượt"
    : p.method === "subscription" ? "Gói Claude trên máy này"
    : p.method === "token"
      ? "Access Token"
      : p.agent === "codex"
        ? "Gói ChatGPT"
        : "Tài khoản Google";
// `fix` names the step that helps.
export type Condition = { text: string; tone?: Tone; fix?: "wait" | "login" | "token" };
export function condition(p: Profile, now = Date.now()): Condition {
  if (p.state === "pending") return { text: "Đang chờ bạn đăng nhập", fix: "wait" };
  if (p.state !== "ready" || p.issue) {
    if (paid(p)) return { text: "Khóa API không dùng được. Gỡ rồi kết nối lại bằng khóa khác.", tone: "bad" };
    if (p.method === "token") return { text: "Token không còn dùng được", tone: "bad", fix: "token" };
    return p.state === "ready" || p.state === "login"
      ? { text: "Cần đăng nhập lại", tone: "bad", fix: "login" }
      : { text: "Chưa đăng nhập xong", tone: "warn", fix: "login" };
  }
  const until = p.blockedUntil || p.blocked || 0;
  return until > now ? { text: "Hết hạn mức đến " + when(until, now), tone: "bad" } : { text: way(p) };
}
const over = (l: Limit, now: number) => !!l.reset && l.reset <= now;
export const known = (p: Profile) => (p.limits || []).filter((l) => l.remaining !== null);
export const low = (p: Profile, now = Date.now()) =>
  known(p).some((l) => !l.extra && !over(l, now) && l.remaining! <= 20);
export function gauge(l: Limit, now = Date.now()): { value: number; text: string; tone?: Tone } {
  if (over(l, now)) return { value: 100, text: "vừa đặt lại" };
  const left = Math.round(l.remaining!);
  return {
    value: left,
    tone: left <= 0 ? "bad" : left <= 20 ? "warn" : undefined,
    text: (left > 0 ? "còn " + left + "%" : "đã hết") + (l.reset ? ", đặt lại " + when(l.reset, now) : ""),
  };
}

// A name nobody has yet, so connecting never starts with a form.
export function freeName(agent: string, profiles: Pick<Profile, "name" | "tag">[]) {
  const taken = new Set(profiles.flatMap((p) => [p.name.toLowerCase(), p.tag?.toLowerCase()]));
  for (let n = 1; ; n++) {
    const name = short[agent] + " " + n;
    if (!taken.has(name.toLowerCase()) && !taken.has(name.toLowerCase().replace(" ", "_"))) return name;
  }
}

// Who leads when the owner names nobody, and the paid account that steps in when
// all the others have run out. The engine keeps both for each provider and looks
// at Codex first (server/room.mjs), so moving one of them can take several steps.
export type Route = { agent: string; primary: string; backup: string };
const google = (agent: string) => agent === "antigravity" || agent === "gemini";
const covers = (p: Profile, agent: string) => p.agent !== agent && !(google(p.agent) && google(agent));
export function lineup({ profiles, routes }: Pick<Vps, "profiles" | "routes">) {
  const own = profiles.filter((p) => usable(p) && !paid(p)),
    payers = profiles.filter((p) => usable(p) && paid(p)),
    kept = [routes.codex, ...Object.values(routes)].filter(Boolean);
  const main = kept.map((r) => own.find((p) => p.id === r.primary)).find(Boolean) || own.find((p) => !nearlyOut(p)) || own[0],
    spare = main?.method === "subscription" ? undefined : kept.map((r) => payers.find((p) => p.id === r.backup)).find(Boolean);
  // The account whose provider can hold this backup while `first` leads.
  const holder = (first: Profile, backup: Profile) => {
    if (first.method === "subscription") return;
    const fit = own.filter((p) => p.method !== "subscription" && covers(backup, p.agent) && (p.agent !== "codex" || first.agent === "codex"));
    return fit.includes(first) ? first : fit.find((p) => routes[p.agent]?.primary === p.id) || fit[0];
  };
  return {
    main,
    spare,
    // Without a choice nobody needs to be told who is first.
    several: own.length > 1,
    spares: main?.method === "subscription" ? [] : payers.filter((s) => own.some((p) => p.method !== "subscription" && covers(s, p.agent))),
    fits: (first: Profile, backup: Profile) => !!holder(first, backup),
    // What has to be sent, so that `first` leads and `backup` steps in.
    routes(first: Profile, backup?: Profile): Route[] {
      const next: Record<string, Omit<Route, "agent">> = {};
      for (const [agent, r] of Object.entries(routes))
        if (profiles.some((p) => p.id === r.primary && p.enabled !== false && p.state === "ready")) next[agent] = { primary: r.primary, backup: "" };
      // When Codex is absent the first stored primary wins, even after an update in place.
      if (first.agent !== "codex") for (const agent of Object.keys(next))
        if (agent !== first.agent && own.some((p) => p.id === next[agent].primary)) delete next[agent];
      next[first.agent] = { primary: first.id, backup: "" };
      const by = backup && holder(first, backup);
      if (by) next[by.agent] = { primary: by.id, backup: backup.id };
      return [...new Set([...Object.keys(next), ...Object.keys(routes)])]
        .map((agent) => ({ agent, ...(next[agent] || { primary: "", backup: "" }) }))
        .filter(({ agent, primary, backup }) => routes[agent]?.primary !== primary || (routes[agent]?.backup || "") !== backup);
    },
  };
}
