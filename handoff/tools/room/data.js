// An invented Hub that answers like the real one. Changed from tests with window.hub.set().
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, now = Date.now();
let n = 0;
const uid = () => "00000000-0000-4000-8000-" + String(++n).padStart(12, "0");
const shop = "Website bán hàng";
export const accounts = [
  { id: uid(), agent: "codex", tag: "Mây", name: "Mây ☁️", method: "browser", enabled: true, primary: true, state: "ready", left: 41, reset: now + 2 * HOUR },
  { id: uid(), agent: "codex", tag: "Bơ", name: "Bơ 🥑", method: "token", enabled: true, state: "ready", left: 9, reset: now + HOUR },
  { id: uid(), agent: "antigravity", tag: "Mochi", name: "Mochi", method: "device", enabled: true, primary: true, state: "ready", left: 88 },
  { id: uid(), agent: "claudecode", tag: "Quế", name: "Quế", method: "api", enabled: true, state: "ready" },
  { id: uid(), agent: "gemini", tag: "Sen", name: "Sen", method: "api", enabled: true, state: "login" },
];
const [may, bo, mochi] = accounts;
const rows = {};
const tasks = [];
// Files by the id of their row: a table as Excel writes it, a picture, one that is gone.
const files = {}, base64 = (bytes) => btoa(String.fromCharCode(...bytes));
const table = "\uFEFFNhà cung cấp,20 GB,100 GB\r\nKho A,12000,58000\r\nKho B,15000,61000\r\n";
function talk(title, at, state, build, { project = shop, ...more } = {}) {
  const id = uid(), list = (rows[id] = []);
  const put = ({ file, ...v }) => {
    const e = { id: uid(), task: id, project, source: "", text: "", at, ...v };
    if (file) files[e.id] = file;
    list.push(e);
  };
  build(put);
  tasks.push({ id, title, at, state, version: 1, project, ...more });
  return id;
}
const by = (p) => ({ source: p.agent, alias: p.name });
const t1 = talk("Thêm mã giảm giá vào giỏ hàng", now - 50 * MIN, "saved", (put) => {
  put({ type: "user", text: "@Mây @Bơ @Mochi thêm mã giảm giá vào giỏ hàng, có kiểm thử cho trường hợp hết hạn và trùng mã.", people: ["Mây", "Bơ", "Mochi"] });
  put({ type: "start", run: "r1" });
  put({ type: "plan", run: "r1", ...by(may), text: "Thêm hàm áp mã giảm giá và bài kiểm thử", tuning: { model: "gpt-6.3-astra", effort: "high" }, steps: [
    { source: "codex", alias: may.name, task: "Viết hàm áp dụng mã giảm giá", write: true, paths: ["src/coupon.mjs"], tuning: { model: "gpt-6.2-sol", effort: "medium" } },
    { source: "codex", alias: bo.name, task: "Viết kiểm thử hết hạn, trùng mã", write: true, paths: ["tests/coupon.test.mjs"], tuning: { model: "gpt-6.2-sol", effort: "low" } },
    { source: "test", task: "node --test" },
    { source: "antigravity", alias: mochi.name, task: "Đối chiếu yêu cầu và cách làm tròn", review: true, tuning: { model: "gemini-4-carbon", effort: "high" } } ] });
  put({ type: "decision", run: "r1", state: "granted" });
  put({ type: "answer", run: "r1", ...by(may), text: "Thêm `applyCoupon(cart, code, now)`. Mã hết hạn trả về giỏ hàng cũ và lý do `expired`.", tuning: { model: "gpt-6.2-sol", effort: "medium" }, usage: { input: 15000, output: 1200, total: 16200 } });
  put({ type: "answer", run: "r1", ...by(bo), text: "Viết 6 bài kiểm thử: hợp lệ, hết hạn, trùng mã, giỏ rỗng, làm tròn, mã viết thường." });
  put({ type: "test", run: "r1", source: "test", ok: true, text: "# tests 6\n# pass 6\n# fail 0", report: { passed: 6, failed: 0, exit: 0 } });
  put({ type: "answer", run: "r1", ...by(mochi), text: "Đồng ý. Đúng yêu cầu, làm tròn theo đồng nhất quán ở cả hai nơi, giỏ rỗng không lỗi." });
  put({ type: "finish", run: "r1", state: "done", text: "6 bài kiểm thử đạt, Mochi đồng ý.", took: 221000, people: 3, turns: 5, saved: ["src/coupon.mjs", "tests/coupon.test.mjs"], save: "s1" });
});
const long = "**Khuyến nghị: lưu trữ đối tượng (tương thích S3), có CDN phía trước.** Dưới 50 GB thì chi phí gần như bằng không.\n\n| Cách | Chi phí | Phù hợp khi |\n|---|---|---|\n| Máy chủ hiện có | Không thêm phí | Dưới 5 GB ảnh |\n| Lưu trữ đối tượng | Theo GB | Ảnh tăng đều |\n| Dịch vụ ảnh | Theo lượt | Cần cắt, nén tự động |\n\n### Ba việc nên làm trước\n\n1. Đặt tên tệp theo mã băm để không trùng.\n2. Tạo hai cỡ ảnh khi tải lên.\n3. Giữ bản gốc ở nơi riêng.\n\n```js\nexport const key = (hash, size) => `products/${hash}/${size}.webp`;\n```\n\n> Giá có thể đổi theo khu vực, nên kiểm tra lại trước khi ký hợp đồng.\n\nCần mình viết luôn phần tải ảnh lên không?";
const t2 = talk("Nên lưu ảnh sản phẩm ở đâu?", now - 5 * HOUR, "done", (put) => {
  put({ type: "user", text: "Nên lưu ảnh sản phẩm ở đâu? So sánh giúp mình ba cách, ưu tiên chi phí thấp." });
  put({ type: "artifact", name: "bang-gia.csv", text: "Tệp đầu vào · bang-gia.csv", file: base64(new TextEncoder().encode(table)) });
  put({ type: "start", run: "r2" });
  put({ type: "answer", run: "r2", ...by(may), text: "Mình nhờ một trợ lý tra giá trong lúc đọc phần tải ảnh hiện có.", to: [{ tag: "Mây_1", name: "Tra giá lưu trữ" }], asks: [{ tag: "Mây_1", text: "Tra bảng giá lưu trữ đối tượng của ba nhà cung cấp phổ biến, tính cho 20 GB và 100 GB mỗi tháng.", tuning: { model: "gpt-6-luna", effort: "low" } }] });
  put({ type: "answer", run: "r2", ...by(may), helper: { tag: "Mây_1", name: "Tra giá lưu trữ", parent: "Mây" }, text: "Bảng giá: lưu trữ đối tượng tính theo GB và lượt tải; máy chủ hiện có thì không thêm phí nhưng tốn dung lượng.", tuning: { model: "gpt-6-luna", effort: "low" } });
  put({ type: "answer", run: "r2", ...by(may), conclusion: true, text: long, tuning: { model: "gpt-6.3-astra", effort: "high" }, reported: "gpt-6.3-astra", usage: { input: 31000, output: 1500, total: 32500 }, remembered: [{ id: "n2", text: "Ảnh sản phẩm lưu ở kho đối tượng, đặt tên theo mã băm." }] });
  put({ type: "artifact", run: "r2", name: "so-do.png", text: "Sơ đồ", file: "iVBORw0KGgo=" });
  put({ type: "artifact", run: "r2", name: "tep-cu.txt", text: "Tệp cũ" });
  put({ type: "finish", run: "r2", state: "done", text: "Hoàn tất.", took: 74000, people: 2, turns: 3 });
  put({ type: "user", text: "Viết luôn phần tải ảnh lên, giới hạn 5 MB mỗi ảnh nhé." });
  put({ type: "start", run: "r3" });
  put({ type: "answer", run: "r3", ...by(may), conclusion: true, text: "Được. Trước khi viết, mình cần biết hai điều:\n\n- Có cho tải nhiều ảnh cùng lúc không?\n- Ảnh nào làm ảnh đại diện?", tuning: { model: "gpt-6.3-astra", effort: "medium" } });
  put({ type: "finish", run: "r3", state: "done", text: "Hoàn tất.", took: 12000 });
});
const t3 = talk("Kiểm tra quyền của trang quản trị", now - 3 * DAY, "failed", (put) => {
  put({ type: "user", text: "Kiểm tra quyền của trang quản trị" });
  put({ type: "finish", state: "failed", error: "login", account: may.id, text: "Mây ☁️ cần đăng nhập lại." });
});
const t4 = talk("Thêm trang theo dõi đơn hàng", now - 20 * MIN, "partial", (put) => {
  put({ type: "user", text: "Thêm trang theo dõi đơn hàng cho khách, tra bằng số điện thoại.", people: ["Mây"] });
  put({ type: "start", run: "r5" });
  put({ type: "answer", run: "r5", ...by(may), text: "Viết trang tra cứu và hàm tìm đơn." });
  put({ type: "test", run: "r5", source: "test", ok: false, text: "✖ tìm đơn theo số điện thoại\n  expected: 2\n  actual: 1", report: { passed: 11, failed: 1, exit: 1 } });
  put({ type: "finish", run: "r5", state: "partial", text: "Chưa lưu, còn 1 bài kiểm thử không đạt.", missing: ["tests/order.test.mjs: “tìm đơn theo số điện thoại” cần 2 đơn nhưng chỉ có 1."], draft: "d1", took: 312000 });
});
const plan = {
  id: "p1", kind: "edit", summary: "Thêm bộ lọc theo thương hiệu và khoảng giá cho danh mục, kèm kiểm thử.",
  parts: [
    { name: may.name, tag: "Mây", agent: "codex", task: "Viết bộ lọc và nối vào trang danh mục", paths: ["src/filter.mjs", "src/catalog.mjs"] },
    { name: bo.name, tag: "Bơ", agent: "codex", task: "Viết kiểm thử cho khoảng giá và thương hiệu trống", paths: ["tests/filter.test.mjs"] },
  ],
  added: ["src/filter.mjs", "tests/filter.test.mjs"], reviewers: [{ name: "Mochi", agent: "antigravity" }], turns: 8,
};
const t5 = talk("Lọc danh mục theo thương hiệu", now - 4 * MIN, "approval", (put) => {
  put({ type: "user", text: "Thêm bộ lọc theo thương hiệu và khoảng giá cho trang danh mục." });
  put({ type: "start", run: "r6" });
  put({ type: "answer", run: "r6", ...by(may), conclusion: true, text: "Mình đã đọc trang danh mục. Bộ lọc nên là một hàm riêng để dễ kiểm thử, trang chỉ gọi hàm đó. Kế hoạch gồm ba tệp ở bên dưới." });
  put({ type: "plan", run: "r6", ...by(may), text: plan.summary, steps: [
    { source: "codex", alias: may.name, task: "Viết bộ lọc và nối vào trang danh mục", write: true, paths: ["src/filter.mjs", "src/catalog.mjs"] },
    { source: "codex", alias: bo.name, task: "Viết kiểm thử", write: true, paths: ["tests/filter.test.mjs"] },
    { source: "antigravity", alias: "Mochi", task: "Phản biện", review: true } ] });
  put({ type: "finish", run: "r6", state: "approval", ref: "p1", text: "Chờ bạn duyệt." });
});
const t6 = talk("Rà soát phần đăng nhập", now - 2 * MIN, "working", (put) => {
  put({ type: "user", text: "@Mây @Mochi rà soát phần đăng nhập, tìm chỗ phiên không hết hạn.", people: ["Mây", "Mochi"] });
  put({ type: "start", run: "r7" });
});
const running = {
  [t6]: {
    run: "r7", kind: "room", since: now - 74000, stage: "Mây đang tổng hợp", source: "codex", partial: "", step: "", canSay: true,
    live: { tag: "Mây", name: may.name, agent: "codex", text: "Phiên đăng nhập có **hai chỗ** cần sửa:\n\n1. Đổi mật khẩu không thu hồi phiên cũ.\n2. Phiên làm mới được kéo dài vô hạn, vì mỗi lần" },
    crew: { used: 4, limit: 12, members: [
      { tag: "Mây", name: may.name, agent: "codex", role: "lead", state: "working", step: "Đang viết kết luận", partial: "", tuning: { model: "gpt-6.3-astra", effort: "high" }, since: now - 16000 },
      { tag: "Mây_1", name: "Tìm lỗi phiên", agent: "codex", role: "helper", parent: "Mây", state: "done", step: "", partial: "", tuning: { model: "gpt-6.3-astra", effort: "xhigh" } },
      { tag: "Mochi", name: "Mochi", agent: "antigravity", role: "member", state: "working", step: "Đang đọc src/login.mjs", partial: "", since: now - 42000 },
      { tag: "Mochi_1", name: "Liệt kê tệp liên quan", agent: "antigravity", role: "helper", parent: "Mochi", state: "waiting", waitingFor: ["Mây"], step: "", partial: "" } ] },
  },
};
for (const [title, ago, state] of [
  ["Vì sao trang thanh toán chậm?", 26 * HOUR, "done"], ["Soạn chính sách đổi trả", 2 * DAY, "done"], ["Đổi màu nút mua hàng", 6 * DAY, "saved"],
  ["Danh mục sản phẩm nhiều cấp, có lọc theo thương hiệu và khoảng giá", 9 * DAY, "done"], ["Gợi ý tên miền", 15 * DAY, "done"] ])
  talk(title, now - ago, state, (put) => { put({ type: "user", text: title }); put({ type: "answer", ...by(may), text: "Đã trả lời.", conclusion: true }); put({ type: "finish", state: "done", text: "Hoàn tất." }); });
for (const [title, ago] of [["Kế hoạch ra mắt (từ ChatGPT)", 30 * DAY], ["So sánh khung giao diện", 41 * DAY]])
  talk(title, now - ago, "imported", (put) => { put({ type: "import", role: "user", source: "chatgpt", text: title }); put({ type: "import", role: "assistant", source: "chatgpt", text: "Nội dung nhập." }); }, { imported: true });
const other = "Thử nhóm";
const t7 = talk("Chọn nơi lưu ảnh đại diện", now - 3 * DAY, "done", (put) => {
  put({ type: "user", text: "Ảnh đại diện của nhóm lưu ở đâu?" });
  put({ type: "answer", ...by(mochi), conclusion: true, text: "Lưu trữ cùng kho đối tượng với ảnh sản phẩm, trong thư mục riêng." });
  put({ type: "finish", state: "done", text: "Hoàn tất." });
}, { project: other });
const notes = [
  { id: "n1", text: "Giá luôn lưu bằng số nguyên theo đồng, không dùng số thực.", always: true, shared: true, project: shop, at: now - 9 * DAY, by: "Bạn" },
  { id: "n2", text: "Ảnh sản phẩm lưu ở kho đối tượng, đặt tên theo mã băm.", always: false, shared: false, project: shop, task: t2, at: now - 5 * HOUR, by: may.name },
  { id: "n3", text: "Không gọi lại truy vấn giỏ hàng trong từng thành phần giao diện.", always: false, shared: false, project: shop, at: now - 2 * DAY, by: "Bạn" },
  { id: "n4", text: "Kiểm thử mã giảm giá phải truyền thời điểm, không dùng giờ hệ thống.", always: false, shared: false, project: shop, at: now - DAY, by: bo.name, wait: true },
  { id: "n5", text: "Nút chính luôn đặt bên phải.", always: false, shared: false, project: shop, at: now - DAY, by: "Mochi", wait: true },
];
const dropped = [
  { id: "n6", text: "Tên biến viết bằng tiếng Việt không dấu.", always: false, shared: false, project: shop, at: now - 20 * DAY, by: "Bạn", removed: now - 40 * MIN },
  { id: "n7", text: "Báo giá luôn gồm thuế.", always: true, shared: true, project: other, at: now - 30 * DAY, by: "Bạn", removed: now - 6 * DAY },
];
const machines = [
  { id: "m1", name: "PC-01", live: true, works: true, files: 42, waiting: 0, at: now },
  { id: "m2", name: "LAPTOP-02", live: true, works: false, files: 42, waiting: 0, at: now },
];
export const state = {
  ids: { t1, t2, t3, t4, t5, t6, t7 },
  shop,
  view: { projects: ["Cá nhân", shop, other], hidden: [], accounts, models: { codex: { model: "gpt-6.3-astra", effort: "medium" } }, autoModel: true, target: "cloud", machines, tasks, notes, dropped, online: true, pending: 0, importing: 0, sourceIssues: 0, queued: 0, issue: "", last: now, device: "", folder: "", capture: false, alias: "", gemini: false },
  rows, running, approvals: { [t5]: plan }, calls: [], version: 1, wait: [], fail: null, plan,
  set(change) { change?.(state); state.version++; for (const w of state.wait.splice(0)) w(); },
};
export async function answer(op, a = {}) {
  state.calls.push({ op, ...a });
  if (state.fail) throw state.fail;
  if (op === "view") {
    if (a.seen?.v === state.version && a.seen.k === a.project + a.task) await new Promise((ok) => { state.wait.push(ok); setTimeout(ok, 20000); });
    const v = structuredClone({ ...state.view, seen: { v: state.version, k: a.project + a.task }, rows: rows[a.task] || [], running: running[a.task] || null, approval: state.approvals[a.task] || null });
    v.tasks = v.tasks.filter((t) => t.project === a.project);
    for (const part of ["notes", "dropped"]) v[part] = v[part].filter((x) => x.shared || x.project === a.project);
    return v;
  }
  if (op === "hybrid" && a.action === "configure") return state.set((s) => Object.assign(s.view, { target: a.target, targetName: "" })), { ok: true };
  if (op === "hybrid") return {
    profiles: [], routes: {}, cli: [], devices: [], revision: "1", files: a.project === shop ? [{ path: "src/cart.mjs", bytes: 640, hash: "1" }] : [],
    local: { id: a.project, name: "", device: "", target: state.view.target },
  };
  if (op === "search") {
    const hits = [
      { task: t2, title: "Nên lưu ảnh sản phẩm ở đâu?", id: rows[t2].find((e) => e.helper).id, at: now - 5 * HOUR, project: shop, text: "…lưu trữ đối tượng tính theo GB và lượt tải; máy chủ hiện có thì không thêm phí…" },
      { task: t7, title: "Chọn nơi lưu ảnh đại diện", id: rows[t7][1].id, at: now - 3 * DAY, project: other, text: "Lưu trữ cùng kho đối tượng với ảnh sản phẩm, trong thư mục riêng." } ];
    return { hits: hits.filter((h) => (a.all || h.project === a.project) && (!/zzz/.test(a.text))) };
  }
  if (op === "artifact") {
    if (state.hold) await state.hold;
    if (!files[a.ref]) throw Error("Không tìm thấy tệp.");
    return { name: Object.values(rows).flat().find((e) => e.id === a.ref).name, data: files[a.ref] };
  }
  if (op === "project") {
    state.set((s) => s.view.projects.includes(a.project) || s.view.projects.push(a.project));
    return { project: a.project };
  }
  // On its way to another machine: `take` says whether it can still be taken back.
  if (op === "stop" && state.take) return state.take();
  if (op === "changes") return { files: [
    { path: "src/cart.mjs", before: "import { money } from './money.mjs';\n\n// Tổng tiền của giỏ hàng.\nexport function total(list) {\n  let sum = 0;\n  for (const item of list) {\n    sum += item.price * item.qty;\n  }\n  return money(sum);\n}\n\nexport function count(list) {\n  return list.reduce((n, item) => n + item.qty, 0);\n}\n", after: "import { money } from './money.mjs';\nimport { discount } from './coupon.mjs';\n\n// Tổng tiền của giỏ hàng, sau khi trừ mã giảm giá.\nexport function total(list, code, now) {\n  let sum = 0;\n  for (const item of list) {\n    sum += item.price * item.qty;\n  }\n  return money(sum - discount(sum, code, now));\n}\n\nexport function count(list) {\n  return list.reduce((n, item) => n + item.qty, 0);\n}\n" },
    { path: "src/coupon.mjs", before: null, after: "export function discount(sum, code, now) {\n  if (!code || code.until < now) return 0;\n  return Math.floor((sum * code.percent) / 100);\n}\n" } ], problems: a.id && state.draft ? ["Bài kiểm thử “tìm đơn theo số điện thoại” không đạt."] : undefined };
  if (op === "run" || op === "say") {
    if (state.hold) await state.hold;
    const id = a.task || uid();
    state.set((s) => {
      if (!rows[id]) { rows[id] = []; tasks.unshift({ id, title: a.text.slice(0, 60), at: Date.now(), state: "working", version: 1, project: a.project }); }
      const more = op === "say" ? { live: true, run: s.running[id]?.run, sentTo: a.to || "Mây" } : { people: (a.members || []).map((m) => accounts.find((p) => p.id === m)?.tag) };
      rows[id].push({ id: a.id, type: "user", text: a.text, task: id, project: a.project, at: Date.now(), source: "", ...more });
    });
    return op === "say" ? { ok: true } : { task: id, id: a.id };
  }
  if (op === "note") { state.set((s) => { if (a.remove !== undefined) { const [from, to] = a.remove ? ["notes", "dropped"] : ["dropped", "notes"], n = s.view[from].find((x) => x.id === a.id); s.view[from] = s.view[from].filter((x) => x !== n); if (n) s.view[to] = [{ ...n, removed: a.remove ? Date.now() : undefined }, ...s.view[to]]; } else if (a.ids) s.view.notes = s.view.notes.flatMap((x) => (a.ids.includes(x.id) ? (a.use ? [{ ...x, wait: false }] : []) : [x])); else if (a.id) s.view.notes = s.view.notes.map((x) => (x.id === a.id ? { ...x, ...a } : x)); else s.view.notes = [{ id: uid(), text: a.text, always: !!a.always, shared: false, project: a.project, at: Date.now(), by: "Bạn" }, ...s.view.notes]; }); return { id: state.view.notes[0]?.id }; }
  return { ok: true };
}
