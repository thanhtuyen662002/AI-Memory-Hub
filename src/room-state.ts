// The open project and conversation, kept in step with the Hub.
import { useCallback, useEffect, useRef, useState } from "react";
import { currentProject, hosted, rememberProject } from "./transport";
import { draft as handed, problem, rpc, token, type Call, type Row, type View } from "./hub";

export type Attachment = {id:string;name:string;size:number;preview?:string;localPhoto?:boolean};
export type Upload = { name: string; text: string; size: number; refs?:Attachment[] };
type File=Upload;
export type Draft = { text: string; file?: File; people?: string[] };
// A note that is still being written.
export type Jot = { text: string; always: boolean };
// A message on its way. It stays on screen until the Hub has stored it.
export type Sent = {
  id: string;
  task: string;
  project: string;
  text: string;
  file?: File;
  at: number;
  people: string[];
  fresh: boolean;
  target?: string;
  selected?: string;
  paid?: boolean;
  // For the AIs that are at work: all of them, or only the one with this tag.
  say?: string | true;
  problem?: string;
};
// Drafts by project and conversation. Notes by project and note, a new one without.
type Kept = { drafts: Record<string, Draft>; jots: Record<string, Jot | undefined>; outbox: Sent[] };
const blank: Draft = { text: "" };
const nothing = (): Kept => ({ drafts: {}, jots: {}, outbox: [] });
// Kept outside the page, so a lock loses no text.
let kept = nothing(),
  // Whose it is. Not known before the room is open.
  owner: string | undefined;
// A reload loses none either. That copy lives in this tab only, and only on a
// remembered device: there transport keeps the open project beside it.
const slot = "finora-drafts";
const lasting = () => !hosted || sessionStorage.getItem("finora-project") !== null;
function store() {
  if (owner === undefined) return;
  const { drafts, jots, outbox } = kept,
    some = outbox.length || Object.values(jots).some((j) => j?.text) || Object.values(drafts).some((d) => d.text || d.file);
  try {
    if (some && lasting()) sessionStorage.setItem(slot, JSON.stringify({ owner, ...kept }));
    else sessionStorage.removeItem(slot);
  } catch {} // Blocked or full. Then the text lives as long as the page.
}
export function forgetDrafts() {
  kept = nothing();
  owner = undefined;
  try {
    // The first sign-in after a reload comes here too, and `recall` looks whose text it is.
    if (!hosted || !lasting()) sessionStorage.removeItem(slot);
  } catch {}
}
// A message that did arrive leaves again as soon as its row is here.
const again = (list: Sent[]): Sent[] => list.map((m) => ({ ...m, problem: m.problem || "Trang bị ngắt trước khi gửi xong." }));
const inHash = () => {
  const m = location.hash.match(/^#work\/([a-f0-9-]{36})(?:\/(.+))?$/);
  let project = "";
  try {
    project = decodeURIComponent(m?.[2] || "").slice(0, 80);
  } catch {}
  return { task: m?.[1] || "", project };
};

export function useRoom() {
  const [project, setProject] = useState(() => inHash().project || currentProject() || "Cá nhân"),
    [task, setTask] = useState(() => inHash().task),
    [data, setData] = useState<View>(),
    [error, fail] = useState(""),
    [lost, lose] = useState(false),
    [locked, lock] = useState(!token),
    [busy, wait] = useState(false),
    [outbox, post] = useState(() => again(kept.outbox)),
    [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
      handed ? { ...kept.drafts, [project + "/" + task]: { text: handed } } : kept.drafts,
    ),
    [jots, setJots] = useState(kept.jots),
    [line, redial] = useState(0);
  // What this screen already has, so the Hub only sends what changed.
  const here = useRef("");
  here.current = project + "/" + task;
  const seen = useRef<Record<string, unknown>>({}),
    round = useRef(0),
    rows = useRef(new Map<string, Row[]>());
  const tell = useCallback((e: unknown) => {
    if ((e as Error)?.message === "LOCKED") lock(true);
    else fail(problem(e));
  }, []);

  // What is known of another conversation until the Hub answers. Never the last one's.
  const turn = useCallback((id: string) => {
    setTask((old) => {
      if (id !== old)
        setData((d) => {
          const had = rows.current.get(id);
          return d && { ...d, rows: had || [], running: null, approval: null, loading: !!id && !had, stale: !!had };
        });
      return id;
    });
  }, []);
  // A text that is half written goes along, unless another one waits there.
  const carry = useCallback((from: string, to: string) => {
    if (from === to) return;
    setDrafts((all) => {
      const { text, file } = all[from] || blank,
        there = all[to] || blank;
      if(file?.refs && from.slice(0,from.lastIndexOf("/"))!==to.slice(0,to.lastIndexOf("/"))) return all;
      return (text || file) && !there.text && !there.file ? { ...all, [from]: blank, [to]: all[from] } : all;
    });
  }, []);
  // Each conversation is a place of its own, so the back button returns to the last one.
  const pick = useCallback((id: string, replace = false) => {
    turn(id);
    fail("");
    const hash = "#work" + (id ? "/" + id : "");
    if (replace) history.replaceState(null, "", hash);
    else if (hash !== location.hash) history.pushState(null, "", hash);
  }, []);

  // The settings panel can unmount before the long poll returns. A choice
  // belongs to this tab and project, never to a message from an AI.
  const choices = useRef(new Map<string, { target: string; saved: Promise<unknown> }>());
  const chooseTarget = useCallback(async (target: string) => {
    const saved = rpc("hybrid", { project, action: "configure", target });
    const selection = { target, saved };
    choices.current.set(project, selection);
    try {
      const result = await saved;
      if ((result.selected ?? result.target ?? target) !== target) throw Error("Nơi chạy đã đổi.");
    } catch (e) {
      if (choices.current.get(project) === selection) choices.current.delete(project);
      throw e;
    }
  }, [project]);
  const destination = useCallback(async (roster: boolean) => {
    const selection = choices.current.get(project);
    if (selection) await selection.saved;
    const current = await rpc("destination", { project, roster });
    if (current.selected !== (selection?.target ?? data?.selected ?? data?.target)) {
      if (choices.current.get(project) === selection) choices.current.delete(project);
      throw Error("Nơi chạy vừa đổi ở cửa sổ khác. Kiểm tra lại trước khi gửi.");
    }
    return current as Pick<View, "target" | "selected" | "accounts">;
  }, [project, data]);

  useEffect(() => {
    if (data?.selected && choices.current.get(project)?.target === data.selected) choices.current.delete(project);
  }, [project, data?.selected]);

  const take = useCallback((d: View, from: { project: string; task: string }) => {
    // The address names a conversation of another project.
    if (d.found) return setProject(d.found);
    // The owner has let every project go, here or on another machine.
    if (d.projects && ![...d.projects, ...(d.hidden || [])].includes(from.project)) return setProject("Cá nhân");
    seen.current = d.seen || {};
    setData((old) => {
      const next = { ...old, ...d } as View;
      if (d.rowsFrom) next.rows = [...(old?.rows || []).slice(0, d.rowsFrom), ...(d.rows || [])];
      next.loading = next.stale = false;
      if (from.task) rows.current.set(from.task, next.rows);
      return next;
    });
    if (d.rows) post((all) => (all.length ? all.filter((m) => !d.rows.some((r) => r.id === m.id)) : all));
    // A new conversation that is in the list did arrive. Only the answer was lost.
    const there = kept.outbox.find((m) => m.problem && m.fresh && d.tasks?.some((t) => t.id === m.task));
    if (there) {
      post((all) => all.filter((m) => m.id !== there.id));
      if (here.current === there.project + "/") pick(there.task, true);
    }
    if (from.task && d.gone) {
      // What was written for it can still be sent, as a new one.
      carry(from.project + "/" + from.task, from.project + "/");
      post((all) =>
        all.map((m) => (m.task === from.task ? { ...m, task: crypto.randomUUID(), fresh: true, say: undefined } : m)),
      );
      setTask("");
      history.replaceState(null, "", "#work");
      fail("Cuộc trò chuyện này không còn nữa.");
    }
  }, [pick, carry]);
  useEffect(() => rememberProject(project), [project]);

  useEffect(() => {
    if (!token) return;
    const mine = ++round.current,
      stop = new AbortController();
    const from = { project, task };
    let timer: ReturnType<typeof setTimeout> | undefined,
      wake: (() => void) | undefined;
    const alive = () => mine === round.current;
    const pause = (ms: number) =>
      new Promise<void>((done) => {
        wake = done;
        timer = setTimeout(done, ms);
      });
    const shown = () => {
      if (!document.hidden) wake?.();
    };
    // What it has is of another conversation now. It is still the same page.
    const page = () => (seen.current.id ? { id: seen.current.id } : {});
    seen.current = page();
    void (async () => {
      let misses = 0;
      while (alive()) {
        if (document.hidden && misses < 1 && seen.current.at) await pause(15000);
        if (!alive()) return;
        try {
          // The Hub answers at once when something changed, or after a while.
          const d: View = await rpc("view", { ...from, seen: misses ? page() : seen.current }, stop.signal);
          if (!alive()) return;
          misses = 0;
          lose(false);
          if (!d.same) take(d, from);
          if (!d.seen) await pause(2000);
        } catch (e) {
          if (!alive()) return;
          if ((e as Error).message === "LOCKED") return lock(true);
          // One lost request is normal. Speak up when it keeps failing.
          if (++misses > 1) lose(true);
          await pause(Math.min(8000, 700 * misses));
        }
      }
    })();
    // The program on this PC needs no network. The website does, and a request
    // that hangs on the old line would only notice much later.
    const cut = () => hosted && lose(true),
      back = () => redial((n) => n + 1);
    addEventListener("focus", shown);
    addEventListener("offline", cut);
    addEventListener("online", back);
    document.addEventListener("visibilitychange", shown);
    return () => {
      round.current++;
      stop.abort();
      clearTimeout(timer);
      wake?.();
      removeEventListener("focus", shown);
      removeEventListener("offline", cut);
      removeEventListener("online", back);
      document.removeEventListener("visibilitychange", shown);
    };
  }, [project, task, take, line]);

  // A link or the back button can name another conversation.
  useEffect(() => {
    const change = () => {
      const to = inHash();
      if (!location.hash.startsWith("#work")) return;
      if (to.project) setProject(to.project);
      turn(to.task);
    };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);

  const change = useCallback(
    (name: string, id = "") => {
      const from = here.current,
        to = name + "/";
      if (from === to + id) return;
      if (!id && from.endsWith("/")) carry(from, to);
      setProject(name);
      pick(id);
      setData((d) => (d ? { ...d, tasks: [], notes: [], dropped: [], alike: [], documents: [], rows: [], running: null, approval: null, loading: true } : d));
    },
    [pick, carry],
  );
  // The new conversation that a message has opened, with what was written since.
  const land = useCallback(
    (name: string, id: string) => {
      if (here.current !== name + "/") return;
      carry(name + "/", name + "/" + id);
      pick(id, true);
    },
    [pick, carry],
  );
  const call: Call = useCallback((op, values = {}) => rpc(op, { project, task, ...values }), [project, task]);
  // One change at a time. A failure is shown and never swallowed.
  const act = useCallback(
    async (job: () => Promise<unknown>) => {
      wait(true);
      fail("");
      try {
        await job();
        return true;
      } catch (e) {
        tell(e);
        return false;
      } finally {
        wait(false);
      }
    },
    [tell],
  );

  // The message shows at once. `deliver` stores it and names its conversation.
  const send = useCallback(
    async (m: Sent, deliver: (m: Sent) => Promise<{ id?: string; task?: string } | void>) => {
      post((all) => [...all.filter((x) => x.id !== m.id), { ...m, problem: undefined }]);
      fail("");
      try {
        const v = await deliver(m);
        const to = v?.task || m.task;
        // An older Hub Windows had refused the first name, so its row has another.
        if (v?.id && v.id !== m.id) post((all) => all.filter((x) => x.id !== m.id));
        // Hold the message in place while the new conversation opens.
        if (!rows.current.has(to)) rows.current.set(to, []);
        if (!m.fresh) return;
        // From now on it belongs there, also when the person went on to something else.
        post((all) => all.map((x) => (x.id === m.id ? { ...x, task: to, fresh: false } : x)));
        land(m.project, to);
      } catch (e) {
        if ((e as Error)?.message === "LOCKED") lock(true);
        post((all) => all.map((x) => (x.id === m.id ? { ...x, problem: problem(e) } : x)));
      }
    },
    [land],
  );
  // Back into the box it came from, above what was written there meanwhile.
  const unsend = useCallback((m: Sent) => {
    post((all) => all.filter((x) => x.id !== m.id));
    const at = m.project + "/" + (m.fresh ? "" : m.task);
    setDrafts((all) => {
      const now = all[at] || blank;
      const text = [m.text, now.text].filter(Boolean).join("\n\n");
      return { ...all, [at]: { text, file: now.file || m.file, people: now.people || m.people } };
    });
  }, []);

  // What the last page left behind, once it is known who is here now.
  const recall = useCallback((email: string) => {
    if (owner !== undefined) return;
    owner = email;
    try {
      const old: (Kept & { owner: string }) | null = JSON.parse(sessionStorage.getItem(slot) || "null");
      if (old?.owner !== email) return sessionStorage.removeItem(slot);
      setDrafts((all) => ({ ...old.drafts, ...all }));
      setJots((all) => ({ ...old.jots, ...all }));
      post((all) => [...again(old.outbox), ...all]);
    } catch {}
  }, []);
  useEffect(() => {
    const hide = () => document.hidden && store();
    addEventListener("pagehide", store);
    document.addEventListener("visibilitychange", hide);
    return () => {
      removeEventListener("pagehide", store);
      document.removeEventListener("visibilitychange", hide);
      store();
    };
  }, []);

  // Nobody's text is kept again after `forgetDrafts`.
  if (owner !== undefined) kept = { drafts, jots, outbox };
  const key = project + "/" + task;
  const draft = drafts[key] || blank;
  const write = useCallback(
    (next: Partial<Draft>, at = key) => setDrafts((all) => ({ ...all, [at]: { ...(all[at] || blank), ...next } })),
    [key],
  );
  const jotDown = useCallback((id: string, next?: Jot) => setJots((all) => ({ ...all, [project + "/" + id]: next })), [project]);
  return {
    project, task, data, error, fail, lost, locked, busy, act, call, pick, land, change,
    destination, chooseTarget, draft, write, key, send, unsend, recall, jotDown,
    jots: (id = "") => jots[project + "/" + id],
    // Only what belongs to the conversation on screen.
    sent: outbox.filter((m) => m.project === project && (m.task === task || (m.fresh && !task))),
  };
}
export type Room = ReturnType<typeof useRoom>;
