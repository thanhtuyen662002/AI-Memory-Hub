import { norm, facts, words } from "./memory.mjs";
export const taxonomy = [
  [
    "Kỹ thuật / Kiểm thử",
    "test|kiem thu|playwright|coverage|regression|kiem tra loi|kiem thu lai|node test",
  ],
  [
    "Kỹ thuật / Hạ tầng",
    "vps|oracle|deploy|trien khai|docker|hosting|ssh|server|may chu|nginx",
  ],
  [
    "Kỹ thuật / Giao diện",
    "ui|ux|giao dien|responsive|mau sac|css|thiet ke|bo cuc|figma|font",
  ],
  [
    "Kỹ thuật / Dữ liệu",
    "sqlite|postgres|database|sql|du lieu|migration|schema|co so du lieu",
  ],
  [
    "Kỹ thuật / Lập trình",
    "python|node|typescript|git|bug|debug|lap trinh|code|ham|api|backend",
  ],
  [
    "AI & cộng tác / Bộ nhớ",
    "bo nho|ngu canh|dong bo|kien thuc|memory|mcp|hoi thoai|lich su|checkpoint",
  ],
  [
    "AI & cộng tác / Tác nhân",
    "claude|gemini|chatgpt|antigravity|codex|agent|ai|prompt",
  ],
  [
    "Vận hành / An toàn",
    "bao mat|mat khau|secret|khoa|quyen|xac thuc|dang nhap|private|security|phan quyen",
  ],
  [
    "Vận hành / Sao lưu",
    "sao luu|phuc hoi|backup|khoi phuc|restore|chuyen may|doi may",
  ],
  [
    "Sáng tạo / Hình ảnh",
    "tao anh|hinh anh|minh hoa|logo|hinh nen|poster|image|thumbnail|banner",
  ],
  [
    "Sáng tạo / Nội dung",
    "viet bai|noi dung|dich thuat|kich ban|video|truyen|van ban|bai viet",
  ],
  [
    "Công việc / Kế hoạch",
    "ke hoach|lich trinh|deadline|lo trinh|roadmap|tien do|phan cong",
  ],
  [
    "Công việc / Kinh doanh",
    "kinh doanh|khach hang|doanh thu|ban hang|marketing|ngan sach|quang cao|chi phi",
  ],
  [
    "Cá nhân / Thói quen",
    "thoi quen|so thich|toi thich|minh thich|gia dinh|uu tien|ca nhan",
  ],
].map(([path, patterns]) => [path, patterns.split("|")]);
export function classify(text) {
  const t = " " + norm(text) + " ";
  let best = 0,
    path = "Chưa phân loại";
  for (const [label, patterns] of taxonomy) {
    const score = patterns.reduce(
      (n, w) => n + (t.includes(" " + w + " ") ? (w.includes(" ") ? 2 : 1) : 0),
      0,
    );
    if (score > best) {
      best = score;
      path = label;
    }
  }
  return path;
}
export function knowledge(rows, query = "", filter = "all", semantic = {}) {
  const byTask = new Map();
  const ensure = (e) => {
    if (!byTask.has(e.task))
      byTask.set(e.task, {
        id: e.task,
        at: e.at,
        title: e.title || "",
        source: e.source,
        alias: e.alias,
        notes: [],
        count: 0,
        sample: "",
        found: false,
      });
    return byTask.get(e.task);
  };
  const q = norm(query);
  for (const e of rows) {
    if (
      ![
        "user",
        "answer",
        "import",
        "request",
        "note",
        "rename",
        "branch",
        "test",
      ].includes(e.type)
    )
      continue;
    const t = ensure(e);
    if (e.type === "branch") {
      t.branch = e.path;
      continue;
    }
    if (e.type === "rename") {
      t.title = e.text;
      continue;
    }
    if (e.type === "note") continue;
    if (!t.ref) t.ref = e.id;
    if (t.sample.length < 4500) t.sample += " " + (e.text || "").slice(0, 700);
    if (q && norm(e.text).includes(q)) t.found = true;
    t.count++;
    t.at = Math.max(t.at, e.at);
  }
  for (const n of facts(rows)) {
    const t = ensure(n);
    t.notes.push({
      id: n.id,
      ref: n.ref,
      text: n.text,
      tag: n.tag,
      status: n.status,
      shared: !!n.shared,
      feedback: n.feedback || 0,
      source: n.source,
    });
  }
  const items = [];
  for (const t of byTask.values()) {
    t.path =
      t.branch ||
      classify(
        t.title +
          " " +
          t.sample +
          " " +
          t.notes
            .map((n) => n.text)
            .join(" ")
            .slice(0, 2048),
      );
    const guess = semantic.paths?.get(t.id);
    if (!t.branch && guess && t.path === "Chưa phân loại") {
      t.path = guess;
      t.inferred = true;
    }
    const hit = semantic.hits?.get(t.id);
    const matches =
      !q ||
      t.found ||
      norm(
        [
          t.title,
          t.path,
          t.alias,
          t.source,
          ...t.notes.map((n) => n.text),
        ].join(" "),
      ).includes(q);
    if (
      (matches || hit) &&
      (filter === "all" ||
        t.notes.some((n) =>
          filter === "shared"
            ? n.shared && n.status === "accepted"
            : n.status === filter,
        ))
    ) {
      if (hit) {
        t.relevance = hit.score;
        t.concept = !matches;
        if (hit.ref) t.ref = hit.ref;
      }
      t.excerpt = hit?.text || t.sample.trim().slice(0, 250);
      delete t.found;
      delete t.sample;
      items.push(t);
    }
  }
  return items.sort(
    (a, b) => (b.relevance || 0) - (a.relevance || 0) || b.at - a.at,
  );
}
export function branchPath(v) {
  if (typeof v !== "string") throw Error("Tên nhánh không hợp lệ.");
  if (!v.trim()) return "";
  const parts = v.split("/").map((x) => x.trim());
  if (parts.some((x) => !x || x.length > 60) || parts.length > 5)
    throw Error("Dùng từ 1 đến 5 cấp, mỗi cấp tối đa 60 ký tự.");
  return parts.join(" / ");
}
