// The owner let the AIs of a project work on their own. Nothing of the work
// itself changes: an edit is still a draft that is tested and read by another
// AI, and what is saved can be undone. Only the presses in between are the Hub's.
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { pending } from "./approval.mjs";

// Another try helps after these. A used up account or a sign-in needs the owner.
const again = new Set([undefined, "lost", "busy", "empty", "test", "review"]);
const TRIES = 3, PLANS = 3, LARGE = 10e9;

// Which press comes next in this conversation, or nothing. `rows` are all rows,
// `run` is the one that just ended.
export function nextPress(rows, run) {
  const end = rows.findLast((e) => e.type === "finish" && e.run === run);
  if (!end) return;
  // Counts from the last message that a person wrote.
  const since = rows.slice(rows.findLastIndex((e) => e.type === "user" && !e.self) + 1), did = (self) => since.filter((e) => e.self === self).length;
  const replan = (text) => did("replan") < PLANS ? { op: "run", self: "replan", text: "Hub tự nhắn: " + text } : undefined;
  if (end.state === "approval") {
    const plan = pending(rows);
    if (!plan || plan.id !== end.ref) return;
    if (plan.stale) return replan("Các tệp đã đổi. Lập lại kế hoạch trên bản mới nhất.");
    const { paid, disk } = plan.approval;
    // What costs money, and a copy that may fill the disk, stay with the owner.
    if (paid?.length || disk?.bytes > LARGE) return;
    return { op: "grant", id: plan.id, self: "grant", ...(disk?.commands?.families?.length && { box: true, download: true }) };
  }
  if (!end.draft || ["cancelled", "declined"].includes(end.state)) return;
  if (end.ready) return { op: "saveDraft", id: end.id, self: "save" };
  if (end.need?.length) return replan("Lập lại kế hoạch, thêm " + end.need.join(", ") + ".");
  // Work that goes on has no commands. What failed in one would be saved unseen.
  const plan = rows.find((e) => e.id === end.ref);
  if (end.error === "test" && plan?.approval?.disk?.commands?.families?.length) return;
  if (again.has(end.error) && did("resume") < TRIES) return { op: "resume", id: end.id, self: "resume" };
}
export const alone = (hub, project, task) => !!(!hub.suspended && hub.mine?.has(task) && hub.connector.here(project) && hub.connector.desk?.auto?.(project));

export async function goOn(hub, { project, task, run }) {
  const on = () => alone(hub, project, task) && !hub.runs.has(task), next = () => (on() ? nextPress(hub.log.rows(task), run) : undefined);
  let press = next();
  if (!press) return;
  hub.pressing++;
  try {
    while (press) {
      // Another conversation of the project may still work.
      if (press.op === "resume") await delay(hub.pause ?? 5000, undefined, { ref: false });
      while (on() && press.op === "saveDraft" && hub.connector.desk.occupied(project)) await delay(1000, undefined, { ref: false });
      // The owner may have pressed or written something meanwhile.
      const now = next();
      if (now?.op !== press.op || now.id !== press.id || latest(hub, task)?.run !== run) return;
      try {
        await hub.dispatch({ project, task, confirmed: true, ...press, ...(press.op === "run" && { id: randomUUID(), members: [], target: "cloud" }) });
        return;
      } catch {
        // Files that changed meanwhile ask for a new plan. Everything else keeps
        // its card with the buttons, so the owner can see and decide.
        const then = next();
        if (then?.op !== press.op) press = then;
        else {
          const end = latest(hub, task);
          if (end) hub.connector.desk.notice(project, task, end.id, true);
          press = undefined;
        }
      }
    }
  } finally {
    hub.pressing--;
    hub.ping();
  }
}
const latest = (hub, task) => hub.log.rows(task).findLast((e) => e.type === "finish");
