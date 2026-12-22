// The Windows build keeps its loopback-only session. Hosted credentials stay in the login closure.
export const hosted = import.meta.env.MODE === "finora";
type RPC = (op: string, args?: Record<string, unknown>, signal?: AbortSignal) => Promise<any>;
let invoke: RPC = async () => {
  throw Error("LOCKED");
};
let project = "";
// A remembered device returns to the same project. The entry of the tab also
// tells the drafts that something may stay here.
let keep = false;
const slot = "finora-project";
export function connectRoom(call?: RPC, remember = false) {
  keep = remember;
  project = "";
  try {
    if (keep) project = sessionStorage.getItem(slot) || localStorage.getItem(slot) || "";
    else if (hosted) for (const s of [sessionStorage, localStorage]) s.removeItem(slot);
  } catch {} // The browser may block storage.
  invoke =
    call ||
    (async () => {
      throw Error("LOCKED");
    });
}
export const remote: RPC = (op, args, signal) => invoke(op, args, signal);
export const currentProject = () =>
  hosted ? project : localStorage.getItem("project");
export function rememberProject(value: string) {
  if (!hosted) return localStorage.setItem("project", value);
  project = value;
  try {
    if (keep) for (const s of [sessionStorage, localStorage]) s.setItem(slot, value);
  } catch {}
}
