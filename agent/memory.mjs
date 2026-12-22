import { clean, stable } from "./log.mjs";
import { randomUUID } from "node:crypto";
export const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/[^\p{L}\d]+/gu, " ")
    .trim();
export const words = (s) => [
  ...new Set(
    norm(s)
      .split(" ")
      .filter((t) => t.length > 1),
  ),
];
const groups = [
  "đăng nhập|xác thực|login|access token|authentication",
  "sao lưu|backup|khôi phục|restore",
  "kiểm thử|kiểm tra|test|verification",
  "hội thoại|lịch sử|cuộc trò chuyện|chat",
  "bộ nhớ|kiến thức|memory",
  "đồng bộ|sync|mất mạng|ngoại tuyến",
  "sự cố|lỗi|bug|failure",
  "hình ảnh|ảnh nền|image",
  "dữ liệu|database|cơ sở dữ liệu",
  "phân quyền|permission|từ chối quyền",
  "bảo mật|bí mật|secret",
].map((g) => g.split("|").map(norm));
function vector(s) {
  const v = new Map(),
    t = " " + norm(s) + " ";
  for (const w of words(t)) v.set(w, 1);
  groups.forEach((g, i) => {
    if (g.some((q) => t.includes(" " + q + " "))) v.set("#" + i, 2);
  });
  return v;
}
function cosine(a, b) {
  const magnitude = (v) =>
    Math.sqrt([...v.values()].reduce((s, n) => s + n * n, 0));
  let n = 0;
  for (const [w, x] of a) n += x * (b.get(w) || 0);
  return n / (magnitude(a) * magnitude(b) || 1);
}
export function rank(q, items, limit = 8, hybrid = true, dense = new Map()) {
  const query = vector(q);
  const terms = words(q),
    chunks = items.map((item) =>
      words([item.tag, item.title, item.text].join(" ")),
    );
  const weights = terms.map(
    (t) =>
      1 +
      Math.log(
        (items.length + 1) / (1 + chunks.filter((c) => c.includes(t)).length),
      ),
  );
  return items
    .map((item, i) => {
      const score = terms.reduce(
        (n, t, j) => n + (chunks[i].includes(t) ? weights[j] : 0),
        0,
      );
      const phrase = norm(q) && norm(item.text).includes(norm(q)) ? 4 : 0;
      const related = hybrid
        ? cosine(query, vector([item.tag, item.title, item.text].join(" "))) * 4
        : 0;
      return {
        item,
        score:
          (score + phrase + related + (dense.get(item.id)?.bonus || 0)) *
          (item.verified ? 1.4 : 1) *
          (1 + Math.max(-0.4, Math.min(0.5, (item.feedback || 0) * 0.1))),
      };
    })
    .filter((x) => !terms.length || x.score > 0)
    .sort((a, b) => b.score - a.score || b.item.at - a.item.at)
    .slice(0, limit)
    .map((x) => x.item);
}
export function facts(rows) {
  const notes = new Map();
  for (const e of rows) {
    if (e.type === "note") notes.set(e.id, { ...e });
    if (e.type === "share" && notes.has(e.ref))
      notes.get(e.ref).shared = e.shared;
    if (e.type === "feedback" && notes.has(e.ref)) {
      const n = notes.get(e.ref);
      n.feedback = (n.feedback || 0) + e.vote;
    }
    if (e.type === "review" && notes.has(e.ref)) {
      const n = notes.get(e.ref);
      n.status = e.status;
      if (e.status !== "accepted") n.shared = false;
      n.verified = e.status === "accepted";
      n.evidence = e.evidence;
      n.reviewed = e.at;
    }
  }
  return [...notes.values()];
}
export function collect(log, project, task, prompt, semantic, query) {
  const rows = log.all
    .filter((e) => e.project === project)
    .sort((a, b) => a.at - b.at);
  const shared = facts(
    log.all
      .filter(
        (e) =>
          e.project !== project &&
          ["note", "review", "share", "feedback"].includes(e.type),
      )
      .sort((a, b) => a.at - b.at),
  ).filter((n) => n.shared && n.status === "accepted");
  const notes = [
    ...shared,
    ...facts(rows).filter((n) => n.status === "accepted"),
  ];
  const dense = semantic?.scores(
    query,
    notes.map((n) => n.id),
    6,
  );
  const selected = rank(prompt, notes, 6, true, dense);
  for (const n of notes.filter((n) => n.tag === "Quy tắc").slice(-4))
    if (!selected.includes(n)) selected.push(n);
  const thread = rows.filter((e) => e.task === task);
  const checkpoint = thread.filter((e) => e.kind === "checkpoint").at(-1);
  const recent = thread
    .filter((e) => ["user", "answer", "import", "test"].includes(e.type))
    .slice(-8);
  const excerpts = [
    ...selected.map((e) => ({
      id: e.id,
      task: e.task,
      source:
        e.project === project ? e.tag : e.tag + " · dùng chung từ " + e.project,
      text: e.text.slice(0, 520),
    })),
    ...(checkpoint
      ? [
          {
            id: checkpoint.id,
            task,
            source: "Tiến độ",
            text: checkpoint.text.slice(0, 1000),
          },
        ]
      : []),
    ...recent.map((e) => ({
      id: e.id,
      task,
      source: e.type==="answer" && e.alias ? e.alias+" · "+e.source : e.source || e.type,
      text: e.text.slice(-900),
    })),
  ];
  return excerpts;
}
export function suggest(log, project, task, entry) {
  const lines = entry.text.split(/\r?\n/).slice(-150);
  for (const line of lines) {
    let match = line
      .replace(/[*#>_]/g, "")
      .trim()
      .match(
        /^(?:[-•]\s*)?(Quyết định|Bài học|Cần tránh|Tránh|Quy tắc|Kinh nghiệm|Lỗi|Giải pháp|Decision|Lesson|Avoid|Lưu ý|Nguyên nhân|Cách khắc phục|Đã chọn|Kết luận|Không nên|Ưu tiên|Tôi thích|Mình thích|Hãy nhớ|Root cause|Fix|Remember)\s*[:–-]\s*(.{5,600})$/iu,
      );
    if (!match) {
      const statement = line.trim().replace(/^[-•]\s*/, "");
      if (
        statement.length < 12 ||
        statement.length > 400 ||
        statement.endsWith("?")
      )
        continue;
      const category =
        /^(mình|tôi) (luôn |thường )?(ưu tiên|thích|muốn luôn)|^(từ giờ|lần sau|hãy nhớ|luôn luôn|i prefer|always remember) /i.test(
          statement,
        )
          ? "Quy tắc"
          : /^(không nên|đừng bao giờ|cần tránh|tránh dùng|never use) /i.test(
                statement,
              )
            ? "Cần tránh"
            : /^(đã quyết định|chốt dùng|thống nhất dùng|đã chọn|we decided) /i.test(
                  statement,
                )
              ? "Quyết định"
              : /^(đã khắc phục bằng|đã sửa bằng|bài học là|nguyên nhân là|cách giải quyết là|fixed by) /i.test(
                    statement,
                  )
                ? "Bài học"
                : null;
      if (!category) continue;
      match = [statement, category, statement];
    }
    const tag = /tránh|lỗi|avoid|không nên|nguyên nhân|root cause/i.test(
      match[1],
    )
      ? "Cần tránh"
      : /quyết định|decision|đã chọn/i.test(match[1])
        ? "Quyết định"
        : /quy tắc|ưu tiên|thích|hãy nhớ|remember/i.test(match[1])
          ? "Quy tắc"
          : "Bài học";
    const text = clean(match[2]);
    log.add(
      task,
      {
        project,
        type: "note",
        source: entry.source,
        ref: entry.id,
        text,
        tag,
        status: "candidate",
      },
      { id: stable(task + tag + norm(text)) },
    );
  }
}
export function checkpoint(log, project, task, text, base) {
  const rev = log.rows(task).filter((e) => e.kind === "checkpoint").length;
  if (base !== rev) {
    log.add(task, { project, type: "conflict", text: clean(text) });
    throw Error("Tiến độ đã đổi. Bản của bạn được giữ để đối chiếu.");
  }
  return log.add(
    task,
    { project, type: "progress", text: clean(text) },
    { kind: "checkpoint", base: rev },
  );
}
function messageParts(v) {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(messageParts).filter(Boolean).join("\n");
  if (v?.type === "thinking" || v?.type === "reasoning") return "";
  return (
    [v?.text, v?.parts, v?.content]
      .map((x) =>
        typeof x === "string" || Array.isArray(x) ? messageParts(x) : "",
      )
      .find(Boolean) || ""
  );
}
export function parseExport(input, source, alias, project) {
  if (
    ![
      "claude",
      "openai",
      "gemini",
      "claudecode",
      "codex",
      "antigravity",
    ].includes(source)
  )
    throw Error("Nguồn không hỗ trợ.");
  if (!alias?.trim()) throw Error("Cần bí danh tài khoản.");
  const raw = String(input).trim();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    try {
      data = raw
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => JSON.parse(line));
    } catch {
      throw Error("Cần tệp JSON hoặc JSONL hợp lệ.");
    }
  }
  const groups = new Map(),
    report = { skipped: 0, missing: 0, branches: 0 };
  const add = (thread, title, msg, position) => {
    const m = msg.message || msg;
    const text = clean(
      messageParts(m.content) ||
        messageParts(m.text) ||
        messageParts(m.title) ||
        messageParts(m.messageContent),
    );
    const role = m.author?.role || m.sender || m.role || m.type || "unknown";
    if (
      !text ||
      ["tool", "system", "developer", "thinking", "reasoning"].includes(role)
    ) {
      report.skipped++;
      return;
    }
    if (text.length > 1000000)
      throw Error("Một tin vượt 1 triệu ký tự. Hãy chia nhỏ trước khi nhập.");
    const key = stable(JSON.stringify([project, source, alias, thread]));
    const index = msg.id ?? m.uuid ?? m.id ?? position;
    const id = stable(JSON.stringify([key, index, text, role]));
    const titleText = clean(title || text).slice(0, 110);
    const parent = String(msg.parent || m.parent_message_uuid || "").slice(
      0,
      128,
    );
    const missing =
      (m.attachments?.length || m.files?.length || 0) +
      (m.content?.parts?.filter?.(
        (p) => typeof p === "object" && !messageParts(p),
      ).length || 0);
    report.missing += missing;
    const record = {
      task: key,
      id,
      project,
      type: "import",
      source,
      alias,
      title: titleText,
      role: clean(role).slice(0, 50),
      text,
      position: String(index).slice(0, 128),
      parent,
      missing,
      time: String(
        m.created_at || m.create_time || m.time || m.timestamp || "",
      ).slice(0, 50),
    };
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record);
  };
  const arr = Array.isArray(data) ? data : data?.conversations || [data];
  if (!Array.isArray(arr))
    throw Error("Không nhận diện được cấu trúc hội thoại.");
  for (const [i, conv] of arr.entries()) {
    if (!conv || typeof conv !== "object") {
      report.skipped++;
      continue;
    }
    const title = conv.name || conv.title;
    const thread = conv.uuid ||
      conv.conversation_id ||
      conv.id || [title, conv.created_at || conv.create_time || i];
    if (conv.mapping) {
      for (const [key, node] of Object.entries(conv.mapping)) {
        if (node.children?.length > 1)
          report.branches += node.children.length - 1;
        if (node.message) add(thread, title, { ...node, id: key }, key);
      }
    } else if (Array.isArray(conv.chat_messages || conv.messages)) {
      (conv.chat_messages || conv.messages).forEach((m, j) =>
        add(thread, title, m, j),
      );
    } else if (source === "gemini") {
      const t = conv.threadId || conv.titleUrl || conv.time || thread;
      add(
        t,
        title,
        { role: "user", text: conv.prompt || title, time: conv.time },
        0,
      );
      if (conv.response || conv.html || conv.content)
        add(
          t,
          title,
          {
            role: "assistant",
            text: messageParts(
              conv.response || conv.html || conv.content,
            ).replace(/<[^>]*>/g, " "),
            time: conv.time,
          },
          1,
        );
    } else {
      const item = conv.payload || conv.message || conv;
      if (["user", "assistant", "human"].includes(item.role || conv.type))
        add(
          conv.sessionId || conv.conversationId || "transcript",
          title,
          { ...item, id: conv.uuid || item.id, role: item.role || conv.type },
          i,
        );
      else report.skipped++;
    }
  }
  const rows = [...groups.values()].flat();
  if (!rows.length)
    throw Error(
      "Không tìm thấy tin nhắn đọc được. Chọn bản xuất JSON có nội dung.",
    );
  return { rows, report };
}
// Reconcile visible text with an export from the same service and conversation.
// Count occurrences rather than suppressing a user who deliberately repeated a reply.
export function distinctRows(log, rows) {
  if (!rows.some((e) => ["openai", "claude", "gemini"].includes(e.source)))
    return rows;
  const tasks = new Set(rows.map((r) => r.task)),
    seen = new Map(),
    incoming = new Map();
  const key = (e) =>
    e.task +
    "|" +
    (e.role === "human" ? "user" : e.role) +
    "|" +
    stable(e.text.trim());
  const via = rows[0]?.via;
  for (const e of log.events.values()) {
    if (!tasks.has(e.task) || e.type !== "import" || e.via === via) continue;
    const k = key(e);
    seen.set(k, (seen.get(k) || 0) + 1);
  }
  return rows.filter((e) => {
    const k = key(e),
      n = (incoming.get(k) || 0) + 1;
    incoming.set(k, n);
    return n > (seen.get(k) || 0);
  });
}
export function commit(log, rows) {
  let count = 0,
    blocked = 0;
  for (const e of distinctRows(log, rows)) {
    const { id, task, ...data } = e;
    if (log.deleted.has(task)) {
      blocked++;
      continue;
    }
    if (log.add(task, data, { id })) {
      count++;
      suggest(log, data.project, task, e);
    }
  }
  return { count, blocked };
}
export const uuid = () => randomUUID();
