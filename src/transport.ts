// The Windows build keeps its loopback-only session. Hosted credentials stay in the login closure.
export const hosted = import.meta.env.MODE === "finora";
type RPC = (op: string, args?: Record<string, unknown>) => Promise<any>;
let invoke: RPC = async () => {
  throw Error("LOCKED");
};
let project = "";
export function connectRoom(call?: RPC) {
  project = "";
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
  if (hosted) project = value;
  else localStorage.setItem("project", value);
}
