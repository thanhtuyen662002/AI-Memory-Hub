// What an account can do right now, in the owner's words.
// Only types are imported, so a test can load this file as it is.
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

// Paid accounts that may answer when every other account has run out, and the
// AIs each of them can stand in for. The engine has the same rule.
const google = (agent: string) => agent === "antigravity" || agent === "gemini";
const covers = (p: Profile, agent: string) => p.agent !== agent && !(google(p.agent) && google(agent));
export function backups({ profiles, routes }: Pick<Vps, "profiles" | "routes">) {
  const mains = providers.flatMap((agent) => {
    const own = profiles.filter((p) => p.agent === agent && usable(p) && !paid(p));
    return own.length ? [{ agent, primary: (own.find((p) => p.id === routes[agent]?.primary) || own[0]).id }] : [];
  });
  const list = profiles
    .filter((p) => usable(p) && paid(p))
    .map((p) => ({ p, agents: mains.map((m) => m.agent).filter((agent) => covers(p, agent)) }))
    .filter((x) => x.agents.length);
  return {
    list,
    everyone: mains.length,
    chosen: list.find((x) => mains.some((m) => routes[m.agent]?.backup === x.p.id))?.p.id || "",
    // One route for each AI that has an account of its own.
    routesFor: (id: string) =>
      mains.map((m) => ({ ...m, backup: list.find((x) => x.p.id === id)?.agents.includes(m.agent) ? id : "" })),
  };
}
