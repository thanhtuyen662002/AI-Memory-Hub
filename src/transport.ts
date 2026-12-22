// The Windows build keeps its loopback-only session. Hosted credentials stay in the login closure.
export const hosted = import.meta.env.MODE === "finora";
type RPC = (op: string, args?: Record<string, unknown>) => Promise<any>;
let invoke: RPC = async () => {
  throw Error("LOCKED");
};
let project = "";
// A remembered device returns to the same project after a reload.
let keep = false;
export function connectRoom(call?: RPC, remember = false) {
  keep = remember;
  project = "";
  try {
    if (keep) project = sessionStorage.getItem("finora-project") || "";
    else if (hosted) sessionStorage.removeItem("finora-project");
  } catch {} // The browser may block storage.
  invoke =
    call ||
    (async () => {
      throw Error("LOCKED");
    });
}
export const remote: RPC = (op, args) => invoke(op, args);
export const currentProject = () =>
  hosted ? project : localStorage.getItem("project");
export function rememberProject(value: string) {
  if (!hosted) return localStorage.setItem("project", value);
  project = value;
  try {
    if (keep) sessionStorage.setItem("finora-project", value);
  } catch {}
}
