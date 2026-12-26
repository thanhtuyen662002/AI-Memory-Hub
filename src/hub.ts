// What every screen shares: the shape of the Hub's data and how to reach it.
import type { ReactNode } from "react";
import { hosted, remote } from "./transport";
import type { Tuning, Models } from "./models";
import type { TagLabel } from "./agent-tags";
import type { CrewView } from "./live";

export type Usage = { input: number; output: number; cache?: number; total?: number };
export type Step = {
  source: string;
  alias?: string;
  task: string;
  review?: boolean;
  write?: boolean;
  tuning?: Tuning;
  paths?: string[];
};
// One saved event of a conversation.
export type Row = {
  id: string;
  type: string;
  // The machine that a carried conversation comes from.
  machine?: string;
  at: number;
  source: string;
  text: string;
  task: string;
  project: string;
  run?: string;
  state?: string;
  alias?: string;
  role?: string;
  name?: string;
  time?: string;
  ok?: boolean;
  failed?: boolean;
  report?: { passed: number; failed: number; exit?: number; output?: string };
  usage?: Usage;
  // Milliseconds until the AI was open, until its first word, and until its last.
  pace?: { open: number; think: number; write: number };
  tuning?: Tuning;
  reported?: string;
  live?: boolean;
  sentTo?: string;
  helper?: { tag: string; name: string; parent?: string };
  to?: { tag: string; name: string }[];
  asks?: { tag: string; text: string; tuning?: Tuning }[];
  teamTurn?: number;
  relayedFrom?: string;
  mentionLabels?: TagLabel[];
  teamMembers?: string[];
  steps?: Step[];
  context?: { id: string; text: string }[];
  missing?: number | string[];
  reconciled?: boolean;
  file?: string;
  attachments?: {id:string;name:string;size:number}[];
  ref?: string;
  // The Hub did this by itself, as the owner allowed for the project.
  self?: string;
  // On a message: who it was for. On an answer: the last word of a run, or one
  // that was stopped halfway, and what the Hub now remembers because of it.
  people?: string[] | number;
  conclusion?: boolean;
  cut?: boolean;
  remembered?: { id: string; text: string }[];
  // The programs of a run on a PC, in order.
  flow?: string[];
  // An answer to the owner that came after the lead had concluded.
  told?: boolean;
  // On the end of a run. Files the approved plan does not have.
  need?: string[];
  took?: number;
  turns?: number;
  saved?: string[];
  save?: string;
  draft?: string;
  ready?: boolean;
  // Tests passed, only the reviewers object.
  savable?: boolean;
  error?: string;
  account?: string;
  // Not saved yet. Only this page has it.
  sending?: boolean;
};
export type Thread = {
  id: string;
  title: string;
  at: number;
  state: string;
  version: number;
  imported?: boolean;
  machine?: string;
  // The work itself is on the VPS, only the machine that ordered it is silent.
  vps?: boolean;
  needsApproval?: boolean;
  remoteStep?: string;
  remoteAgent?: string;
};
export type Note = {
  id: string;
  text: string;
  // Applies to every message, or only when it is relevant.
  always: boolean;
  shared: boolean;
  project: string;
  task?: string;
  at: number;
  by: string;
  // An old suggestion nobody decided on.
  wait?: boolean;
};
// What was done in a conversation, for the machines that do not have it.
export type Digest = { id: string; title: string; text: string; at: number; machine?: string; task?: string; goes?: boolean };
// How far the work of a conversation is. `earlier`: finished steps no longer listed.
export type Card = { goal?: string; decided?: string[]; done?: string[]; left?: string[]; files?: string[]; check?: string; checked?: string; earlier?: number };
export type Account = {
  id: string;
  agent: string;
  tag: string;
  name: string;
  primary?: boolean;
  enabled?: boolean;
  model?: string;
  // "api" is paid per use.
  method?: string;
  state?: "ready" | "login" | "blocked";
  // The least that is left in any of the account's limits, in percent.
  left?: number;
  reset?: number;
};
export type Approval = {
  id: string;
  kind?: "edit" | "machine";
  hubTools?: boolean;
  duration?:string;
  disk?: {bytes:number;count:number;local:number;commands?:{families:{name:string;packages:string[];problem:string}[]}};
  testInputs?: string[];
  summary?: string;
  parts?: { name: string; tag?: string; agent?: string; task?: string; paths: string[] }[];
  added?: string[];
  reviewers?: { name: string; agent?: string }[];
  same?: boolean;
  untested?: string;
  unlocked?: string[];
  paid?: string[];
  turns?: number;
  stale?: boolean;
  // Runs on a PC keep their request in memory, for a limited time.
  folder?: string;
  write?: boolean;
  test?: boolean;
  until?: number;
  limit?: number;
  paths?: string[];
  writer?: string;
};
export type Running = {
  run?: string;
  kind?: "room" | "build" | "steps";
  since?: number;
  stage?: string;
  live?: { tag: string; name: string; agent: string; text: string };
  crew?: CrewView;
  recent?: string[];
  canSay?: boolean;
  speaker?: string;
  from?: string;
  source: string;
  partial: string;
  step: string;
  approval?: Approval;
};
export type Machine = {
  rights?: "read";
  id: string;
  name: string;
  live: boolean;
  works?: boolean;
  files: number;
  waiting: number;
  issue?: string;
  at?: number;
  me?: boolean;
};
export type View = {
  pictureTurns?: string[];
  uploads?: boolean;
  // Sent back unchanged with the next question, so only changes travel.
  seen?: Record<string, unknown>;
  same?: boolean;
  // The project that really holds the conversation in the address bar.
  found?: string;
  gone?: boolean;
  // The first rows are the ones this page already has.
  rowsFrom?: number;
  // The rows are those of an earlier visit, and newer ones may be on their way.
  stale?: boolean;
  // Set by this page while another conversation is on its way.
  loading?: boolean;
  accounts?: Account[];
  models?: Models;
  autoModel?: boolean;
  selected?: string;
  alerts?: {id:string;project:string;task:string;review:boolean}[];
  workload?: {device:string;mode:string;notify:boolean;quietFrom:number;quietTo:number;list:{id:string;task:string;position?:number;used:number;limit?:number;since:number;remaining:(number|null)[]}[]};
  projectAccess?: {level:"read"|"draft"|"full";auto?:boolean;undo:boolean;recover?:boolean;sql?:string};
  rights?: { level: "read"; blocked: string; canRevoke?: boolean };
  target?: string;
  // The AIs work on this very PC, with accounts of its own.
  here?: boolean;
  targetName?: string;
  remoteRequests?: { id: string; project: string; from: string }[];
  machines?: Machine[];
  tasks: Thread[];
  notes: Note[];
  // Taken out by the owner, newest first. Each one can come back.
  dropped?: (Note & { removed: number })[];
  // Notes that may say the same or the opposite, the newest of each group first.
  alike?: string[][];
  rows: Row[];
  projects: string[];
  hidden?: string[];
  online: boolean;
  pending: number;
  importing: number;
  sourceIssues: number;
  // Chosen while AIs were at work, and done as soon as they are finished.
  later?: { kind: "folder" | "target" | "allow" | "account" | "root"; of: string; say: string }[];
  queued: number;
  // What keeps this machine from being up to date. `full`: the storage on the web.
  issue: string;
  full?: boolean;
  last: number;
  device: string;
  running: Running | null;
  approval?: Approval | null;
  folder: string;
  capture: boolean;
  alias: string;
  gemini: boolean;
  companion?: boolean;
  // The VPS keeps what the account knows. Conversations and files stay on their machine.
  memoryOnly?: boolean;
  digests?: Digest[];
  card?: { card: Card; at: number; machine?: string };
  documents?: Doc[];
};
export type Doc = {
  id: string;
  name: string;
  size: number;
  pages?: number;
  chars: number;
  parts: number;
  machine?: string;
  at: number;
  // Kept on this machine alone.
  here?: boolean;
  // Some of it is still on its way.
  coming?: boolean;
};
// Who is signed in, and the settings that belong to the page around the room.
export type Me = {
  email: string;
  team?: string;
  out: { label: string; run: () => void };
  parts: { value: string; label: string; icon: ReactNode; body: ReactNode; group?: string }[];
};
export type Call = (op: string, values?: Record<string, unknown>, signal?: AbortSignal) => Promise<any>;

// Addresses that carry something to act on once: a saved draft, or the key
// that the Windows launcher hands to this browser.
export let draft = "";
if (!hosted && location.hash.startsWith("#draft/")) {
  try {
    draft = decodeURIComponent(location.hash.slice(7)).slice(0, 22000);
  } catch {}
  history.replaceState(null, "", "#work");
}
const unlock = location.hash.match(/^#unlock\/([a-f0-9]{64})(\/sync)?$/);
if (!hosted && unlock) {
  localStorage.setItem("hub-session", unlock[1]);
  history.replaceState(null, "", unlock[2] ? "#settings/sync" : "#work");
}
export const token = hosted ? "web" : localStorage.getItem("hub-session") || "";

// `signal` ends a wait for news that nobody needs any more. A browser keeps only
// six lines to the program on this PC, and to a website without HTTP/2.
export const rpc: Call = async (op, args = {}, signal) => {
  if (hosted) return remote(op, args, signal);
  const r = await fetch("/hub/action", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hub-Session": token },
    body: JSON.stringify({ ...args, op }),
    signal,
  });
  if (r.status === 403) throw Error("LOCKED");
  const v = await r.json().catch(() => null);
  if (!r.ok || !v) throw Object.assign(Error(v?.error || "Chưa hoàn thành thao tác."), {
    network: r.ok || [502,503,504].includes(r.status),
  });
  return v;
};
export const problem = (e: unknown) =>
  e instanceof TypeError
    ? hosted
      ? "Đã mất kết nối với Finora. Hub đang thử lại."
      : "Không kết nối được ứng dụng Windows. Hãy mở lại Hub trên máy này."
    : (e as Error)?.message || String(e);

// What the Hub keeps of a file, and its text letter by letter. Nothing when it
// is not text, because then the letters would not make the same file again.
export const bytesOf = (data: string) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
export function textOf(bytes: BufferSource) {
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    if (!text.includes("\0")) return text;
  } catch {}
}

// Compare names without tone marks or case.
export const fold = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
// Typed with tone marks, they count. Typed without, they do not.
export function finds(text: string, query: string) {
  const q = query.trim().toLowerCase().normalize("NFC");
  return q === fold(q) ? fold(text).includes(q) : text.toLowerCase().normalize("NFC").includes(q);
}
export const clock = (at: number) =>
  new Date(at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
export const day = (at: number) => {
  const d = new Date(at),
    date = [d.getDate(), d.getMonth() + 1].map((n) => String(n).padStart(2, "0"));
  return clock(at) + " " + [...date, ...(d.getFullYear() === new Date().getFullYear() ? [] : [d.getFullYear()])].join("/");
};
export function relative(at: number) {
  const ms = Date.now() - at;
  return ms < 60000
    ? "vừa xong"
    : ms < 3600000
      ? Math.floor(ms / 60000) + " phút trước"
      : ms < 86400000
        ? Math.floor(ms / 3600000) + " giờ trước"
        : ms < 7 * 86400000
          ? Math.floor(ms / 86400000) + " ngày trước"
          : new Date(at).toLocaleDateString("vi-VN");
}
export function lasted(ms: number) {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? s + " giây" : Math.floor(s / 60) + " phút" + (s % 60 ? " " + (s % 60) + " giây" : "");
}
// "0,4 giây": small parts of a time.
const brief = (ms: number) =>
  ms < 9950 ? Math.max(0.1, ms / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + " giây" : lasted(ms);
// Where the time of an answer went. `took`: from the message to the end.
export function paced(pace: NonNullable<Row["pace"]>, took = 0) {
  const { open, think, write } = pace, rest = took - open - think - write;
  return ([["Hub chuẩn bị", rest], ["mở AI", open], ["AI suy nghĩ", think], ["AI viết", write]] as const)
    .filter(([, ms]) => ms >= 50)
    .map(([what, ms]) => what + " " + brief(ms))
    .join(" · ");
}
export const kilo = (n: number) =>
  n < 1000 ? String(n) : (n / 1000).toLocaleString("vi-VN", { maximumFractionDigits: n < 100000 ? 1 : 0 }) + "k";
export function download(name: string, data: BlobPart, type = "application/octet-stream") {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
