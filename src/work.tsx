import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type CSSProperties,
  type ReactNode,
} from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  ArrowUp,
  ShieldCheck,
  ArrowRight,
  ArrowDownToLine,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Database,
  FileUp,
  Folder,
  FolderCog,
  FolderOpen,
  Lightbulb,
  LockKeyhole,
  MessageSquare,
  NotebookPen,
  Paperclip,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  Square,
  Trash2,
  X,
  Waypoints,
  GitBranch,
  Clock,
  PanelLeft,
  PanelRight,
  Ellipsis,
  Save,
  Bookmark,
  Workflow,
} from "lucide-react";
import { time } from "./catalog";
import "./work.css";
import { mentions, handles, decoratedTag, scanTags } from "./mentions.mjs";
import { AgentName, MentionText, highlightMentions, type TagLabel } from "./agent-tags";
import { ModelPanel, describe, type Models, type Tuning } from "./models";
import { CrewPanel, type CrewView } from "./crew";
import { Mark, title } from "./marks";
import { FolderSync, SlidersHorizontal, TextSearch } from "lucide-react";
import { Divider, toggle, usePanes, type Side } from "./panes";
import { Sources } from "./library";
import { Quota, TokenCount, type Usage } from "./cli";
import { Hybrid } from "./hybrid";
import { hosted, remote, currentProject, rememberProject } from "./transport";
import { Knowledge } from "./knowledge";

const labels: Record<string, string> = {
  pending: "Chờ duyệt",
  rejected: "Đã từ chối",
  saved: "Đã lưu",
  working: "Đang chạy",
  remote: "Đang chạy từ xa",
  consent: "Chờ máy đích duyệt",
  waiting: "Chờ máy đích",
  review: "Cần đối soát",
  cancelled: "Đã dừng",
  failed: "Gặp lỗi",
  done: "Đã trả lời",
  unverified: "Cần kiểm tra",
  imported: "Đã nhập",
};
const options = ["codex", "antigravity", "claudecode", "gemini", "test"];
const tags = ["Quy tắc", "Quyết định", "Bài học", "Cần tránh"];
type Item = {
  tuning?: Tuning;
  reported?: string;
  relayedFrom?: string;
  mentionLabels?: TagLabel[];
  teamMembers?: string[];
  turnLimit?: number;
  teamTurn?: number;
  conclusion?: boolean;
  reconciled?: boolean;
  machine?: string;
  needsApproval?: boolean;
  remoteStep?: string;
  remoteAgent?: string;
  steps?: { source: string; alias?:string; task: string; review: boolean; write: boolean; tuning?: Tuning; paths?: string[] }[];
  helper?: { tag: string; name: string; parent?: string };
  to?: { tag: string; name: string }[];
  asks?: { tag: string; text: string; tuning?: Tuning }[];
  live?: boolean;
  sentTo?: string;
  id: string;
  task: string;
  title: string;
  project: string;
  source: string;
  at: number;
  type: string;
  state: string;
  text: string;
  flow: string[];
  progress: string;
  version: number;
  count: number;
  alias: string;
  role: string;
  ref: string;
  context: Item[];
  usage?: Usage;
  tag: string;
  status: string;
  feedback: number;
  name: string;
  ok: boolean;
  missing: number;
  parent: string;
  time: string;
  revision: string;
};
type Account = {id:string; agent:string; tag:string; name:string; primary?:boolean; enabled?:boolean; model?:string; method?:string};
type Data = {
  accounts?: Account[];
  models?: Models;
  autoModel?: boolean;
  target?: string;
  targetName?: string;
  remoteRequests?: { id: string; project: string; from: string }[];
  tasks: Item[];
  notes: Item[];
  rows: Item[];
  projects: string[];
  online: boolean;
  pending: number;
  importing: number;
  sourceIssues: number;
  queued: number;
  issue: string;
  last: number;
  device: string;
  running: {
    speaker?:string;
    crew?: CrewView;
    canSay?: boolean;
    from?: string;
    source: string;
    partial: string;
    step: string;
    approval?: { id: string; paid?:string[]; limit?:number; write: boolean; test: boolean; folder: string;
      parts?:{alias:string;paths:string[]}[]; turns?:number; writer?:string; reviewers?:string[]; paths?:string[]; revision?:string; repair?:boolean };
  } | null;
  folder: string;
  capture: boolean;
  alias: string;
  gemini: boolean;
  active: number;
};
type Preview = {
  key: string;
  total: number;
  threads: number;
  duplicates: number;
  example: string;
  missing: number;
  skipped: number;
  branches: number;
};
let initialDraft = "";
if (!hosted && location.hash.startsWith("#draft/")) {
  try {
    initialDraft = decodeURIComponent(location.hash.slice(7)).slice(0, 22000);
  } catch {}
  history.replaceState(null, "", "#work");
}
const fromHash = location.hash.match(/^#unlock\/([a-f0-9]{64})(\/sync)?$/);
if (!hosted && fromHash) {
  localStorage.setItem("hub-session", fromHash[1]);
  history.replaceState(null, "", fromHash[2] ? "#hybrid/files" : "#work");
}
const deepLink = location.hash.match(/^#work\/[a-f0-9-]{36}\/(.+)$/);
if (!hosted && deepLink) {
  try {
    localStorage.setItem(
      "project",
      decodeURIComponent(deepLink[1]).slice(0, 80),
    );
  } catch {}
}
export const token = hosted ? "web" : localStorage.getItem("hub-session") || "";
async function rpc(op: string, args: Record<string, unknown> = {}) {
  if (hosted) return remote(op, args);
  const r = await fetch("/hub/action", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hub-Session": token },
    body: JSON.stringify({ ...args, op }),
  });
  if (r.status === 403) throw Error("LOCKED");
  const v = await r.json();
  if (!r.ok) throw Error(v.error || "Chưa hoàn thành thao tác.");
  return v;
}

export function AgentNetwork() {
  return (
    <div className="network" aria-hidden="true">
      <div>
        <Mark id="claudecode" />
        <Mark id="gemini" />
      </div>
      <span />
      <img alt="" src="/hub.svg" />
      <span />
      <div>
        <Mark id="codex" />
        <Mark id="antigravity" />
      </div>
    </div>
  );
}
function Modal({
  name,
  close,
  children,
}: {
  name: string;
  close: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const b = box.current!,
      prev = document.activeElement as HTMLElement;
    b.showModal();
    return () => {
      b.close();
      prev?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      className="workDialog"
      ref={box}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-labelledby="modalTitle"
    >
      <article>
        <div className="flex">
          <h2 id="modalTitle">{name}</h2>
          <button className="icon" aria-label="Đóng" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </article>
    </dialog>
  );
}
function relative(at: number) {
  const ms = Date.now() - at;
  return ms < 60000
    ? "Vừa xong"
    : ms < 3600000
      ? Math.floor(ms / 60000) + " phút"
      : ms < 86400000
        ? Math.floor(ms / 3600000) + " giờ"
        : new Date(at).toLocaleDateString("vi-VN");
}
const fold = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
const panels: Record<string, string> = {
  models: "Model và suy luận",
  manage: "Quản lý cuộc trò chuyện",
  hybrid: "Trung tâm Hybrid",
  project: "Tạo dự án",
  sources: "Nguồn & đồng bộ",
  tree: "Cây kiến thức",
  bind: "Cài đặt dự án",
  rename: "Đổi tên",
  delete: "Xóa cuộc trò chuyện?",
  note: "Lưu vào bộ nhớ",
  checkpoint: "Cập nhật tiến độ",
  import: "Nhập hội thoại",
  approve: "Xác nhận quyền thực thi",
  release: "Đối soát lượt bị gián đoạn",
  context: "Ngữ cảnh sẽ gửi",
  sync: "Đồng bộ & sao lưu",
  team: "Làm việc nhóm",
  flow: "Các bước thực hiện",
  options: "Quản lý cuộc trò chuyện",
  search: "Tìm trong nội dung",
};
export function workPanel(route: string) {
  if (["#hybrid/infra", "#hybrid/files"].includes(route)) return "hybrid";
  if (
    hosted &&
    /^#hybrid\/accounts(?:\/(codex|antigravity|claudecode|gemini))?$/.test(
      route,
    )
  )
    return "hybrid";
  return ["#sources", "#tree", "#hybrid"].includes(route) ? route.slice(1) : "";
}
export function Work({
  route,
  replace,
}: {
  route: string;
  replace: (hash: string) => void;
}) {
  const [project, setProject] = useState(currentProject() || "Cá nhân"),
    [task, setTask] = useState(
      route.startsWith("#work/") ? route.split("/")[1] || "" : "",
    ),
    [data, setData] = useState<Data>(),
    [modal, setModal] = useState(""),
    [side, setSide] = useState(""),
    [input, setInput] = useState(initialDraft),
    [query, setQuery] = useState(""),
    [content, setContent] = useState(""),
    [customFlow, setFlow] = useState<string[]>(),
    [busy, setBusy] = useState(false),
    [status, show] = useState(""),
    [error, fail] = useState(""),
    [locked, lock] = useState(!token),
    [tag, category] = useState(tags[2]),
    [ref, link] = useState(""),
    [context, useMemory] = useState(true),
    [write, edit] = useState(false),
    [repair, autoRepair] = useState(false),
    [modes, setModes] = useState<string[]>([]),
    [folder, path] = useState(""),
    [picking, waitPick] = useState(false),
    [capture, allow] = useState(false),
    [alias, identify] = useState(""),
    [source, provider] = useState("openai"),
    [preview, see] = useState<Preview>(),
    [raw, fileText] = useState(""),
    [file, attach] = useState<{ name: string; text: string; size: number }>(),
    [upload, setUpload] = useState<File>(),
    [matches, results] = useState<Item[]>([]),
    [savedBase, base] = useState(0),
    [tab, setTab] = useState("memory");
  useEffect(() => {
    const panel = workPanel(route);
    if (panel) open(panel, route.split("/").slice(1).join("/"));
    else setModal((current) => (workPanel("#" + current) ? "" : current));
  }, [route]);
  const backdrop = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null),
    feed = useRef<HTMLDivElement>(null),
    revision = useRef(0),
    follow = useRef(true),
    lastTop = useRef(0),
    filePicker = useRef<HTMLInputElement>(null);
  const [mention, suggestName] = useState<{ pos: number; q: string } | null>(
      null,
    ),
    [highlight, focusName] = useState(0);
  const accounts = data?.target === "cloud" ? data.accounts || [] : [];
  const activeAccounts = accounts.filter(p=>p.enabled!==false);
  const primary = activeAccounts.filter(p=>p.primary);
  const defaults = ["codex","antigravity"].filter(k=>primary.some(p=>p.agent===k));
  const flow = customFlow || (!accounts.length ? ["codex","antigravity"] :
    defaults.length ? defaults : primary.length ? [primary[0].agent] : ["codex"]);
  const available=(id:string)=>id==="test" || (accounts.length ? primary.some(p=>p.agent===id) : Object.hasOwn(handles,id));
  const [members,chooseMembers]=useState<string[]>([]);
  const [limit,setLimit]=useState(8);
  const previousTeam=data?.rows.slice().reverse().find(e=>e.type==="user" && Array.isArray(e.teamMembers) && e.teamMembers.length>=2);
  const [exchangeChoice, setExchange] = useState({group:"", mode:"auto"});
  const [teamWork,setTeamWork]=useState(false);
  // While a room is open, a message goes to someone in it instead of starting a run.
  const crowd = data?.running?.canSay ? data.running.crew?.members || [] : null;
  const seats = (crowd || []).map(m=>({id:m.tag,tag:m.tag,name:m.role==="helper" ? m.tag : m.name,agent:m.agent}));
  const named = crowd ? scanTags(input, seats).found[0] : undefined;
  const target = named && !input.slice(0,named.start).trim() ? named : undefined;
  const detected = mentions(crowd ? "" : input, accounts);
  const group = detected.namedGroup ? detected.steps.map(s=>s.profileId).join(",") : "";
  const exchange = group && exchangeChoice.group===group ? exchangeChoice.mode : "auto";
  const parsed = exchange==="auto" ? detected : mentions(input,accounts,exchange);
  useEffect(()=>setTeamWork(false),[group,exchange,project]);
  const tagged = parsed.steps.length > 0;
  useEffect(()=>{
    setExchange(current=>current.group===group ? current : {group,mode:"auto"});
  },[group]);
  const flowAccounts = flow.map(id=>activeAccounts.find(p=>p.id===id));
  const stale = !tagged && flow.some((k,i)=>!flowAccounts[i] && !available(k));
  const activeFlow = tagged ? parsed.steps.map(s=>s.source) : flow.map((k,i)=>flowAccounts[i]?.agent || (Object.hasOwn(handles,k) ? k : "codex"));
  const profileIds = tagged ? parsed.steps.map(s=>s.profileId || null) : flowAccounts.map(p=>p?.id || null);
  const paidSelection = profileIds.some(id=>activeAccounts.some(p=>p.id===id && p.method==="api"));
  const stepLabel = (i:number) => (tagged ? parsed.steps[i]?.alias : flowAccounts[i]?.name || primary.find(p=>p.agent===flow[i])?.name) || title[activeFlow[i]];
  const flowLabel = parsed.team ? "Nhóm · "+activeFlow.length : stale ? "Chọn lại" : parsed.auto
    ? "Tự phân công"
    : activeFlow.length === 1
      ? stepLabel(0)
      : activeFlow.length + " bước";
  const contextLabel = context ? "Bộ nhớ" : "Đang tắt";
  const targetLabel =
    data?.target === "cloud"
      ? "Oracle VPS"
      : data?.target && data.target !== "local"
        ? data.targetName || "Máy từ xa"
        : hosted
          ? "Oracle VPS"
          : "Máy này";
  const canEdit =
    !parsed.auto && !parsed.dialogue &&
    activeFlow.some(
      (k, i) =>
        k === "codex" &&
        (!i || (tagged ? parsed.steps[i]?.mode : modes[i]) === "do"),
    );
  const choices: string[][] = crowd ? seats.map((p,i)=>[p.agent,decoratedTag(p),crowd[i].role==="helper" ? crowd[i].name : title[p.agent]]) : accounts.length ? [
    ...activeAccounts.map(p=>[p.agent,decoratedTag(p),[title[p.agent],p.model,p.method==="api"?"API tính phí":""].filter(Boolean).join(" · ")]),
    ["test","Test"],
  ] : Object.entries(handles);
  const agents = choices.filter(([,name])=>mention && name.toLowerCase().startsWith(mention.q.normalize("NFC")));
  function lookup(el: HTMLTextAreaElement) {
    const pos = el.selectionStart,
      match = el.value.slice(0, pos).match(/(?:^|[\s,;→])@([\p{L}\p{M}\p{N}_]*)$/u);
    suggestName(match ? { q: match[1].toLowerCase(), pos } : null);
    focusName(0);
  }
  function insertAgent(name: string) {
    if (!mention) return;
    const start = mention.pos - mention.q.length;
    const tail = input.slice(mention.pos).replace(/^[\p{L}\p{M}\p{N}_]*\s*/u, "");
    setInput(input.slice(0, start) + name + " " + tail);
    suggestName(null);
    requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(
        start + name.length + 1,
        start + name.length + 1,
      );
    });
  }
  const selected = data?.tasks.find((t) => t.id === task);
  const managed = data?.tasks.find((t) => t.id === ref);
  const held = ["remote", "waiting", "review"].includes(selected?.state || "");
  const tracking = hosted && (!!data?.running || selected?.state === "remote");
  const tell = (e: unknown) => {
    if ((e as Error)?.message === "LOCKED") lock(true);
    else
      fail(
        e instanceof TypeError
          ? hosted
            ? "Đã mất kết nối với Finora."
            : "Không kết nối được ứng dụng Windows. Hãy mở lại Open-Hub.cmd."
          : (e as Error)?.message || String(e),
      );
  };
  const refresh = useCallback(async () => {
    if (!token) return;
    const n = ++revision.current;
    try {
      const d: Data = await rpc("view", { project, task });
      if (n === revision.current) {
        setData(d);
        if (task && !d.tasks.some((t) => t.id === task) && d.online) {
          setTask("");
          if (!workPanel(location.hash)) replace("#work");
          show("Phiên không còn trong dự án này.");
        }
      }
    } catch (e) {
      if (n === revision.current) tell(e);
    }
  }, [project, task]);
  useEffect(() => {
    let stream: EventSource | undefined,
      closed = false;
    refresh().then(() => {
      if (!closed && token && !hosted) {
        stream = new EventSource("/hub/stream");
        stream.onmessage = () => void refresh();
      }
    });
    let polling = false;
    const poll = setInterval(async () => {
      if (polling || (hosted && document.hidden)) return;
      polling = true;
      try { await refresh(); } finally { polling = false; }
    }, tracking ? 850 : hosted ? 2500 : 12000);
    if (hosted) window.addEventListener("focus", refresh);
    return () => {
      closed = true;
      stream?.close();
      if (hosted) window.removeEventListener("focus", refresh);
      clearInterval(poll);
      revision.current++;
    };
  }, [refresh, tracking]);
  useEffect(() => {
    const t = setTimeout(() => show(""), 3400);
    return () => clearTimeout(t);
  }, [status]);
  useEffect(() => {
    if (feed.current && follow.current) followEnd(feed.current);
  }, [data?.rows.length, data?.running?.partial, data?.running?.crew?.used, data?.running?.approval?.id]);
  useEffect(() => {
    const el = feed.current;
    if (!el || !task) return;
    const resize = new ResizeObserver(() => {
      if (follow.current || el.querySelector(".teamGrant")) followEnd(el);
    });
    resize.observe(el);
    return () => resize.disconnect();
  }, [task]);
  function followEnd(el: HTMLDivElement) {
    // Do not clip the first author line just to reveal bottom padding.
    el.scrollTop = el.scrollHeight - el.clientHeight <= 40 ? 0 : el.scrollHeight;
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !modal) setSide("");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [modal]);
  const call = (op: string, values: Record<string, unknown> = {}) =>
    rpc(op, { project, task, ...values });
  function pick(id: string) {
    follow.current = true;
    setTask(id);
    setSide("");
    fail("");
    setInput("");
    attach(undefined);
    autoRepair(false);
    edit(false);
    if (id !== task) revision.current++;
    if (id !== task)
      setData((d) => (d ? { ...d, rows: [], running: null } : d));
    replace("#work" + (id ? "/" + id : ""));
  }
  function change(p: string) {
    if (p !== project) revision.current++;
    setProject(p);
    setFlow(undefined);
    setModes([]);
    rememberProject(p);
    setData(undefined);
    setQuery("");
    pick("");
  }
  function close() {
    if (workPanel(location.hash)) replace("#work" + (task ? "/" + task : ""));
    if (preview) void call("discard", { key: preview.key }).catch(() => {});
    see(undefined);
    setModal("");
    fail("");
    fileText("");
    setUpload(undefined);
    results([]);
  }
  function open(key: string, value = "", pointer = "") {
    setSide("");
    if(key==="team") {
      chooseMembers((previousTeam?.teamMembers||[]).filter(id=>activeAccounts.some(p=>p.id===id)).slice(0,4));
      setLimit(previousTeam?.turnLimit||8);
    }
    if (hosted && key === "bind") {
      key = "hybrid";
      value = "files";
    }
    fail("");
    setContent(value);
    link(pointer);
    base(selected?.version || 0);
    setFolder(data?.folder || "");
    allow(!!data?.capture);
    identify(data?.alias || "Chính");
    setModal(key);
  }
  function applyGroup() {
    const selectedMembers=members.map(id=>activeAccounts.find(p=>p.id===id));
    if(selectedMembers.some(p=>!p) || tagged) {
      fail("Danh sách thành viên đã thay đổi. Kiểm tra lại các tên trong tin nhắn.");
      return;
    }
    setInput(selectedMembers.map(p=>"@"+decoratedTag(p!)).join(" ")+" "+input.trimStart());
    setExchange({group:members.join(","),mode:"team"});
    setLimit(Math.max(limit,members.length+1));
    suggestName(null);
    edit(false);
    close();
    requestAnimationFrame(()=>area.current?.focus());
  }
  // The Windows dialog may sit open for minutes, so the form stays usable.
  // Only the latest request may fill the box, and only while nothing changed.
  const pickRound = useRef(0);
  function setFolder(value: string) {
    pickRound.current++;
    waitPick(false);
    path(value);
  }
  async function pickFolder() {
    const round = ++pickRound.current;
    waitPick(true);
    fail("");
    try {
      const r = await rpc("hybrid", { action: "chooseFolder", project });
      if (round === pickRound.current && r.folder) path(r.folder);
    } catch (e) {
      if (round === pickRound.current) tell(e);
    } finally {
      if (round === pickRound.current) waitPick(false);
    }
  }
  async function act(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      const n = revision.current;
      await fn();
      if (revision.current === n) await refresh();
    } catch (e) {
      tell(e);
    } finally {
      setBusy(false);
    }
  }
  async function interject() {
    const text = (target ? input.slice(target.end) : input).trim();
    if (!text) return;
    await act(async () => {
      await call("say", { text, to: target?.profile?.tag });
      setInput("");
      suggestName(null);
      follow.current = true;
    });
  }
  async function submit(approved = false) {
    if (crowd) return interject();
    if (!input.trim() || !data || held || data.running) return;
    if (stale) {
      fail("Chưa chọn tài khoản khả dụng. Gõ @ để chọn hoặc thiết lập tài khoản chính trong dự án.");
      return;
    }
    if (parsed.error) {
      fail(parsed.error);
      return;
    }
    if (((write && canEdit) || activeFlow.includes("test")) && !approved) {
      open("approve");
      return;
    }
    await act(async () => {
      const v = await call("run", {
        target: data?.target,
        models: data.models,
        folder: data?.folder,
        text: input,
        flow: activeFlow,
        profileIds,
        exchange,
        turnLimit:parsed.team ? Math.max(limit,activeFlow.length+1) : undefined,
        teamWork:!!parsed.team && teamWork,
        tagged,
        context,
        write: write && canEdit,
        approved,
        file,
        modes,
        repair: data.target === "local" && repair,
        base: selected?.version || 0,
      });
      close();
      pick(v.task);
      if (v.remote)
        show(
          "Đã gửi tới máy đích. Duyệt tại máy đó nếu cần ghi tệp hoặc kiểm thử.",
        );
      setInput("");
      attach(undefined);
      edit(false);
      follow.current = true;
    });
  }
  async function save() {
    await act(async () => {
      if (modal === "project") {
        const p = await call("project", { task: "", project: content });
        change(p.project);
      }
      if (modal === "bind") await call("bind", { folder, alias, capture });
      if (modal === "rename") await call("rename", { task: ref || task, text: content });
      if (modal === "checkpoint")
        await call("checkpoint", { text: content, base: savedBase });
      if (modal === "note") {
        await call("note", { text: content, ref, tag });
        setTab("memory");
      }
      if (modal === "delete") {
        await call("delete", { task: ref || task });
        if (!ref || ref === task) pick("");
      }
      if (modal === "release") await call("release");
      if (modal === "import" && preview) {
        const v = await call("import", { key: preview.key });
        show(
          "Đã thêm " +
            v.count +
            " tin · " +
            v.blocked +
            " tin đã xóa được bỏ qua",
        );
        setQuery("");
        setSide("history");
      } else
        show(modal === "delete" ? "Đã xóa cuộc trò chuyện" : "Đã cập nhật");
      close();
    });
  }
  async function read(f: File, history = false) {
    fail("");
    if (history) {
      setUpload(undefined);
      fileText("");
    } else attach(undefined);
    try {
      if (history && !/\.jsonl?$/i.test(f.name))
        throw Error("Chọn tệp JSON hoặc JSONL.");
      if (f.size > (history ? 12000000 : 60000))
        throw Error(
          history
            ? "Tệp vượt 12 MB. Hãy chia nhỏ bản xuất."
            : "Tệp văn bản tối đa 60 KB.",
        );
      const text = await f.text();
      if (text.includes("\0")) throw Error("Chỉ nhận tệp văn bản UTF-8.");
      if (history) {
        fileText(text);
        setUpload(f);
        see(undefined);
      } else attach({ name: f.name, text, size: f.size });
    } catch (e) {
      tell(e);
    }
  }
  const lastUser = data?.rows.findLast((e) => e.type === "user" && !e.live);
  const lastFinish = data?.rows.findLast((e) => e.type === "finish");
  const message = (e: Item) => {
    if (
      [
        "start",
        "step",
        "review",
        "note",
        "progress",
        "rename",
        "share",
        "branch",
        "feedback",
      ].includes(e.type)
    )
      return null;
    if (e.type === "plan")
      return (
        <section key={e.id} className="planCard">
          <strong>
            <Mark id={e.source} />
            {e.alias || title[e.source]} đã phân công
          </strong>
          {e.steps?.map((s, i) => (
            <div key={i}>
              <Mark id={s.source} />
              <span>
                <b>
                  {i + 1}. {s.alias || title[s.source]} ·{" "}
                  {s.source === "test"
                    ? "Kiểm thử"
                    : s.review
                      ? "Phản biện"
                      : s.write
                        ? "Sửa tệp"
                        : "Thực hiện"}
                </b>
                {s.task}
                {(s.tuning || s.paths) && <small>{[s.tuning && describe("", s.tuning), s.paths?.join(", ")].filter(Boolean).join(" · ")}</small>}
              </span>
            </div>
          ))}
          <TokenCount usage={e.usage} />
          {e.tuning && <small className="modelInfo">{describe(e.source, e.tuning)}</small>}
        </section>
      );
    const isMe =
      e.type === "user" ||
      (e.type === "import" && ["human", "user"].includes(e.role));
    if (e.type === "artifact")
      return (
        <button
          className="docfile"
          key={e.id}
          onClick={() =>
            act(async () => {
              const f = await call("artifact", { ref: e.id });
              const a = document.createElement("a");
              a.href = "data:application/octet-stream;base64," + f.data;
              a.download = f.name;
              a.click();
            })
          }
        >
          <ArrowDownToLine />
          {e.name}
        </button>
      );
    if (e.type === "finish" || e.type === "conflict" || e.type === "reject")
      return (
        <div className={"finish " + e.state} key={e.id}>
          {e.type === "conflict" ? "Có bản tiến độ xung đột · " : ""}
          {e.text}
          {(e.reconciled || e.text === "Đã đối soát. Không tự chạy lại.") &&
            lastFinish === e && lastUser && lastUser.at <= e.at && !held && !data?.running && (
              <div>
                <button className="btn" disabled={busy || !!input || !!file}
                  onClick={() => {
                    setInput(lastUser.text);
                    edit(false);
                    autoRepair(false);
                    show("Đã chép nội dung. Kiểm tra AI và đính kèm lại tệp nếu cần trước khi gửi.");
                    area.current?.focus();
                  }}>Soạn lại yêu cầu</button>
              </div>
            )}
          {hosted &&
            e.state === "failed" &&
            e.text?.includes("Chọn tài khoản trong Hybrid") && (
              <div>
                <button
                  className="btn"
                  onClick={() => open("hybrid", "accounts")}
                >
                  Kết nối tài khoản AI
                </button>{" "}
                <button
                  className="btn"
                  onClick={() => open("hybrid", "project")}
                >
                  Chọn AI cho dự án
                </button>
              </div>
            )}
        </div>
      );
    return (
      <div
        tabIndex={-1}
        className={"entry " + (isMe ? "me" : "")}
        key={e.id}
        id={"ev-" + e.id}
      >
        <div className="by">
          {!isMe && <Mark id={e.source} />}
          <strong>{isMe ? "Bạn" : <AgentName name={e.helper?.name || e.alias || title[e.source] || e.source}/>}</strong>
          <span>
            {e.alias ? (isMe ? e.alias : title[e.source] || e.source) + " · " : ""}
            {e.type === "request"
              ? "Yêu cầu từ MCP"
              : e.time || new Date(e.at).toLocaleTimeString("vi-VN")}
          </span>
          {e.type !== "request" && (
            <button
              title="Lưu vào bộ nhớ"
              aria-label="Lưu vào bộ nhớ"
              onClick={() => open("note", e.text.slice(0, 3950), e.id)}
            >
              <Bookmark />
            </button>
          )}
        </div>
        {(e.helper || e.to?.length || e.live || (e.teamTurn || 0) > 1) ? (
          <div className={e.live ? "relayReceipt mine" : "relayReceipt"}>
            {[
              e.live && "Nhắn khi đang chạy" + (e.sentTo ? " · tới @" + e.sentTo : ""),
              e.helper && "Trợ lý @" + e.helper.tag + " · do @" + e.helper.parent + " gọi",
              e.teamTurn && "Lượt " + e.teamTurn,
              !!e.to?.length && "Nhắn " + e.to.map(x => "@" + x.tag).join(", "),
            ].filter(Boolean).join(" · ")}
          </div>
        ) : e.type==="answer" && e.relayedFrom && (
          <div className="relayReceipt"><ArrowRight/> Hub đã chuyển lời của {e.relayedFrom} tới {e.alias}</div>
        )}
        {e.type === "answer" && e.tuning && (
          <details className="modelInfo">
            <summary>{e.reported || describe(e.source, e.tuning)}</summary>
            <div>Yêu cầu · {describe(e.source, e.tuning)}</div>
            <div>{e.reported ? "Nhà cung cấp báo · " + e.reported : "Nhà cung cấp không trả mã model cho lượt này."}</div>
          </details>
        )}
        <div className="bodyText">
          {isMe ? (
            <MentionText text={e.text} profiles={e.mentionLabels?.length ? e.mentionLabels : accounts}/>
          ) : e.type === "import" || e.type === "test" ? (
            e.text
          ) : (
            <Markdown
              remarkPlugins={[gfm]}
              rehypePlugins={[highlightMentions(e.mentionLabels?.length ? e.mentionLabels : accounts)]}
              components={{
                img: () => null,
                pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
                table: ({ children }) => <table tabIndex={0}>{children}</table>,
                a: ({ href, children }) =>
                  href?.startsWith("https://") ? (
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      {children}
                    </a>
                  ) : (
                    <span>{children}</span>
                  ),
              }}
            >
              {e.text}
            </Markdown>
          )}
        </div>
        {!!e.asks?.length && (
          <details className="modelInfo asks">
            <summary>{e.asks.length > 1 ? e.asks.length + " việc đã giao" : "Việc đã giao"}</summary>
            {e.asks.map((x, i) => <div key={i}><b>@{x.tag}</b>{x.tuning && Object.keys(x.tuning).length > 0 && " · " + describe("", x.tuning)}<p>{x.text}</p></div>)}
          </details>
        )}
        {e.type === "answer" && <TokenCount usage={e.usage} />}
        {e.missing > 0 && <small>Thiếu {e.missing} tệp</small>}
        {e.type === "request" && selected?.state === "pending" && (
          <div className="actions">
            <button
              className="btn"
              onClick={() =>
                act(async () => {
                  await call("reject");
                })
              }
            >
              Từ chối
            </button>
            <button
              className="btn primary"
              onClick={() => {
                setFlow([e.source]);
                setModes([]);
                edit(false);
                setInput(e.text);
                area.current?.focus();
              }}
            >
              Xem trước khi gửi
            </button>
          </div>
        )}
      </div>
    );
  };
  if (locked)
    return (
      <section className="lockbox">
        <img src="/hub.svg" alt="" />
        <h1>Mở phòng làm việc</h1>
        <p>
          Mở <strong>Open-Hub.vbs</strong> trong thư mục AI-Memory-Hub trên máy
          đã ghép để xác thực trình duyệt này.
        </p>
        <button className="btn" onClick={() => location.reload()}>
          Thử lại
        </button>
      </section>
    );
  const tasks =
    data?.tasks.filter((t) => fold(t.title).includes(fold(query))) || [];
  const goEvidence = (n: Item) => {
    pick(n.task);
    follow.current = false;
    lastTop.current = 0;
    setModal("");
    results([]);
    const target = n.ref || n.id;
    let count = 0;
    const t = setInterval(() => {
      const el = document.getElementById("ev-" + target);
      if (el) {
        el.scrollIntoView({ block: "center" });
        el.focus();
        el.classList.add("flash");
        setTimeout(() => el.classList.remove("flash"), 1800);
      }
      if (el || ++count > 25) clearInterval(t);
    }, 80);
  };
  const latest = data?.rows.filter((e) => e.type === "start").at(-1);
  const live = data?.running;
  const panes = usePanes();
  // A docked pane folds away and is remembered. A covering one just opens.
  const flip = (which: Side) =>
    panes[which].over
      ? setSide(which === "left" ? "history" : "notes")
      : toggle(which, !panes[which].open);
  const via = stale ? "Gõ @ để chọn tài khoản hoặc chọn lại các bước" : parsed.team
    ? teamWork ? stepLabel(0)+" lập kế hoạch · Bạn duyệt trước khi sửa" : stepLabel(0)+" điều phối · Làm song song, chỉ đọc"
    : parsed.dialogue
    ? parsed.roundTrip ? "Hub chuyển lời lại cho " +stepLabel(0)+" ở lượt 3" : "Hub chuyển câu hỏi và các lời đáp theo thứ tự"
    : parsed.auto
    ? stepLabel(0) + " chọn AI và chia việc"
    : parsed.direct && !write
    ? stepLabel(0) + (data?.target==="cloud" && !paidSelection ? " trả lời, tự gọi trợ lý khi cần" : " trả lời trực tiếp")
    : write && canEdit
    ? "Đang bật quyền ghi cho Codex"
    : activeFlow.map((_,i) => stepLabel(i)).join(" → ");
  const caption = crowd ? target ? "Gửi ngay cho @" + target.profile?.tag : "Gửi ngay cho @" + crowd[0]?.tag + " · gõ @ để chọn người khác"
    : (paidSelection ? "API tính phí · " : "") + via;
  // Small screens only show the line when it says something the buttons do not.
  const notable = !!crowd || paidSelection || stale || parsed.team || parsed.dialogue || parsed.auto || (write && canEdit);
  return (
    <div className={"studio " + side}
      style={{
        "--rail": panes.left.size + "px",
        "--inspector": panes.right.size + "px",
        gridTemplateColumns: [panes.left.open && "var(--rail)", "minmax(0, 1fr)", panes.right.open && "var(--inspector)"]
          .filter(Boolean).join(" "),
      } as CSSProperties}>
      {side && (
        <button
          aria-label="Ẩn thanh bên"
          className="shade"
          onClick={() => setSide("")}
        />
      )}
      <aside className="historyPanel" hidden={!panes.left.open && side !== "history"}>
        <div className="projectLine">
          <div className="projectPick">
          <Folder />
          <select
            aria-label="Chọn dự án"
            value={project}
            onChange={(e) =>
              e.target.value === "+" ? open("project") : change(e.target.value)
            }
          >
            {(data?.projects || [project]).map((p) => (
              <option value={p} key={p}>
                {p}
              </option>
            ))}
            <option value="+">＋ Tạo dự án</option>
          </select>
          <ChevronDown />
          </div>
          <button aria-label="Cài đặt dự án" title="Cài đặt dự án" onClick={() => open("bind")}>
            <FolderCog />
          </button>
        </div>
        <button
          className="btn primary newThread"
          onClick={() => {
            pick("");
            area.current?.focus();
          }}
        >
          <Plus />
          Cuộc trò chuyện mới
        </button>
        <div className="find">
          <Search />
          <input
            aria-label="Tìm cuộc trò chuyện"
            value={query}
            placeholder="Tìm hội thoại"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") open("search", query);
            }}
          />
          <button
            onClick={() => open("search", query)}
            aria-label="Tìm trong nội dung"
            title="Tìm trong nội dung"
          >
            <TextSearch />
          </button>
        </div>
        <div className="rowtitle">
          <span>Gần đây</span>
          <button onClick={() => open("import")} aria-label="Nhập hội thoại" title="Nhập hội thoại">
            <FileUp />
          </button>
        </div>
        <div className="threads">
          {tasks.map((t) => (
            <div className="threadRow" key={t.id}>
            <button
              className={task === t.id ? "chosen" : ""}
              title={t.title}
              onClick={() => pick(t.id)}
            >
              <MessageSquare />
              <span>
                <b>{t.title}</b>
                <em>
                  {labels[t.state === "remote" && t.needsApproval ? "consent" : t.state]} · {relative(t.at)}
                </em>
              </span>
            </button>
            <button className="threadMenu" aria-label={"Tùy chọn · " + t.title}
              title="Đổi tên hoặc xóa" onClick={()=>open("manage", "", t.id)}>
              <Ellipsis />
            </button>
            </div>
          ))}
          {!tasks.length && (
            <p>
              {query
                ? "Không có kết quả theo tên."
                : "Các cuộc trò chuyện sẽ xuất hiện ở đây."}
            </p>
          )}
        </div>
        <div className="sideActions">
          <button onClick={() => open("hybrid")}>
            <Cloud />
            Trung tâm Hybrid
          </button>
          <button onClick={() => open("hybrid", "files")}>
            <FolderSync />
            Đồng bộ tệp
          </button>
          <button aria-label="Nguồn & đồng bộ" onClick={() => open("sources")}>
            <Waypoints />
            Nguồn & đồng bộ
            {data?.sourceIssues ? (
              <small title="Nguồn cần kiểm tra">{data.sourceIssues} lỗi</small>
            ) : data?.importing ? (
              <small>Đang nhập</small>
            ) : null}
          </button>
          <button onClick={() => open("tree")}>
            <GitBranch />
            Cây kiến thức
          </button>
          <button onClick={() => open("sync")}>
            <Database />
            {data?.pending
              ? data.pending + " mục chờ gửi"
              : data?.queued
                ? data.queued + " phiên chờ nhập"
                : data?.online
                  ? "Đã đồng bộ"
                  : "Lưu trên máy"}
          </button>
        </div>
      </aside>
      <section className="room">
        <div className="roomhead">
          <button
            aria-label={panes.left.open ? "Thu gọn thanh trái" : "Mở lịch sử"}
            title={panes.left.open ? "Thu gọn thanh trái" : "Mở lịch sử"}
            aria-expanded={panes.left.open}
            className="leftToggle"
            onClick={() => flip("left")}
          >
            <PanelLeft />
          </button>
          {!panes.left.open && !panes.left.over && (
            <button
              aria-label="Cuộc trò chuyện mới"
              title="Cuộc trò chuyện mới"
              onClick={() => {
                pick("");
                area.current?.focus();
              }}
            >
              <Plus />
            </button>
          )}
          <div>
            <strong>{selected?.title || "Cuộc trò chuyện mới"}</strong>
            <span>
              {project}
              {hosted
                ? " · Finora Web"
                : data?.folder
                  ? " · Đã gắn thư mục"
                  : " · Chưa gắn thư mục"}
            </span>
          </div>
          {selected && (
            <button
              aria-label="Quản lý cuộc trò chuyện"
              onClick={() => open("options")}
            >
              <Ellipsis />
            </button>
          )}
          <button
            className="execTarget"
            aria-label={
              hosted ? targetLabel + " · Chọn nơi chạy" : "Chọn nơi chạy"
            }
            title={
              data?.target && !["local", "cloud"].includes(data.target)
                ? targetLabel + " · " + data.target.slice(0, 8)
                : "Chọn nơi chạy"
            }
            onClick={() => open("hybrid")}
          >
            <Cloud />
            <b>{targetLabel}</b>
            <ChevronDown />
          </button>
          <button
            className="rightToggle"
            aria-label={panes.right.open ? "Thu gọn thanh phải" : "Mở bộ nhớ"}
            title={panes.right.open ? "Thu gọn thanh phải" : "Mở bộ nhớ"}
            aria-expanded={panes.right.open}
            onClick={() => flip("right")}
          >
            <PanelRight />
          </button>
        </div>
        {data?.remoteRequests
          ?.filter((r) => r.id !== task)
          .map((r) => (
            <div key={r.id} className="warn">
              <ShieldCheck />
              Máy {r.from.slice(0, 8)} đang chờ duyệt · {r.project}
              <button
                onClick={() => {
                  if (project !== r.project) change(r.project);
                  pick(r.id);
                }}
              >
                Xem yêu cầu
              </button>
            </div>
          ))}
        {error && !modal && (
          <div className="warn" role="alert">
            {error}
            <button onClick={() => fail("")} aria-label="Ẩn lỗi">
              <X />
            </button>
          </div>
        )}
        {data?.issue && (
          <div className="warn">
            <CloudOff />
            {data.issue}
          </div>
        )}
        <div
          className="feed"
          ref={feed}
          onScroll={(e) => {
            const b = e.currentTarget;
            // New rows also fire this event. Only moving up means the reader left the end.
            if (b.scrollHeight - b.scrollTop - b.clientHeight < 100) follow.current = true;
            else if (b.scrollTop < lastTop.current) follow.current = false;
            lastTop.current = b.scrollTop;
          }}
        >
          {!task ? (
            <div className="welcome">
              <AgentNetwork />
              <h1>Hôm nay mình làm gì?</h1>
              {accounts.length ? <>
                <p>Gõ @ để chọn tài khoản. Thêm “chia việc” để tài khoản này điều phối các trợ lý khác.</p>
                <div className="presets accountPresets">
                  {activeAccounts.length>=2 && !tagged && <button className="used" onClick={()=>open("team")}><Workflow/>Làm việc nhóm</button>}
                  {activeAccounts.slice(0,3).map(p=><button key={p.id} title={p.name+" · "+title[p.agent]}
                    onClick={()=>{
                      setInput(v=>v.trim() && mentions(v,accounts).steps.length ? v.trimEnd()+" @"+decoratedTag(p)+" " : "@"+decoratedTag(p)+" "+v.trimStart());
                      suggestName(null);
                      requestAnimationFrame(()=>area.current?.focus());
                    }}>
                    <Mark id={p.agent}/><b>@<AgentName name={decoratedTag(p)}/></b>
                  </button>)}
                  {!activeAccounts.length && <button onClick={()=>open("hybrid","project")}>Bật tài khoản trong dự án</button>}
                </div>
              </> : <>
              <p>
                Giao một việc cho nhiều AI. Theo dõi từng bước và giữ lại những
                gì hữu ích cho lần sau.
              </p>
              <div className="presets">
                {[
                  ["codex", "antigravity"],
                  ["claudecode", "codex"],
                  ["codex"],
                ].map((f) => (
                  <button
                    key={f.join()}
                    className={flow.join() === f.join() ? "used" : ""}
                    onClick={() => {
                      setFlow(f);
                      setModes([]);
                      edit(false);
                      area.current?.focus();
                    }}
                  >
                    {f.map((id, i) => (
                      <span key={id}>
                        {i > 0 && <ArrowRight />}
                        <Mark id={id} />
                        {title[id]}
                      </span>
                    ))}
                  </button>
                ))}
              </div></>}
            </div>
          ) : (
            <div className="threadContent">
              {data?.rows.map(message)}
              {selected && data?.rows.length !== 0 &&
                !data?.rows.some((e) =>
                  ["user", "answer", "import", "request"].includes(e.type),
                ) && <p>Ghi chú nằm trong Bộ nhớ của dự án.</p>}
              {selected?.state === "remote" && (
                <div className="live" role="status">
                  <b>{selected.machine}</b>
                  {selected.needsApproval
                    ? " · Chờ duyệt. Mở Hub trên máy đích để duyệt hoặc dừng yêu cầu."
                    : selected.remoteStep
                      ? " · " + (title[selected.remoteAgent || ""] || "Agent") + " · " + selected.remoteStep
                      : " · Đang xử lý. Kết quả từng bước sẽ tự cập nhật."}
                </div>
              )}
              {selected?.state === "waiting" && (
                <div className="warn" role="status">
                  Đang chờ tín hiệu từ {selected.machine}. Hub sẽ tự kiểm tra lại và giữ nguyên lượt này.
                </div>
              )}
              {selected?.state === "review" && (
                <div className="warn">
                  Chưa nhận được kết quả cuối từ {selected.machine}. Kiểm tra máy đó trước khi đối soát.
                  {hosted && <button onClick={() => open("hybrid", "history")}>Hoạt động VPS</button>}
                  <button onClick={() => open("release")}>Đối soát</button>
                </div>
              )}
              {live && (
                <div className="live">
                  {live.crew ? <CrewPanel crew={live.crew} pick={live.canSay ? (tag) => {
                    const seat = seats.find(p => p.tag === tag);
                    setInput((seat ? "@" + decoratedTag(seat) : "@" + tag) + " " + (target ? input.slice(target.end).trimStart() : input.trimStart()));
                    area.current?.focus();
                  } : undefined} /> : <div className="flex">
                    <Mark id={live.source} />
                    <b>{live.speaker || title[live.source]}</b>
                    <span>{live.step}…</span>
                  </div>}
                  {live.approval && (
                    <div className="grant">
                      {live.from && (
                        <p>
                          Máy {live.from.slice(0, 8)} giao việc · {project}
                        </p>
                      )}
                      {live.approval.paths ? <div className="teamGrant">
                        <strong>{live.approval.folder} · bản {live.approval.revision?.slice(0,8)}</strong>
                        <div><AgentName name={live.approval.writer!}/> được sửa hoặc tạo các tệp sau</div>
                        <ul>{live.approval.paths.map(path=><li key={path}><code dir="ltr">{path}</code>
                          {live.approval?.parts && " · " + live.approval.parts.find(p=>p.paths.includes(path))?.alias}</li>)}</ul>
                        {live.approval.parts && <div>{live.approval.parts.length} phần chạy song song, mỗi tệp chỉ một phần được sửa. {live.approval.parts[0].alias} sửa chung nếu cần chỉnh lại.</div>}
                        <div>Hub chạy <code>node --test</code> trong môi trường cách ly, tắt mạng khi kiểm thử.
                          {live.approval.repair ? " Cho phép sửa lại khi kiểm thử lỗi hoặc bị phản biện, tổng cộng tối đa "+live.approval.turns+" lượt AI." : " Không tự thử lại."}</div>
                        <div>Chỉ lưu khi kiểm thử đạt và {live.approval.reviewers?.join(", ")} đồng ý. Quyền chỉ cho lượt này, chờ duyệt 5 phút.</div>
                      </div> : <p>
                        {!!live.approval.paid?.length && <strong>API có thể phát sinh phí · {live.approval.paid.join(", ")}. </strong>}
                        {!!live.approval.limit && <>Nhóm sẽ trao đổi tối đa {live.approval.limit} lượt, có thể mời lại cùng một tài khoản. </>}
                        {live.approval.write ? "Codex sẽ được sửa tệp. " : ""}
                        {live.approval.test
                          ? "Node Test sẽ chạy mã của dự án. "
                          : ""}
                        Chỉ duyệt nếu bạn tin cậy thư mục{" "}
                        <strong>{live.approval.folder}</strong>.
                      </p>}
                      <button
                        className="btn primary"
                        disabled={busy}
                        onClick={() =>
                          act(async () => {
                            await call("grant", {
                              id: live.approval?.id,
                              confirmed: true,
                            });
                          })
                        }
                      >
                        Duyệt và chạy
                      </button>
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() =>
                          act(async () => {
                            await call("stop");
                          })
                        }
                      >
                        Dừng
                      </button>
                    </div>
                  )}
                  {live.partial && <div><MentionText text={live.partial} profiles={accounts}/></div>}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="composer">
          {status && (
            <div role="status" className="workStatus">
              <Check />
              {status}
            </div>
          )}
          <div className="writer">
            {file && (
              <div className="fileChip">
                <button
                  onClick={() => filePicker.current?.click()}
                  aria-label="Đổi tệp đính kèm"
                >
                  <Paperclip />
                  <span>{file.name}</span>
                  <small>{(file.size / 1024).toFixed(1)} KB</small>
                </button>
                <button
                  aria-label="Bỏ tệp đính kèm"
                  onClick={() => attach(undefined)}
                >
                  <X />
                </button>
              </div>
            )}
            {mention && agents.length > 0 && (
              <div
                id="agentChoices"
                className="mentionMenu"
                role="listbox"
                aria-label="Gợi ý AI"
              >
                {agents.map(([key, name, detail], i) => (
                  <button
                    key={name}
                    id={"agentOption" + i}
                    role="option"
                    aria-selected={highlight === i}
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertAgent(name)}
                  >
                    <Mark id={key} />
                    <b>@<AgentName name={name}/></b>
                    <span>
                      {detail || (key === "test"
                        ? "Kiểm thử Node"
                        : key === "claudecode"
                          ? "Claude Code"
                          : key === "gemini" &&
                              data?.target === "local" &&
                              !data.gemini
                            ? "Cần khóa API"
                            : title[key])}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="tagEditor">
              <div className="tagBackdrop" ref={backdrop} aria-hidden="true">
                <MentionText text={input} profiles={crowd ? seats : accounts} draft/>{input.endsWith("\n")?"\u200b":""}
              </div>
            <textarea
              ref={area}
              onScroll={e=>{if(backdrop.current) backdrop.current.scrollTop=e.currentTarget.scrollTop;}}
              aria-autocomplete="list"
              aria-controls={agents.length ? "agentChoices" : undefined}
              aria-activedescendant={
                agents.length ? "agentOption" + highlight : undefined
              }
              onClick={(e) => lookup(e.currentTarget)}
              onBlur={() => suggestName(null)}
              aria-label="Tin nhắn"
              placeholder={
                crowd
                  ? "Nhắn cho nhóm đang làm việc…"
                  : task
                  ? "Nhắn tiếp hoặc gõ @ để giao việc…"
                  : "Gõ @ để gọi AI hoặc mô tả việc…"
              }
              value={input}
              rows={1}
              maxLength={24000}
              onChange={(e) => {
                setInput(e.target.value);
                lookup(e.currentTarget);
              }}
              onKeyDown={(e) => {
                if (agents.length && !e.nativeEvent.isComposing) {
                  if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                    e.preventDefault();
                    const n =
                      (highlight +
                        (e.key === "ArrowDown" ? 1 : -1) +
                        agents.length) %
                      agents.length;
                    focusName(n);
                    document
                      .getElementById("agentOption" + n)
                      ?.scrollIntoView({ block: "nearest" });
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    suggestName(null);
                    return;
                  }
                  if (
                    ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") &&
                    agents[highlight]
                  ) {
                    e.preventDefault();
                    insertAgent(agents[highlight][1]);
                    return;
                  }
                  if (
                    ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
                  )
                    suggestName(null);
                }
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  input.trim() &&
                  !busy &&
                  (!live || crowd)
                ) {
                  e.preventDefault();
                  void submit();
                }
              }}
            />
            </div>
            {detected.namedGroup && (
              <div className="exchangeMode">
                <select aria-label="Cách trao đổi" value={parsed.team?"team":parsed.roundTrip?"roundtrip":parsed.dialogue?"dialogue":"tasks"}
                  onChange={e=>{setExchange({group,mode:e.target.value});edit(false);}}>
                  {detected.canTeam && <option value="team">Làm việc nhóm</option>}
                  <option value="tasks">Giao từng việc</option>
                  <option value="dialogue">Trao đổi chung</option>
                  {detected.canReturn && <option value="roundtrip">Trao đổi hai chiều · 3 lượt</option>}
                </select>
                {parsed.team ? <select aria-label="Giới hạn lượt nhóm" value={Math.max(limit,activeFlow.length+1)} onChange={e=>setLimit(Number(e.target.value))}>
                  {[...new Set([3,4,5,6,8,10,12,16,Math.max(limit,activeFlow.length+1)])].sort((a,b)=>a-b).filter(n=>n>activeFlow.length).map(n=><option key={n} value={n}>Tối đa {n} lượt</option>)}
                </select> : <span title={activeFlow.map((_,i)=>stepLabel(i)).join(" → ")}>
                  {activeFlow.map((_,i)=>stepLabel(i)).join(" → ")}
                </span>}
                {parsed.team && (activeFlow.includes("codex") ?
                  <label className="teamWrite"><input type="checkbox" checked={teamWork} onChange={e=>setTeamWork(e.target.checked)}/>
                    Tự phân công, sửa và kiểm thử</label>
                  : <small>Thêm Codex để sửa và kiểm thử</small>)}
              </div>
            )}
            <div className="bar">
              <div className="barTools">
              <input
                type="file"
                hidden
                ref={filePicker}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void read(f);
                  e.target.value = "";
                }}
              />
              <button
                aria-label="Đính kèm văn bản"
                title="Đính kèm văn bản"
                onClick={() => filePicker.current?.click()}
              >
                <Paperclip />
              </button>
              <button
                className="flow"
                onClick={() => open("flow")}
                aria-label={
                  hosted
                    ? flowLabel + " · Chọn AI và quy trình"
                    : "Chọn AI và quy trình"
                }
              >
                {activeFlow.slice(0, 4).map((v, i) => (
                  <Mark id={v} key={i} />
                ))}
                <span title={flowLabel}>{flowLabel}</span>
                <ChevronDown />
              </button>
              <button
                className={context ? "context enabled" : "context"}
                aria-label={
                  hosted ? contextLabel + " · Xem ngữ cảnh" : "Xem ngữ cảnh"
                }
                title="Xem ngữ cảnh"
                onClick={() =>
                  act(async () => {
                    open("context");
                    results(await call("context", { text: input }));
                  })
                }
              >
                <BookOpen />
                <span>{contextLabel}</span>
              </button>
              <button className="modelTrigger" aria-label="Model và suy luận" title="Model và suy luận"
                disabled={!data} onClick={()=>open("models", activeFlow[0])}>
                <SlidersHorizontal />
              </button>
              {task && !tagged && !live && activeAccounts.length>1 &&
                <button className="teamQuick" onClick={()=>open("team")}
                  aria-label={previousTeam?"Tiếp tục cùng nhóm":"Làm việc nhóm"}
                  title={previousTeam?"Tiếp tục cùng nhóm":"Làm việc nhóm"}>
                  <Workflow/><span>{previousTeam?"Tiếp tục nhóm":"Nhóm"}</span>
                </button>}
              </div>
              <span className={notable ? "caption notable" : "caption"} title={caption}>{caption}</span>
              <div className="sends">
              {crowd && <button className="send" aria-label="Gửi cho nhóm đang chạy"
                disabled={!input.trim() || busy} onClick={() => void interject()}><ArrowUp /></button>}
              {live ? (
                <button
                  className={crowd ? "send halt" : "send"}
                  aria-label="Dừng chạy"
                  onClick={() =>
                    act(async () => {
                      await call("stop");
                    })
                  }
                >
                  <Square />
                </button>
              ) : (
                <button
                  className="send"
                  aria-label="Gửi"
                  disabled={!input.trim() || busy || !data || held}
                  onClick={() => void submit()}
                >
                  <ArrowUp />
                </button>
              )}
              </div>
            </div>
          </div>
        </div>
      </section>
      {panes.left.open && <Divider side="left" pane={panes.left} close={() => toggle("left", false)} />}
      {(panes.right.open || side === "notes") && (
        <Divider side="right" pane={panes.right}
          close={() => (panes.right.over ? setSide("") : toggle("right", false))} />
      )}
      <aside className="memoryPanel" hidden={!panes.right.open && side !== "notes"}>
        <div className="workTabs">
          {[
            ["memory", "Bộ nhớ"],
            ["log", "Hoạt động"],
            ["quota", "Hạn mức"],
          ].map(([key, label]) => (
            <button
              key={key}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="scrollArea">
          {tab === "quota" ? (
            !data ? (
              <p>Đang xác định nơi chạy…</p>
            ) : data.target && !["local", "cloud"].includes(data.target) ? (
              <>
                <div className="rowtitle">Hạn mức trên máy từ xa</div>
                <p>
                  Để xem hạn mức của tài khoản đang chạy dự án này, mở thẻ Hạn
                  mức trên máy đích.
                </p>
                <button
                  className="btn"
                  onClick={() => open("hybrid", "devices")}
                >
                  Xem thiết bị
                </button>
              </>
            ) : (
              <Quota
                key={project + data?.target + JSON.stringify(accounts)}
                cloud={data?.target === "cloud"}
                request={(action, args) =>
                  data?.target === "cloud"
                    ? rpc("hybrid", { project, action: "cloudQuotas", ...args })
                    : rpc("settings", { action, ...args })
                }
                manage={() =>
                  data?.target === "cloud"
                    ? open("hybrid", "accounts")
                    : open("sources", "tools")
                }
              />
            )
          ) : tab === "memory" ? (
            <>
              <div className="rowtitle">
                Tiến độ{" "}
                {selected && (
                  <button
                    aria-label="Sửa tiến độ"
                    onClick={() => open("checkpoint", selected.progress || "")}
                  >
                    <PenLine />
                  </button>
                )}
              </div>
              <div className="progressText">
                {selected?.progress ||
                  "Sau mỗi lượt hoàn thành, Hub sẽ lưu tiến độ để bạn có thể tiếp tục trên máy khác."}
              </div>
              <button
                className="treeLink"
                aria-label="Mở cây kiến thức"
                onClick={() => open("tree")}
              >
                <GitBranch />
                Cây kiến thức
                <ChevronRight />
              </button>
              <div className="rowtitle">
                {project === "Cá nhân"
                  ? "Kiến thức cá nhân"
                  : "Kiến thức dự án"}
                <button
                  aria-label="Thêm kiến thức"
                  onClick={() => open("note")}
                >
                  <Plus />
                </button>
              </div>
              {data?.notes.length ? (
                ["candidate", ...tags, "archive"].map((k) => {
                  const nodes = data.notes.filter((n) =>
                    k === "candidate"
                      ? n.status === "candidate"
                      : k === "archive"
                        ? ["rejected", "retired"].includes(n.status)
                        : n.status === "accepted" && n.tag === k,
                  );
                  if (!nodes.length) return null;
                  return (
                    <details className="branch" key={k} open={k !== "archive"}>
                      <summary>
                        <ChevronRight />
                        {k === "candidate"
                          ? "Chờ duyệt"
                          : k === "archive"
                            ? "Ngừng sử dụng"
                            : k}{" "}
                        · {nodes.length}
                      </summary>
                      {nodes.map((n) => (
                        <div key={n.id} className="lesson">
                          <span>{n.text}</span>
                          <div>
                            {n.status === "accepted" && (
                              <button
                                aria-label="Ghi nhận hữu ích"
                                onClick={() =>
                                  act(async () => {
                                    await call("feedback", {
                                      task: n.task,
                                      ref: n.id,
                                      vote: 1,
                                    });
                                    show("Đã ghi nhận phản hồi");
                                  })
                                }
                              >
                                Hữu ích{n.feedback ? " · " + n.feedback : ""}
                              </button>
                            )}
                            {n.ref && (
                              <button onClick={() => goEvidence(n)}>
                                Xem nguồn
                              </button>
                            )}
                            {n.status === "candidate" && (
                              <button
                                onClick={() =>
                                  act(async () => {
                                    await call("review", {
                                      task: n.task,
                                      ref: n.id,
                                      status: "accepted",
                                    });
                                  })
                                }
                              >
                                Duyệt
                              </button>
                            )}
                            {k !== "archive" && (
                              <button
                                onClick={() =>
                                  act(async () => {
                                    await call("review", {
                                      task: n.task,
                                      ref: n.id,
                                      status:
                                        n.status === "candidate"
                                          ? "rejected"
                                          : "retired",
                                    });
                                  })
                                }
                              >
                                {n.status === "candidate"
                                  ? "Bỏ qua"
                                  : "Ngừng dùng"}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </details>
                  );
                })
              ) : (
                <div className="explain">
                  <Lightbulb />
                  <p>Ghim quyết định, bài học và cách làm cần tránh vào đây.</p>
                  <button onClick={() => open("note")}>Thêm ghi chú</button>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="rowtitle">Dòng thời gian</div>
              {!data?.rows.length && (
                <p>Hoạt động của các AI sẽ xuất hiện khi bạn giao việc.</p>
              )}
              {data?.rows
                .filter((e) =>
                  [
                    "step",
                    "start",
                    "finish",
                    "test",
                    "artifact",
                    "plan",
                    "answer",
                    "conflict",
                  ].includes(e.type),
                )
                .reverse()
                .map((e) => (
                  <div key={e.id} className="timeline">
                    <em>
                      {new Date(e.at).toLocaleTimeString("vi-VN")} ·{" "}
                      {title[e.source] || "Hub"}
                    </em>
                    {e.type === "answer"
                      ? "Đã trả lời"
                      : e.type === "test"
                        ? e.ok
                          ? "Kiểm thử đạt"
                          : "Chưa xác minh"
                        : e.text}
                    {e.usage && (
                      <em>
                        {e.usage.input} vào · {e.usage.output} ra
                      </em>
                    )}
                  </div>
                ))}
              {latest?.context && (
                <details>
                  <summary>
                    Đã gửi {latest.context.length} mục tham khảo
                  </summary>
                  {latest.context.map((e, i) => (
                    <p key={i}>{e.text}</p>
                  ))}
                </details>
              )}
            </>
          )}
        </div>
        <button className="syncFoot" onClick={() => open("sync")}>
          {data?.online ? <Cloud /> : <CloudOff />}
          <span>
            {data?.online ? "Oracle Cloud" : "Chưa nối VPS"}
            <em>
              {data?.pending
                ? data.pending + " mục chờ gửi"
                : data?.queued
                  ? data.queued + " phiên chờ nhập"
                  : data?.last
                    ? "Đồng bộ " + relative(data.last).toLowerCase()
                    : "Chờ đồng bộ"}
            </em>
          </span>
          <ChevronRight />
        </button>
      </aside>
      {modal && (
        <Modal name={panels[modal]} close={close}>
          {modal === "models" && <ModelPanel models={data?.models || {}} initial={content} auto={data?.autoModel !== false}
            project={project} busy={busy} save={(models, previous, auto)=>act(async()=>{
              await call("models", {task:"",models,previous,auto});
              close();
              show("Đã lưu cấu hình AI cho dự án.");
            })} />}
          {modal === "manage" && (managed ? <>
            <p className="chatName">{managed.title}</p>
            <button className="btn" onClick={()=>open("rename",managed.title,ref)}><PenLine />Đổi tên</button>
            <button className="btn danger" onClick={()=>open("delete","",ref)}><Trash2 />Xóa cuộc trò chuyện</button>
          </> : <p>Cuộc trò chuyện đã bị xóa ở phiên khác.</p>)}
          {modal === "hybrid" && (
            <Hybrid
              project={project}
              notes={data?.notes || []}
              initial={content}
              api={(action, args = {}) =>
                rpc("hybrid", { project, ...args, action })
              }
              done={() => void refresh()}
              open={open}
            />
          )}
          {modal === "sources" &&
            (hosted ? (
              <div className="webSources">
                <p>
                  Hub tự lưu và đồng bộ hội thoại trong dự án{" "}
                  <strong>{project}</strong> giữa các thiết bị đăng nhập cùng
                  tài khoản.
                </p>
                <button className="btn" onClick={() => open("import")}>
                  <FileUp />
                  <span>
                    Nhập hội thoại<em>Chọn bản xuất JSON hoặc JSONL.</em>
                  </span>
                  <ChevronRight />
                </button>
                <button
                  className="btn"
                  onClick={() => open("hybrid", "accounts")}
                >
                  <Cloud />
                  <span>
                    Tài khoản AI<em>Kết nối các trợ lý chạy trên VPS.</em>
                  </span>
                  <ChevronRight />
                </button>
                <button
                  className="btn"
                  onClick={() => open("hybrid", "devices")}
                >
                  <FolderCog />
                  <span>
                    Kết nối Windows
                    <em>Ghép máy để chọn nguồn tự động đồng bộ.</em>
                  </span>
                  <ChevronRight />
                </button>
              </div>
            ) : (
              <Sources
                initial={content === "tools" ? "tools" : ""}
                api={(op, args) => call(op, { task: "", ...args })}
                project={project}
                folder={data?.folder || ""}
                open={open}
                jump={goEvidence}
              />
            ))}
          {modal === "tree" && (
            <Knowledge
              api={(op, args) => call(op, { task: "", ...args })}
              project={project}
              open={open}
              jump={goEvidence}
            />
          )}

          {modal === "options" && (
            <>
              <button
                className="btn"
                onClick={() => open("rename", selected?.title)}
              >
                <PenLine />
                Đổi tên
              </button>
              <button
                className="btn"
                onClick={() => open("checkpoint", selected?.progress)}
              >
                <Save />
                Sửa tiến độ
              </button>
              <button className="btn danger" onClick={() => open("delete")}>
                <Trash2 />
                Xóa cuộc trò chuyện
              </button>
            </>
          )}
          {modal === "team" && <>
            <p>Chọn 2–4 tài khoản. Người đầu tiên chia việc, chọn model và chốt kết quả. Mọi người làm song song, hỏi nhau trực tiếp và gọi thêm trợ lý khi cần. Bạn nhắn được cho từng người trong lúc họ làm.</p>
            <div className="teamPick">
              {activeAccounts.map(p=>{
                const index=members.indexOf(p.id);
                return <button key={p.id} aria-pressed={index>=0} disabled={index<0 && members.length>=4}
                  onClick={()=>chooseMembers(index<0 ? [...members,p.id] : members.filter(id=>id!==p.id))}>
                  <Mark id={p.agent}/>
                  <span><strong>@<AgentName name={decoratedTag(p)}/></strong><small>{title[p.agent]} {p.model} {p.method==="api" && "· API tính phí"}</small></span>
                  {index>=0 && <b>{index===0?"Trưởng nhóm":"#"+(index+1)}</b>}
                </button>;
              })}
            </div>
            <p>Mặc định chỉ thảo luận. Nếu nhóm có Codex, bạn có thể bật sửa và kiểm thử trong ô chat. Mỗi lượt dùng hạn mức của người trả lời.</p>
            <button className="btn primary" disabled={members.length<2} onClick={applyGroup}>Đưa nhóm vào ô chat</button>
          </>}
          {modal === "flow" && (
            <>
              <button className="btn" onClick={()=>open("models",activeFlow[0])}>
                <SlidersHorizontal />Model và suy luận
              </button>
              {!tagged && activeAccounts.length>=2 && <button className="btn" onClick={()=>open("team")}><Workflow/>Làm việc nhóm</button>}
              <div className="flowIntro">
                <strong>
                  {tagged
                    ? "Đang dùng tên trong tin nhắn"
                    : "Giao việc ngay trong chat"}
                </strong>
                <p>
                  {parsed.team
                    ? "Nhóm có thể thảo luận hoặc tự phân công. Bật sửa và kiểm thử trong ô chat để trưởng nhóm đề xuất tệp cần sửa. Bạn duyệt trước khi nhóm thực hiện."
                    : parsed.dialogue
                    ? "Mọi người nhận nguyên câu hỏi. Hub chuyển lời đáp cho người tiếp theo. Chế độ này chỉ đọc. Chọn trao đổi hai chiều ở ô chat để người đầu tiên nhận phản hồi và kết luận."
                    : parsed.auto
                    ? "AI được gọi sẽ chia việc cho các AI khả dụng. Mỗi bước có thể nhận nội dung, tệp và ngữ cảnh. Hub hỏi lại trước khi ghi tệp hoặc chạy kiểm thử."
                    : parsed.direct
                      ? "Một AI trả lời trực tiếp. Thêm “chia việc” nếu bạn muốn AI lập kế hoạch và giao việc."
                    : tagged
                      ? "Đổi tên hoặc thứ tự @ ngay trong ô chat."
                      : activeAccounts.length
                        ? "Gõ @" + activeAccounts[0].tag + " chia việc để tài khoản này điều phối. Hoặc gọi nhiều tên theo thứ tự, tối đa 4 bước."
                        : "Gõ @ để chọn AI hoặc chọn từng bước bên dưới."}
                </p>
              </div>
              {tagged &&
                parsed.steps.map((s, i) => (
                  <div className="tagStep" key={i}>
                    <Mark id={s.source} />
                    <b>{stepLabel(i)}</b>
                    <span>
                      {parsed.team ? i===0 ? "Trưởng nhóm" : "Thành viên" : parsed.dialogue
                        ? i===0 ? "Mở lời" : parsed.roundTrip && i===2 ? "Kết luận" : "Phản hồi"
                        : parsed.auto
                        ? "Tự phân công"
                        : s.source === "test"
                          ? "Kiểm thử"
                          : s.mode === "do"
                            ? "Thực hiện"
                            : "Phản biện"}
                    </span>
                  </div>
                ))}
              {!tagged &&
                flow.map((id, i) => (
                  <div key={i} className="flowStep">
                    <div className="flex">
                      <b>{i + 1}</b>
                      <Mark id={activeFlow[i]} />
                      <select
                        aria-label={"Bước " + (i + 1)}
                        value={id}
                        onChange={(e) => {
                          const a = [...flow];
                          a[i] = e.target.value;
                          setFlow(a);
                          edit(false);
                        }}
                      >
                        {activeAccounts.length>0 && <optgroup label="Tài khoản trong dự án">
                          {activeAccounts.map(p=><option key={p.id} value={p.id}>@{decoratedTag(p)} · {title[p.agent]} {p.model} {p.method==="api"?"· API tính phí":""}</option>)}
                        </optgroup>}
                        {!flowAccounts[i] && !available(id) && <option disabled value={id}>Chọn lại tài khoản</option>}
                        {options.filter(available).map((k) => (
                          <option key={k} value={k}>
                            {title[k]}
                            {accounts.length>0 && k!=="test" ? " · chính" : k === "gemini" && !data?.gemini
                              ? " · cần API key"
                              : ""}
                          </option>
                        ))}
                      </select>
                      <button
                        disabled={flow.length === 1}
                        className="icon"
                        aria-label={"Xóa bước " + (i + 1)}
                        onClick={() => {
                          setFlow(flow.filter((_, n) => n !== i));
                          setModes(modes.filter((_, n) => n !== i));
                          edit(false);
                        }}
                      >
                        <X />
                      </button>
                    </div>
                    {i > 0 && id !== "test" && (
                      <select
                        aria-label={"Vai trò bước " + (i + 1)}
                        value={modes[i] || "review"}
                        onChange={(e) => {
                          const m = [...modes];
                          m[i] = e.target.value;
                          setModes(m);
                          edit(false);
                          autoRepair(false);
                        }}
                      >
                        <option value="review">Phản biện bước trước</option>
                        <option value="do">Thực hiện tiếp yêu cầu</option>
                      </select>
                    )}
                  </div>
                ))}
              {!tagged && flow.length < 4 && (
                <button
                  className="btn"
                  onClick={() =>
                    setFlow([
                      ...flow,
                      activeAccounts.find(p=>!flow.includes(p.id))?.id || activeAccounts[0]?.id || (flow.at(-1) === "codex" ? "antigravity" : "codex"),
                    ])
                  }
                >
                  <Plus />
                  Thêm bước
                </button>
              )}
              {canEdit && (
                <label className="tick">
                  <input
                    type="checkbox"
                    checked={write}
                    onChange={(e) => edit(e.target.checked)}
                  />
                  Cho Codex sửa tệp trong dự án
                </label>
              )}
              {data?.target === "local" &&
                write &&
                canEdit &&
                activeFlow.includes("test") && (
                  <label className="tick">
                    <input
                      type="checkbox"
                      checked={repair}
                      onChange={(e) => autoRepair(e.target.checked)}
                    />
                    Nếu có ca kiểm thử lỗi, cho Codex sửa và kiểm thử lại tối đa
                    2 vòng
                  </label>
                )}
              <button className="btn primary" onClick={close}>
                Xong
              </button>
            </>
          )}
          {modal === "context" && (
            <>
              <label className="tick">
                <input
                  type="checkbox"
                  checked={context}
                  onChange={(e) => useMemory(e.target.checked)}
                />
                Gửi ngữ cảnh cho các AI đã chọn
              </label>
              {!context ? (
                <p>
                  Chỉ gửi yêu cầu hiện tại, tệp kèm và kết quả các bước trong
                  lượt này.
                </p>
              ) : matches.length ? (
                matches.map((n, i) => (
                  <p key={i}>
                    <strong>{title[n.source] || n.source}</strong>
                    <br />
                    {n.text}
                  </p>
                ))
              ) : (
                <p>Chưa có dữ liệu liên quan.</p>
              )}
              <button className="btn primary" onClick={close}>
                Xong
              </button>
            </>
          )}
          {modal === "search" && (
            <>
              <input
                aria-label="Từ khóa"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
              <button
                className="btn primary"
                disabled={!content.trim()}
                onClick={() =>
                  act(async () => {
                    const items = await call("search", {
                      text: content,
                      query: content,
                    });
                    results(items);
                    if (!items.length) fail("Không có nội dung phù hợp.");
                  })
                }
              >
                Tìm kiếm
              </button>
              {matches.map((n) => (
                <button
                  className="match"
                  key={n.id}
                  onClick={() => goEvidence(n)}
                >
                  {n.text}
                </button>
              ))}
            </>
          )}
          {modal === "sync" && (
            <>
              <p>
                {hosted ? "Finora Web" : "Máy " + data?.device} ·{" "}
                {data?.pending} mục chưa gửi
              </p>
              {!!data?.queued && (
                <p role="status">
                  Còn {data.queued} phiên từ ứng dụng chờ nhập trên máy. Hub thử
                  lại mỗi 45 giây. Nếu số này không giảm, kiểm tra thư mục và
                  quyền nhận hội thoại trong cài đặt dự án.
                </p>
              )}
              {data?.issue && <p role="status">{data.issue}</p>}
              <p>
                {data?.last
                  ? "Lần cuối · " + time(data.last)
                  : "Chưa có lần đồng bộ thành công."}
              </p>
              <p>
                {hosted
                  ? "VPS xử lý hội thoại, tệp và ngữ cảnh bạn chọn. Nhật ký được mã hóa khi lưu trên VPS. Kho ghi chú riêng giữ cơ chế mã hóa trong trình duyệt."
                  : "Nội dung được mã hóa tại Windows. Bản sao cục bộ lưu trong thư mục AI-Memory-Hub của tài khoản Windows."}
              </p>
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    const result = await call("sync");
                    close();
                    show(
                      result.queued
                        ? "Còn " + result.queued + " phiên chờ nhập"
                        : result.pending
                          ? "Còn mục chờ gửi"
                          : "Đồng bộ thành công",
                    );
                  })
                }
              >
                <RefreshCw />
                Đồng bộ ngay
              </button>
              <button
                className="btn primary"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await call("backup");
                    close();
                    show(
                      hosted
                        ? "Đã sao lưu trên VPS"
                        : "Đã sao lưu trên Windows",
                    );
                  })
                }
              >
                Sao lưu ngay
              </button>
            </>
          )}
          {modal === "approve" && (
            <>
              <p>
                {data?.target === "cloud"
                  ? "Oracle VPS · " + project
                  : data?.target && data.target !== "local"
                    ? "Máy đích " +
                      data.target.slice(0, 8) +
                      " · Cần duyệt lần nữa trên máy đó trước khi thực thi."
                    : data?.folder || "Chưa chọn thư mục trong Cài đặt dự án."}
              </p>
              <p>{activeFlow.map((_,i) => stepLabel(i)).join(" → ")}</p>
              {write && (
                <p>
                  {data?.target === "local" &&
                  repair &&
                  activeFlow.includes("test")
                    ? "Cho phép tối đa 2 vòng sửa và kiểm thử lại. "
                    : ""}
                  {data?.target === "cloud"
                    ? "Codex được sửa bản sao trên VPS. Bạn cần xem lại trước khi áp dụng xuống máy."
                    : "Codex có thể thay đổi tệp. Tệp kết quả trong hub-output được gửi lên VPS sau mã hóa."}
                </p>
              )}
              {activeFlow.includes("test") && (
                <p>
                  {data?.target === "cloud"
                    ? "Chạy Node Test trong môi trường riêng trên VPS, không có mạng."
                    : "Node Test chạy bằng tài khoản Windows của bạn."}{" "}
                  Chỉ tiếp tục với mã tin cậy.
                </p>
              )}
              <button
                className="btn primary"
                disabled={
                  (!data?.folder &&
                    (!data?.target || data?.target === "local")) ||
                  busy
                }
                onClick={() => void submit(true)}
              >
                Duyệt và chạy
              </button>
            </>
          )}
          {modal === "bind" && (
            <>
              <label>
                Bí danh tài khoản
                <input
                  value={alias}
                  onChange={(e) => identify(e.target.value)}
                />
              </label>
              <label>
                Thư mục dự án trên máy này
                <input
                  placeholder="D:\Projects\MyProject"
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                />
              </label>
              <div className="pickFolderActions">
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => void pickFolder()}
                >
                  <FolderOpen />
                  {picking ? "Mở lại hộp chọn" : "Chọn thư mục"}
                </button>
                {folder && (
                  <button
                    className="btn"
                    onClick={() => {
                      setFolder("");
                      allow(false);
                    }}
                  >
                    Bỏ liên kết
                  </button>
                )}
              </div>
              {picking && (
                <p role="status">
                  Hộp chọn thư mục đang mở trên Windows. Bạn cũng có thể dán
                  đường dẫn vào ô phía trên.
                </p>
              )}
              <p>
                Chỉ chọn mã nguồn tin cậy. Để trống để làm việc trong thư mục
                riêng. Bí danh dùng để phân loại, không chuyển tài khoản AI.
              </p>
              <label className="tick">
                <input
                  type="checkbox"
                  checked={capture}
                  onChange={(e) => allow(e.target.checked)}
                />
                Nhận hội thoại qua hook của nguồn đã bật nhập toàn bộ
              </label>
              {capture && (
                <p>
                  Sau khi lưu, mở Nguồn & đồng bộ → Kết nối AI để cài MCP và
                  hook, rồi duyệt trong ứng dụng.
                </p>
              )}
            </>
          )}
          {modal === "import" && (
            <>
              <label>
                Nguồn
                <select
                  value={source}
                  disabled={!!preview}
                  onChange={(e) => provider(e.target.value)}
                >
                  {[
                    "openai",
                    "claude",
                    "gemini",
                    "codex",
                    "claudecode",
                    "antigravity",
                  ].map((id) => (
                    <option key={id} value={id}>
                      {title[id]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Bí danh tài khoản
                <input
                  disabled={!!preview}
                  value={alias}
                  onChange={(e) => identify(e.target.value)}
                />
              </label>
              <p>
                Chọn tệp JSON hoặc JSONL đã giải nén, tối đa 12 MB. Chỉ nhập văn
                bản. Kiểm tra dữ liệu nhạy cảm trước khi gửi.
              </p>
              {!preview ? (
                <>
                  <div
                    className="uploadBox"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files[0];
                      if (f) void read(f, true);
                    }}
                  >
                    <label>
                      <FileUp />
                      <span>
                        <b>{upload?.name || "Chọn bản xuất"}</b>
                        <em>
                          {upload
                            ? (upload.size / 1024).toFixed(1) +
                              " KB · Bấm để đổi tệp"
                            : "Hoặc kéo thả JSON, JSONL vào đây"}
                        </em>
                      </span>
                      <input
                        aria-label="Chọn bản xuất"
                        type="file"
                        accept=".json,.jsonl"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void read(f, true);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {upload && (
                      <button
                        aria-label="Bỏ bản xuất"
                        onClick={() => {
                          setUpload(undefined);
                          fileText("");
                        }}
                      >
                        <X />
                      </button>
                    )}
                  </div>
                  <button
                    className="btn primary"
                    disabled={busy || !raw}
                    onClick={() =>
                      act(async () =>
                        see(await call("preview", { alias, source, raw })),
                      )
                    }
                  >
                    Xem trước
                  </button>
                </>
              ) : (
                <>
                  <p>
                    {preview.threads} cuộc trò chuyện · {preview.total} tin ·{" "}
                    {preview.duplicates} đã có hoặc đã xóa · {preview.missing}{" "}
                    tệp thiếu · {preview.skipped} mục bỏ qua ·{" "}
                    {preview.branches} nhánh phụ
                  </p>
                  <blockquote>{preview.example}</blockquote>
                  <button
                    className="btn"
                    onClick={() =>
                      act(async () => {
                        await call("discard", { key: preview.key });
                        see(undefined);
                      })
                    }
                  >
                    Đổi bản xuất
                  </button>
                </>
              )}
            </>
          )}
          {modal === "note" && (
            <select
              aria-label="Phân loại"
              value={tag}
              onChange={(e) => category(e.target.value)}
            >
              {tags.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          )}
          {["project", "rename", "note", "checkpoint"].includes(modal) && (
            <textarea
              aria-label="Nội dung"
              maxLength={modal === "rename" ? 100 : undefined}
              rows={modal === "checkpoint" ? 8 : 3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={modal === "project" ? "Tên dự án" : "Nhập nội dung…"}
            />
          )}
          {modal === "delete" && (
            <p className="chatName">
              <strong>{(ref ? managed : selected)?.title}</strong><br />
              Toàn bộ tin nhắn, ghi chú và tệp gắn với cuộc trò chuyện này sẽ bị
              xóa trên các máy sau lần đồng bộ tiếp theo. Không thể hoàn tác.
              Bản sao lưu cũ còn được giữ tối đa 30 bản.
            </p>
          )}
          {modal === "release" && (
            <p>
              Chỉ gỡ khóa khi lượt trước đã dừng. Việc này không lấy lại câu trả lời.
              Sau đó bạn có thể chọn “Soạn lại yêu cầu” và kiểm tra trước khi gửi.
            </p>
          )}
          {error && (
            <div className="warn" role="alert">
              {error}
            </div>
          )}
          {([
            "project",
            "rename",
            "bind",
            "note",
            "checkpoint",
            "release",
            "delete",
          ].includes(modal) ||
            (modal === "import" && preview)) && (
            <button
              className={
                "btn primary " + (modal === "delete" ? "destructive" : "")
              }
              disabled={busy || (modal === "rename" && !content.trim()) ||
                (!!ref && ["rename","delete"].includes(modal) && !managed)}
              onClick={() => void save()}
            >
              {modal === "delete"
                ? "Xác nhận xóa"
                : modal === "release"
                  ? "Đã kiểm tra, gỡ khóa"
                  : modal === "import"
                    ? "Xác nhận nhập"
                    : "Lưu"}
            </button>
          )}
        </Modal>
      )}
    </div>
  );
}
