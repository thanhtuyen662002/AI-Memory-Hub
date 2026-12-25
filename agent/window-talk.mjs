// What was done in the window with full rights. The AI there is on its own, and
// the Hub hears nothing. Once the window is closed, what was said in it becomes a
// conversation of the project, together with the files that changed.
import { readFileSync } from "node:fs";
import { captureRows, discover, extract, getSession } from "./ingest.mjs";
import { commit, uuid } from "./memory.mjs";
import { handles } from "../src/mentions.mjs";

const most = 400;
function spoken(path, source, since) {
  const out = [];
  for (const [i, line] of readFileSync(path, "utf8").split("\n").entries()) {
    let e;
    try {
      e = extract(JSON.parse(line), source, i);
    } catch {}
    if (!e?.text || e.managed) continue;
    const at = Date.parse(e.timestamp);
    if (at >= since) out.push({ ...e, text: e.text.slice(0, 100000) });
  }
  return out.slice(-most);
}
// `home`: where this account keeps its sessions. `paths`: files that changed.
export function windowTalk(log, { project, source, alias, home, since, paths, trace }) {
  const name = handles[source] || "AI", found = [];
  for (const f of discover(home, home, source)) {
    if (f.mtime < since || f.size > 200000000) continue;
    const list = spoken(f.path, source, since);
    if (list.length) found.push({ id: f.session || f.path.match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi)?.at(-1), size: list.length, rows: captureRows(source, alias, project, getSession(source, f), list) });
  }
  found.sort((a, b) => b.size - a.size);
  if (!found.length && !paths.length) return;
  for (const { rows } of found) commit(log, rows);
  const task = found[0]?.rows[0].task || uuid();
  const text = paths.length ? paths.length + " tệp đã đổi trong cửa sổ " + name + " toàn quyền." : "Không tệp nào đổi trong cửa sổ " + name + " toàn quyền.";
  log.addAll([
    ...(found.length ? [] : [[task, { project, type: "rename", auto: true, text: "Việc trong cửa sổ " + name }], [task, { project, type: "answer", source, alias, text }]]),
    [task, { project, type: "finish", state: "done", window: true, trace: { ...trace, ...(found.length && { sessions: found.flatMap(({ id }) => (id ? [{ agent: source, id }] : [])) }) }, text, ...(paths.length && { saved: paths }) }],
  ]);
  return task;
}
