import { createHash } from "node:crypto";
import { stable } from "./log.mjs";

const allowed = new Set(
  "project user answer import note amend review feedback branch rename artifact step test start finish progress conflict plan decision undone reject request".split(
    " ",
  ),
);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const canonical = (value) =>
  JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
const comparable = ({ device, at, ...e }) => digest(canonical(e));
const groups = (rows) => {
  const byTask = new Map();
  for (const row of rows) {
    if (!byTask.has(row.task)) byTask.set(row.task, []);
    byTask.get(row.task).push(row);
  }
  return byTask;
};
function normalize(row) {
  if (row.kind === "claim" || row.kind === "release" || row.type === "share")
    return;
  if (
    !allowed.has(row.type) ||
    !["entry", "checkpoint"].includes(row.kind) ||
    typeof row.project !== "string" ||
    !row.project.trim() ||
    !Number.isFinite(row.at)
  )
    throw Error("Có mục chưa được hỗ trợ. Đã dừng, dữ liệu hai bên giữ nguyên.");
  const e = { ...row };
  // Requests and execution state are history only. Never carry project-wide sharing.
  if (e.type === "request") {
    e.type = "user";
    e.title = "Yêu cầu đã lưu · " + (e.title || "");
  }
  if (e.type === "note") delete e.shared;
  // A plan can only be approved where its files and accounts are.
  if (e.type === "plan") delete e.approval;
  if (e.type === "artifact") {
    if (
      typeof e.data !== "string" ||
      Buffer.from(e.data, "base64").toString("base64") !== e.data ||
      typeof e.name !== "string" ||
      /[\\/\x00]/.test(e.name)
    )
      throw Error("Tệp đính kèm không hợp lệ. Chưa hợp nhất.");
  }
  return e;
}
const imported = (e) =>
  canonical([
    e.project,
    e.source,
    e.alias,
    e.role === "human" ? "user" : e.role,
    e.text,
  ]);
// Match web captures against exports within the same thread, one occurrence
// at a time. Repeating the same message deliberately remains possible.
function matchImports(rows, existing, ids) {
  const used = new Set(rows.map((e) => e.id)),
    pool = new Map();
  for (const e of existing) {
    if (e.type !== "import" || used.has(e.id)) continue;
    const k = imported(e);
    if (!pool.has(k)) pool.set(k, []);
    pool.get(k).push(e);
  }
  for (const e of rows) {
    if (e.type !== "import" || ids.has(e.id)) continue;
    const list = pool.get(imported(e));
    const index = list?.findIndex((x) => x.via !== e.via);
    if (index >= 0) ids.set(e.id, list.splice(index, 1)[0].id);
  }
}
function divergent(rows, existing, events, ids) {
  if (!existing.length) return rows.some((e) => events.has(e.id));
  const changes = new Map();
  for (const e of existing) {
    if (["review", "rename", "branch", "amend"].includes(e.type))
      changes.set(e.type + ":" + e.ref, e);
  }
  for (const e of rows) {
    const found = events.get(e.id);
    if (found) {
      if (
        found.type === "import" &&
        e.type === "import" &&
        found.task === e.task &&
        imported(found) === imported(e)
      )
        continue;
      if (
        comparable(found) !==
        comparable(e.ref && ids.has(e.ref) ? { ...e, ref: ids.get(e.ref) } : e)
      )
        return true;
      continue;
    }
    if (e.project !== existing[0].project) return true;
    const previous = changes.get(e.type + ":" + e.ref);
    if (
      previous &&
      (e.type === "review"
        ? e.status !== previous.status
        : e.type === "branch"
          ? e.path !== previous.path
          : e.text !== previous.text)
    )
      return true;
    if (
      e.kind === "checkpoint" &&
      existing.some((x) => x.kind === "checkpoint" && x.base === e.base)
    )
      return true;
  }
  return false;
}
export function planMerge(source, target, sourceId) {
  const tasks = groups(target.all),
    ids = new Map(),
    forks = new Map(),
    projects = new Set(),
    incoming = [];
  const counts = {
    threads: 0,
    notes: 0,
    attachments: 0,
    bytes: 0,
    duplicates: 0,
    deleted: 0,
    conflicts: 0,
    skipped: 0,
  };
  const warnings = [];
  for (const [task, all] of groups(source)) {
    const rows = all.map(normalize).filter(Boolean);
    counts.skipped += all.length - rows.length;
    if (!rows.length) continue;
    if (rows.some((e) => e.project !== rows[0].project))
      throw Error("Một hội thoại thuộc nhiều dự án. Chưa hợp nhất.");
    const existing = tasks.get(task) || [];
    const fork = stable("merge/task/" + sourceId + "/" + task);
    if (target.deleted.has(task) || target.deleted.has(fork)) {
      counts.deleted++;
      continue;
    }
    matchImports(rows, existing, ids);
    const split =
      tasks.has(fork) || divergent(rows, existing, target.events, ids);
    if (split) {
      if (rows.some((e) => e.type === "project"))
        throw Error("Mã dự án trùng với dữ liệu khác. Chưa hợp nhất.");
      forks.set(task, fork);
      for (const e of rows)
        ids.set(e.id, stable("merge/event/" + sourceId + "/" + e.id));
    }
    incoming.push(...rows);
  }
  const additions = [],
    added = new Set(),
    splitTasks = new Set(),
    seen = new Set();
  for (const original of incoming) {
    const e = { ...original },
      old = e.task,
      split = forks.has(old);
    e.task = forks.get(old) || old;
    e.id = ids.get(e.id) || e.id;
    if (e.ref) e.ref = ids.get(e.ref) || e.ref;
    if (e.replaces) e.replaces = ids.get(e.replaces) || e.replaces;
    if (e.context)
      e.context = e.context.map((c) => ({
        ...c,
        id: ids.get(c.id) || c.id,
        task: forks.get(c.task) || c.task,
      }));
    if (split) {
      if (e.title || e.type === "rename") {
        const field = e.type === "rename" ? "text" : "title";
        e[field] = "[Laptop] " + e[field];
      }
      if (!seen.has(e.task) && !e.title)
        e.title = "[Laptop] " + (e.text || "Hội thoại").slice(0, 75);
      seen.add(e.task);
    }
    const found = target.events.get(e.id);
    if (found) {
      if (
        comparable(found) !== comparable(e) &&
        !(
          found.type === "import" &&
          e.type === "import" &&
          found.task === e.task &&
          imported(found) === imported(e)
        )
      )
        throw Error("Bản sao đã thay đổi. Hãy giữ cả hai bên để đối chiếu.");
      counts.duplicates++;
      continue;
    }
    if (e.type !== "project") added.add(e.task);
    if (split && !splitTasks.has(e.task)) {
      splitTasks.add(e.task);
      if (warnings.length < 8)
        warnings.push({
          project: e.project,
          title: String(e.title || "[Laptop] Hội thoại").slice(0, 100),
        });
    }
    projects.add(e.project);
    if (e.type === "note") counts.notes++;
    if (e.type === "artifact") {
      counts.attachments++;
      counts.bytes += Buffer.from(e.data, "base64").length;
    }
    additions.push(e);
  }
  const available = new Map(additions.map((e) => [e.id, e]));
  for (const e of additions) {
    if (e.ref) {
      const parent = available.get(e.ref) || target.events.get(e.ref);
      if (!parent || parent.task !== e.task)
        throw Error("Thiếu nguồn tham chiếu của ghi chú. Chưa hợp nhất.");
    }
  }
  counts.threads = added.size;
  counts.conflicts = splitTasks.size;
  return {
    additions,
    summary: {
      ...counts,
      events: additions.length,
      projects: [...projects].sort(),
      warnings,
    },
  };
}
