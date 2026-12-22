// The open project and conversation, kept in step with the Hub.
import { useCallback, useEffect, useRef, useState } from "react";
import { currentProject, rememberProject } from "./transport";
import { draft as handed, problem, rpc, token, type Call, type Row, type View } from "./hub";

type File = { name: string; text: string; size: number };
export type Draft = { text: string; file?: File; people?: string[] };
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
  problem?: string;
};
const blank: Draft = { text: "" };
// Kept outside the page, so a lock or a reload of the room loses no text.
let kept: Record<string, Draft> = {},
  unsent: Sent[] = [];
export function forgetDrafts() {
  kept = {};
  unsent = [];
}
// A message that did arrive leaves again as soon as its row is here.
const again = (): Sent[] => unsent.map((m) => ({ ...m, problem: m.problem || "Trang đã khóa trước khi gửi xong." }));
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
    [outbox, post] = useState(again),
    [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
      handed ? { ...kept, [project + "/" + task]: { text: handed } } : kept,
    );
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

  const take = useCallback((d: View, from: { project: string; task: string }) => {
    if (d.found) {
      // The address names a conversation of another project.
      rememberProject(d.found);
      setProject(d.found);
      return;
    }
    seen.current = d.seen || {};
    setData((old) => {
      const next = { ...old, ...d } as View;
      if (d.rowsFrom) next.rows = [...(old?.rows || []).slice(0, d.rowsFrom), ...(d.rows || [])];
      next.loading = false;
      if (from.task) rows.current.set(from.task, next.rows);
      return next;
    });
    if (d.rows) post((all) => (all.length ? all.filter((m) => !d.rows.some((r) => r.id === m.id)) : all));
    if (from.task && d.gone) {
      setTask("");
      history.replaceState(null, "", "#work");
      fail("Cuộc trò chuyện này không còn nữa.");
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    const mine = ++round.current;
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
    seen.current = {};
    void (async () => {
      let misses = 0;
      while (alive()) {
        if (document.hidden && misses < 1 && Object.keys(seen.current).length) await pause(15000);
        if (!alive()) return;
        try {
          // The Hub answers at once when something changed, or after a while.
          const d: View = await rpc("view", { ...from, seen: seen.current });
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
    addEventListener("focus", shown);
    document.addEventListener("visibilitychange", shown);
    return () => {
      round.current++;
      clearTimeout(timer);
      wake?.();
      removeEventListener("focus", shown);
      document.removeEventListener("visibilitychange", shown);
    };
  }, [project, task, take]);

  // A link or the back button can name another conversation.
  useEffect(() => {
    const change = () => {
      const to = inHash();
      if (!location.hash.startsWith("#work")) return;
      if (to.project) setProject(to.project);
      setTask(to.task);
    };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);

  // Each conversation is a place of its own, so the back button returns to the last one.
  const pick = useCallback((id: string, replace = false) => {
    setTask((old) => {
      if (id !== old)
        setData((d) =>
          d
            ? { ...d, rows: rows.current.get(id) || [], running: null, approval: null, loading: !!id && !rows.current.has(id) }
            : d,
        );
      return id;
    });
    fail("");
    const hash = "#work" + (id ? "/" + id : "");
    if (replace) history.replaceState(null, "", hash);
    else if (hash !== location.hash) history.pushState(null, "", hash);
  }, []);
  const change = useCallback(
    (name: string, id = "") => {
      setProject(name);
      rememberProject(name);
      pick(id);
      setData((d) => (d ? { ...d, tasks: [], notes: [], dropped: [], rows: [], running: null, approval: null, loading: true } : d));
    },
    [pick],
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
    async (m: Sent, deliver: (m: Sent) => Promise<{ task?: string } | void>) => {
      post((all) => [...all.filter((x) => x.id !== m.id), { ...m, problem: undefined }]);
      fail("");
      try {
        const v = await deliver(m);
        const to = v?.task || m.task;
        // Hold the message in place while the new conversation opens.
        if (!rows.current.has(to)) rows.current.set(to, []);
        // Unless the person went on to something else meanwhile.
        if (m.fresh && here.current === m.project + "/") pick(to, true);
      } catch (e) {
        if ((e as Error)?.message === "LOCKED") lock(true);
        post((all) => all.map((x) => (x.id === m.id ? { ...x, problem: problem(e) } : x)));
      }
    },
    [pick],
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

  kept = drafts;
  unsent = outbox;
  const key = project + "/" + task;
  const draft = drafts[key] || blank;
  const write = useCallback(
    (next: Partial<Draft>, at = key) => setDrafts((all) => ({ ...all, [at]: { ...(all[at] || blank), ...next } })),
    [key],
  );
  return {
    project, task, data, error, fail, lost, locked, busy, act, call, pick, change,
    draft, write, key, send, unsend,
    // Only what belongs to the conversation on screen.
    sent: outbox.filter((m) => m.project === project && (m.task === task || (m.fresh && !task))),
  };
}
export type Room = ReturnType<typeof useRoom>;
