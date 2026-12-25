// What the VPS knows about the accounts, files and machines of the open project.
import { useCallback, useEffect, useRef, useState } from "react";
import { problem, rpc } from "./hub";
import type { Room } from "./room-state";
import { toast } from "./ui";

export type Limit = { name: string; remaining: number | null; reset: number; extra?: boolean };
export type Profile = {
  id: string;
  agent: string;
  name: string;
  tag?: string;
  // device, browser, token, or api, which is paid per use.
  method: string;
  // ready, pending, failed, or login when the saved sign-in no longer works.
  state: string;
  enabled?: boolean;
  model?: string;
  limits?: Limit[];
  checked?: number;
  blockedUntil?: number;
  // Older name of the same.
  blocked?: number;
  // On a PC: its Google sign-in lies beside the one Windows keeps.
  apart?: boolean;
  issue?: string;
  // On a PC: the email or name it is signed in with. Empty when the AI does not tell.
  who?: string;
  // Only while somebody signs in.
  url?: string;
  code?: string;
};
export type Vps = {
  offline?: boolean;
  // Accounts and files are those of this PC, so nothing here waits for the VPS.
  here?: boolean;
  admin?: boolean;
  profiles: Profile[];
  // Accounts that other machines of this person have and this place lacks. `at`: where.
  elsewhere?: { key: string; agent: string; name: string; at: string[] }[];
  routes: Record<string, { primary: string; backup: string }>;
  files: { path: string; bytes: number; hash: string }[];
  revision: string;
  withheld?: { path: string; why: string }[];
  cli: { id: string; current: string; latest?: string; message?: string }[];
  // `projects` may be worked on there. `mirror` has those whose files it syncs.
  devices: { rights?: "read"; rightProjects?: string[]; id: string; name: string; at: number; live?: boolean; projects: string[]; mirror?: { project: string }[] }[];
  local: { id: string; name: string; device: string; target: string };
};
// How the engine names the state of an update.
export const installing = "Đang cài…",
  installed = "Đã cập nhật";
export function weight(bytes: number) {
  let n = bytes,
    unit = 0;
  while (n >= 1000 && unit < 4) {
    n /= 1024;
    unit++;
  }
  return n.toLocaleString("vi-VN", { maximumFractionDigits: n < 10 && unit ? 1 : 0 }) + " " + ["B", "KB", "MB", "GB", "TB"][unit];
}
// A closed session is told in words. Its page follows a moment later.
export const said = (e: unknown) =>
  (e as Error)?.message === "LOCKED" ? "Phiên trên máy này đã đóng. Mở lại Hub Windows." : problem(e);

export function useVps({ project, data: view }: Room, on: boolean) {
  const [last, set] = useState<{ project: string; data: Vps }>(),
    [error, fail] = useState("");
  const round = useRef(0),
    // The project the VPS has told about.
    told = useRef("");
  const ask = useCallback(
    (action: string, values: Record<string, unknown> = {}) => rpc("hybrid", { project, ...values, action }),
    [project],
  );
  const load = useCallback(async () => {
    const mine = ++round.current;
    try {
      const data: Vps = await ask("state");
      if (mine !== round.current) return;
      if (data.here) data.offline = false;
      // One answer without the VPS closes nothing that is open here, like a sign-in half done.
      if (data.offline && told.current === project) return fail("Mất kết nối VPS. Hub đang thử lại.");
      if (!data.offline) told.current = project;
      set({ project, data });
      fail("");
      // Without an answer the next try comes soon.
      return data.offline ? undefined : data;
    } catch (e) {
      if (mine === round.current) fail(said(e));
    }
  }, [ask, project]);
  // Show a change before the VPS confirms it. The next answer replaces it.
  const patch = useCallback((id: string, next: Partial<Profile>) => {
    round.current++;
    set((old) => old && { ...old, data: { ...old.data, profiles: old.data.profiles.map((p) => (p.id === id ? { ...p, ...next } : p)) } });
  }, []);
  const data = last?.project === project ? last.data : undefined;
  const moving =
    !!data?.profiles.some((p) => p.state === "pending") || !!data?.cli.some((c) => c.message === installing);
  useEffect(() => {
    if (!on) return;
    let timer = 0,
      alive = true;
    const run = async () => {
      const fine = document.hidden || (await load());
      if (alive) timer = window.setTimeout(run, moving ? 1500 : fine ? 20000 : 4000);
    };
    void run();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // The room hears about new accounts and machines at once.
  }, [on, load, moving, view?.accounts, view?.machines]);
  return { project, data, error, load, ask, patch };
}
export type VpsState = ReturnType<typeof useVps>;

// One change at a time. `busy` names the button that is working. A failure
// stays on the screen until the next try.
export function useAct({ load }: VpsState) {
  const [busy, wait] = useState(""),
    [error, fail] = useState("");
  async function act(what: string, job: () => Promise<unknown>, done = "") {
    wait(what);
    fail("");
    try {
      await job();
      if (done) toast(done);
      return true;
    } catch (e) {
      fail(said(e));
      return false;
    } finally {
      await load();
      wait("");
    }
  }
  return { busy, error, fail, act };
}
