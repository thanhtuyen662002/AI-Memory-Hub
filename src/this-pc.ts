// What the Hub on this PC says about itself, asked again while a page shows it.
import { useCallback, useEffect, useRef, useState } from "react";
import { rpc, token, type Call } from "./hub";
import type { Device, MirrorState, RootState } from "./sync-words";
import { toast } from "./ui";
import { said } from "./vps";

// Every failure is already in the owner's words.
export const hub: Call = (op, args) =>
  rpc(op, args).catch((e) => {
    throw Error(said(e));
  });
// Accounts of the older personal Hub, and the session of the Windows program.
export async function account(op: string, values: Record<string, unknown> = {}) {
  const r = await fetch("/hub/account", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hub-Session": token },
    body: JSON.stringify({ ...values, op }),
  }).catch((e) => {
    throw Error(said(e));
  });
  const v = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(v.error || "Hub chưa trả lời được. Thử lại sau vài giây."), { status: r.status });
  return v;
}

// The same data on the website, where most of the work is done. `at` names a page there.
export const openWeb = (at = "") => window.open("https://memory.finora.io.vn/" + at, "_blank", "noopener,noreferrer");

// Every part of the page that shows something of this PC now.
const parts = new Set<() => Promise<unknown>>();
export function usePolled<T>(ask: () => Promise<T>, every = 6000) {
  const [data, set] = useState<T>(),
    [error, fail] = useState(""),
    [busy, wait] = useState("");
  const round = useRef(0);
  const load = useCallback(async () => {
    const mine = ++round.current;
    try {
      const v = await ask();
      if (mine === round.current) {
        set(v);
        fail("");
      }
      return v;
    } catch (e) {
      if (mine === round.current) fail((e as Error).message);
    }
  }, [ask]);
  // After a change. The page below an open dialog shows the same things.
  const reload = useCallback(() => {
    for (const other of parts) if (other !== load) void other();
    return load();
  }, [load]);
  useEffect(() => {
    const look = () => {
      if (!document.hidden) void load();
    };
    look();
    parts.add(load);
    const t = setInterval(look, every);
    document.addEventListener("visibilitychange", look);
    return () => {
      round.current++;
      parts.delete(load);
      clearInterval(t);
      document.removeEventListener("visibilitychange", look);
    };
  }, [load, every]);
  // One change at a time. `what` tells which button is working. Returns the
  // state afterwards, or nothing when it failed.
  async function act(what: string, job: () => Promise<unknown>, done = "") {
    wait(what);
    try {
      const got = (await job()) as { later?: string } | undefined;
      const v = await reload();
      // The Hub keeps some choices until the AIs at work are finished, and says so.
      if (got?.later || done) toast(got?.later || done);
      return v;
    } catch (e) {
      toast((e as Error).message, "bad");
      void reload();
    } finally {
      wait("");
    }
  }
  return { data, error, busy, load, reload, act };
}

export type SyncData = {
  offline?: boolean;
  devices: Device[];
  noPeers?: boolean;
  // The release of Hub Windows that the website hands out.
  newest?: number;
  local: {
    device: string;
    name: string;
    allow: boolean;
    // In how many projects this PC takes work.
    allowed?: number;
    auto: string[];
    folder: string;
    member: boolean;
    companion?: boolean;
    memoryOnly?: boolean;
    mirror: MirrorState | null;
    // Only in the Windows program of the website: one folder for every project.
    root?: RootState;
    // The AI programs that are opened directly here read the shared memory.
    share?: { on: boolean; folders: number; programs: string[]; issue: string };
    // The search by meaning. `downloaded`: bytes so far.
    meaning?: {
      state: "off" | "missing" | "downloading" | "loading" | "ready" | "error";
      indexed: number;
      total: number;
      working: boolean;
      downloaded?: number;
      issue?: string;
    };
    // The release of Hub Windows. Without one it does not update itself.
    update?: { at: number; issue: string; version?:string } | null;
  };
};
export function useSync(project: string) {
  const call = useCallback(
    (action: string, args: Record<string, unknown> = {}) => hub("hybrid", { project, ...args, action }),
    [project],
  );
  const state = usePolled<SyncData>(useCallback(() => call("state"), [call]));
  return { ...state, call };
}
export type Sync = ReturnType<typeof useSync>;

// An AI program whose conversations the Hub can copy.
export type Source = {
  id: string;
  // Files with conversations, or null when the folder cannot be read.
  files: number | null;
  enabled: boolean;
  project?: string;
  alias?: string;
  mode?: "new" | "all";
  issue?: string;
  added: number;
  // Hub Windows: also what was started by a program or outside of a project.
  wide?: boolean;
  // How many of those were passed over.
  left?: number;
  checked: number;
  processed: number;
  busy: boolean;
  webAt: number;
  desktop: boolean;
  desktopAt: number;
  desktopStatus: string;
  downloads: boolean;
};
export type PcData = {
  sources: Source[];
  // Signed in as a guest of another Hub, or a further PC of its owner.
  member: boolean;
  // AI programs that can work on this PC. Newer Hubs only.
  programs?: string[];
  // The folder of the open project knows this Hub. Newer Hubs only.
  linked?: boolean;
  // When the last copy on this PC was made. Newer Hubs only.
  backup?: number;
  aiInstalled: boolean;
  startup: boolean;
  // Where the browser extension lies.
  extension: string;
  gemini: boolean;
  model: string;
  loginStatus?: { id: string; text: string };
  installing: boolean;
};
export function usePc(project: string) {
  const ask = useCallback(
    (action: string, args: Record<string, unknown> = {}) => hub("settings", { project, ...args, action }),
    [project],
  );
  const state = usePolled<PcData>(useCallback(() => ask("state"), [ask]), 4000);
  return { ...state, ask };
}
export type Pc = ReturnType<typeof usePc>;
