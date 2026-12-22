// A Hub with invented data, for looking at every screen. Never touches real rooms.
// Usage from another script: const d = await demo({ root, port }); await d.close();
import "./guard.mjs";
import { createServer } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { pathToFileURL } from "node:url";

const uuid = randomUUID;
const MIN = 60000, HOUR = 3600000, DAY = 86400000;
export const people = [
  ["Mây ☁️", "codex", "browser", [{ name: "5 giờ", remaining: 72, reset: 2 * HOUR }, { name: "7 ngày", remaining: 41, reset: 3 * DAY }]],
  ["Bơ 🥑", "codex", "token", [{ name: "5 giờ", remaining: 9, reset: 1.2 * HOUR }, { name: "7 ngày", remaining: 63, reset: 4 * DAY }]],
  ["Mochi", "antigravity", "device", [{ name: "Gemini", remaining: 88, reset: 5 * HOUR }, { name: "Claude", remaining: 100, reset: 5 * HOUR }]],
  ["Quế", "claudecode", "api", []],
  ["Sen", "gemini", "api", []],
];
const hubBlock = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";

export async function demo({ root = process.cwd(), port = 0 } = {}) {
  const from = (p) => import(pathToFileURL(join(root, p)).href);
  const { createPortal, digest } = await from("enterprise/service.mjs");
  const { web } = await from("enterprise/http.mjs");
  const { rooms } = await from("enterprise/rooms.mjs");
  const { Engine } = await from("server/engine.mjs");
  const { stable } = await from("agent/log.mjs");
  const dir = mkdtempSync(join(tmpdir(), "finora-demo-"));
  const ticket = randomBytes(32).toString("hex"), origin = "http://127.0.0.1", now = Date.now();
  const profiles = people.map(([name, agent, method, limits]) => ({
    id: uuid(), name, agent, method, state: "ready", created: now - 9 * DAY, checked: now - 40000,
    ...(method === "api" && { key: "sample-key-not-real" }),
    limits: limits.map((l) => ({ ...l, reset: now + l.reset })),
  }));
  const gates = { helpers: Promise.withResolvers(), edits: Promise.withResolvers(), review: Promise.withResolvers() };
  const calls = [];
  const engine = new Engine(dir, randomBytes(32).toString("hex"), async (opts, seat, prompt) => {
    const who = profiles.find((p) => p.id === basename(opts.home))?.name;
    calls.push({ who, prompt, tuning: opts.models?.[opts.id] || {} });
    const usage = { input: 18200, cached: 12100, output: 940, total: 19140 };
    if (opts.id === "test") return { ok: true, text: "# tests 6\n# pass 6\n# fail 0", report: { complete: true, exit: 0, failed: 0, passed: 6 } };
    if (prompt.includes("TEAM_PLAN")) return { usage, text: JSON.stringify({
      work: [
        { member: "a1", task: "Viết hàm tính tổng giỏ hàng, làm tròn theo đồng", paths: ["src/cart.mjs"], model: "gpt-6.2-sol", effort: "medium" },
        { member: "a2", task: "Viết kiểm thử cho giảm giá và số lượng", paths: ["tests/cart.test.mjs"], model: "gpt-6.3-astra", effort: "high" },
      ],
      reviews: [{ member: "a3", task: "Đối chiếu cách làm tròn và giỏ hàng rỗng", effort: "high" }],
    }) };
    if (prompt.includes("TEAM_EDIT")) {
      seat.step = "Đang soạn thay đổi";
      await gates.edits.promise;
      const [path, after] = who.startsWith("Mây") ? ["src/cart.mjs", "export const total=(l)=>l.reduce((s,i)=>s+i.price*i.qty,0);\n"] : ["tests/cart.test.mjs", "import '../src/cart.mjs';\n"];
      return { usage, text: JSON.stringify({ note: "Đã viết " + path, edits: [{ path, before: "", after }] }) };
    }
    if (prompt.includes("TEAM_REVIEW")) return await gates.review.promise, { usage, text: '{"ok":true,"note":"Đúng yêu cầu, có đủ trường hợp giỏ rỗng."}' };
    if (prompt.includes(", trợ lý do ")) {
      seat.step = "Đang xử lý · Lệnh · rg login";
      seat.partial = "Đã đọc 14 tệp. Đang đối chiếu luồng làm mới phiên.";
      await gates.helpers.promise;
      return { usage, text: "Phiên hết hạn sau 12 giờ, chưa thu hồi khi đổi mật khẩu." };
    }
    if (prompt.includes("Rà soát phần đăng nhập")) return { usage, text: "Mình chia hai phần làm song song." + hubBlock({ spawn: [
      { name: "Tìm lỗi phiên", task: "Đọc luồng phiên đăng nhập", account: "a2", model: "gpt-6.3-astra", effort: "xhigh" },
      { name: "Liệt kê tệp liên quan", task: "Liệt kê tệp", model: "gpt-6-luna", effort: "low" },
    ] }) };
    return { usage, text: "Đã nhận. Mình sẽ báo lại khi xong." };
  });
  let hubRooms, beat, init = false;
  const portal = createPortal(dir, randomBytes(32), (d, k, db) => (hubRooms = rooms(d, k, db, async (actor, a) => {
    if (!init) {
      init = true;
      const s = engine.scope(actor);
      s.save("profiles", profiles);
      const project = "work-" + (await from("server/files.mjs")).digest("Website bán hàng");
      s.save(project, [
        { path: "package.json", text: '{"type":"module"}' }, { path: "README.md", text: "# Website bán hàng\n" },
        { path: "src/product.mjs", text: "export const list=[];\n" }, { path: "src/login.mjs", text: "export const login=()=>{};\n" },
        { path: "tests/product.test.mjs", text: "import '../src/product.mjs';\n" },
      ]);
      s.save("routes", { [project]: { codex: { primary: profiles[0].id, backup: "" }, antigravity: { primary: profiles[2].id, backup: "" } } });
    }
    try {
      return Response.json(await engine.handle(actor, a));
    } catch (e) {
      return Response.json({ error: e.message }, { status: 400 });
    }
  })));
  portal.bootstrap("chu@finora.test", digest(ticket));
  const pub = join(root, process.env.HUB_OUT || ".local/enterprise", "public");
  const inner = web(portal, pub, origin);
  // Read the page from disk each time, so a new build shows after a reload.
  const mime = { html: "text/html; charset=utf-8", js: "text/javascript", css: "text/css", svg: "image/svg+xml", woff2: "font/woff2" };
  const srv = createServer((req, res) => {
    const me = "127.0.0.1:" + srv.address().port;
    if (req.headers.host === me || req.headers.host === "localhost:" + srv.address().port) req.headers.host = "127.0.0.1";
    if (req.headers.origin?.endsWith(":" + srv.address().port)) req.headers.origin = origin;
    const name = req.url === "/" ? "index.html" : req.url.slice(1);
    if (req.method === "GET" && /^[\w.-]+$/.test(name) && existsSync(join(pub, name))) {
      res.writeHead(200, {
        "Content-Type": mime[name.split(".").at(-1)] || "application/octet-stream", "Cache-Control": "no-store",
        "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self' http://127.0.0.1:1455; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
      });
      return res.end(readFileSync(join(pub, name)));
    }
    inner.emit("request", req, res);
  });
  srv.listen(port, "127.0.0.1");
  await once(srv, "listening");
  const url = origin + ":" + srv.address().port;

  // Conversations, notes and machines, written straight into the room.
  const seed = () => {
    const r = hubRooms.room("chu@finora.test"), log = r.hub.log;
    const shop = "Website bán hàng", [may, bo, mochi] = profiles;
    const labels = [may, bo, mochi].map((p) => ({ tag: p.name.replace(/\s/g, ""), name: p.name, agent: p.agent }));
    const put = (task, project, at, data, opt) => log.add(task, { project, at, ...data }, opt);
    log.add(stable("workspace:" + shop), { project: shop, type: "project", at: now - 20 * DAY }, { id: stable("workspace:" + shop) });
    log.add(stable("workspace:Thử nhóm"), { project: "Thử nhóm", type: "project", at: now - 6 * DAY }, { id: stable("workspace:Thử nhóm") });

    // 1. A finished team build.
    const t1 = uuid(), run1 = uuid(); let at = now - 50 * MIN;
    const flow = ["codex", "codex", "antigravity"];
    put(t1, shop, at, { type: "user", source: "Bạn", alias: "Chính", title: "Thêm mã giảm giá vào giỏ hàng", text: "@Mây @Bơ @Mochi thêm mã giảm giá vào giỏ hàng, có kiểm thử cho trường hợp hết hạn và trùng mã.", flow, mentionLabels: labels, teamMembers: [may.id, bo.id, mochi.id], turnLimit: 8 });
    put(t1, shop, (at += 20000), { type: "plan", source: "codex", alias: may.name, run: run1, usage: { input: 21000, cached: 9000, output: 800, total: 21800 }, tuning: { model: "gpt-6.3-astra", effort: "high" }, steps: [
      { source: "codex", alias: may.name, task: "Viết hàm áp dụng mã giảm giá", write: true, paths: ["src/coupon.mjs"], tuning: { model: "gpt-6.2-sol", effort: "medium" } },
      { source: "codex", alias: bo.name, task: "Viết kiểm thử hết hạn, trùng mã", write: true, paths: ["tests/coupon.test.mjs"], tuning: { model: "gpt-6.2-sol", effort: "low" } },
      { source: "test", task: "node --test" },
      { source: "antigravity", alias: mochi.name, task: "Đối chiếu yêu cầu và cách làm tròn", review: true, tuning: { model: "gemini-4-carbon", effort: "high" } },
    ] });
    put(t1, shop, (at += 40000), { type: "step", source: "codex", run: run1, text: "Đã duyệt bản nháp · src/coupon.mjs, tests/coupon.test.mjs" });
    put(t1, shop, (at += 50000), { type: "answer", source: "codex", alias: may.name, run: run1, tuning: { model: "gpt-6.2-sol", effort: "medium" }, usage: { input: 15000, cached: 8000, output: 1200, total: 16200 }, text: "Thêm `applyCoupon(cart, code, now)`. Mã hết hạn trả về giỏ hàng cũ và lý do `expired`." });
    put(t1, shop, (at += 9000), { type: "answer", source: "codex", alias: bo.name, run: run1, tuning: { model: "gpt-6.2-sol", effort: "low" }, usage: { input: 9000, cached: 4000, output: 700, total: 9700 }, text: "Viết 6 bài kiểm thử: hợp lệ, hết hạn, trùng mã, giỏ rỗng, làm tròn, mã viết thường." });
    put(t1, shop, (at += 4000), { type: "test", source: "test", run: run1, ok: true, text: "# tests 6\n# pass 6\n# fail 0", report: { complete: true, exit: 0, failed: 0, passed: 6 } });
    put(t1, shop, (at += 30000), { type: "answer", source: "antigravity", alias: mochi.name, run: run1, tuning: { model: "gemini-4-carbon", effort: "high" }, usage: { input: 24000, cached: 0, output: 500, total: 24500 }, text: "Đồng ý · Đúng yêu cầu. Làm tròn theo đồng nhất quán ở cả hai nơi, giỏ rỗng không lỗi." });
    put(t1, shop, (at += 1000), { type: "progress", cloud: true, revision: "r1", text: "Yêu cầu · Thêm mã giảm giá vào giỏ hàng\nKiểm thử và phản biện đạt. Đã lưu trên VPS · src/coupon.mjs, tests/coupon.test.mjs" }, { kind: "checkpoint", base: 0 });
    put(t1, shop, (at += 1000), { type: "finish", state: "done", run: run1, text: "Kiểm thử và phản biện đạt. Đã lưu trên VPS · src/coupon.mjs, tests/coupon.test.mjs" });

    // 2. A long answer with formatting, from a lead with a helper.
    const t2 = uuid(), run2 = uuid(); at = now - 5 * HOUR;
    put(t2, shop, at, { type: "user", source: "Bạn", alias: "Chính", title: "Nên lưu ảnh sản phẩm ở đâu?", text: "Nên lưu ảnh sản phẩm ở đâu? So sánh giúp mình ba cách, ưu tiên chi phí thấp.", flow: ["codex"] });
    put(t2, shop, (at += 3000), { type: "start", source: "codex", flow: ["codex"], run: run2, write: false, context: [], text: "Bắt đầu · tối đa 10 lượt" });
    put(t2, shop, (at += 26000), { type: "answer", source: "codex", alias: may.name, helper: { tag: "Mây_1", name: "Tra giá lưu trữ", parent: "Mây" }, run: run2, teamTurn: 2, tuning: { model: "gpt-6-luna", effort: "low" }, usage: { input: 6000, cached: 1000, output: 400, total: 6400 }, text: "Bảng giá: lưu trữ đối tượng tính theo GB và lượt tải; máy chủ hiện có thì không thêm phí nhưng tốn dung lượng." });
    put(t2, shop, (at += 21000), { type: "answer", source: "codex", alias: may.name, run: run2, teamTurn: 3, tuning: { model: "gpt-6.3-astra", effort: "high" }, reported: "gpt-6.3-astra", usage: { input: 31000, cached: 20000, output: 1500, total: 32500 }, text: "**Khuyến nghị: lưu trữ đối tượng (S3 tương thích), có CDN phía trước.** Dưới 50 GB thì chi phí gần như bằng không.\n\n| Cách | Chi phí | Phù hợp khi |\n|---|---|---|\n| Máy chủ hiện có | Không thêm phí | Dưới 5 GB ảnh |\n| Lưu trữ đối tượng | Theo GB | Ảnh tăng đều |\n| Dịch vụ ảnh | Theo lượt | Cần cắt, nén tự động |\n\nBa việc nên làm trước:\n\n1. Đặt tên tệp theo mã băm để không trùng.\n2. Tạo hai cỡ ảnh khi tải lên.\n3. Giữ bản gốc ở nơi riêng.\n\n```js\nexport const key = (hash, size) => `products/${hash}/${size}.webp`;\n```\n\nBài học: đặt tên ảnh theo mã băm để trình duyệt nhớ được lâu dài." });
    put(t2, shop, (at += 1000), { type: "progress", cloud: true, revision: "r1", text: "Yêu cầu · Nên lưu ảnh sản phẩm ở đâu?\nKết quả · Chọn lưu trữ đối tượng, đặt tên theo mã băm." }, { kind: "checkpoint", base: 0 });
    put(t2, shop, (at += 1000), { type: "finish", state: "done", run: run2, text: "Hoàn tất · 2 AI, 3 lượt." });

    // 3–9. Other conversations, for the list.
    for (const [title, ago, state, text] of [
      ["Vì sao trang thanh toán chậm?", 26 * HOUR, "done", "Truy vấn giỏ hàng chạy lại ba lần mỗi trang."],
      ["Soạn chính sách đổi trả", 2 * DAY, "done", "Đã soạn bản một trang, giọng thân thiện."],
      ["Kiểm tra quyền của trang quản trị", 3 * DAY, "failed", "Đã chạm hạn mức. Chờ đặt lại hoặc chọn tài khoản khác."],
      ["Đổi màu nút mua hàng", 6 * DAY, "done", "Đã đổi sang màu có độ tương phản 4,9."],
      ["Danh mục sản phẩm nhiều cấp, có lọc theo thương hiệu và khoảng giá", 9 * DAY, "done", "Dùng bảng quan hệ cha con."],
      ["Gợi ý tên miền", 15 * DAY, "done", "Năm tên ngắn, dễ đọc."],
    ]) {
      const t = uuid(); let when = now - ago;
      put(t, shop, when, { type: "user", source: "Bạn", alias: "Chính", title, text: title, flow: ["codex"] });
      put(t, shop, (when += 30000), { type: "answer", source: "codex", alias: may.name, text, usage: { input: 5000, cached: 0, output: 200, total: 5200 }, tuning: {} });
      put(t, shop, (when += 1000), { type: "finish", state, text: state === "done" ? "Đã nhận kết quả các bước." : text });
    }
    // Notes.
    for (const [tag, text, status, shared] of [
      ["Quy tắc", "Giá luôn lưu bằng số nguyên theo đồng, không dùng số thực.", "accepted", true],
      ["Quyết định", "Dùng lưu trữ đối tượng cho ảnh sản phẩm, đặt tên theo mã băm.", "accepted", false],
      ["Cần tránh", "Không gọi lại truy vấn giỏ hàng trong từng thành phần giao diện.", "accepted", false],
      ["Bài học", "Kiểm thử mã giảm giá phải truyền thời điểm, không dùng giờ hệ thống.", "candidate", false],
    ]) {
      const id = uuid();
      put(t1, shop, now - 40 * MIN, { type: "note", title: "Ghi chú", text, tag, source: status === "candidate" ? "codex" : "Bạn", status, verified: status === "accepted" }, { id });
      if (shared) put(t1, shop, now - 39 * MIN, { type: "share", ref: id, shared: true });
    }
    const id = (p) => stable("workspace:" + p);
    const pulse = () => {
      hubRooms.peers.peers(r.id, { op: "pulse", device: stable("demo-1"), name: "PC-01", projects: [id(shop)], mirror: [{ project: id(shop), state: "ok", files: 42, waiting: 0, at: Date.now() - 8000 }, { project: id("Thử nhóm"), state: "choose", files: 3, waiting: 1, at: Date.now() - 60000 }] });
      hubRooms.peers.peers(r.id, { op: "pulse", device: stable("demo-2"), name: "LAPTOP-02", projects: [id(shop)], mirror: [{ project: id(shop), state: "ok", files: 42, waiting: 0, at: Date.now() - 9000 }] });
    };
    pulse();
    beat = setInterval(pulse, 10000);
    beat.unref();
    return { t1, t2, shop };
  };
  return {
    url, invite: url + "/#invite=" + ticket, password: "Sample-password-2026!", seed, gates, calls, engine, profiles, dir,
    async close() {
      clearInterval(beat);
      for (const g of Object.values(gates)) g.resolve();
      srv.closeAllConnections();
      srv.close();
      portal.close?.();
      await new Promise((ok) => setTimeout(ok, 300));
      try { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch {}
    },
  };
}
if (process.argv[1]?.endsWith("seed.mjs")) {
  const d = await demo({ port: Number(process.argv[2]) || 47990 });
  console.log(d.invite);
  process.on("SIGTERM", () => d.close().then(() => process.exit()));
}
