// Every screen and every dialog of the website: six window sizes, light and
// dark, only with the keyboard, and every control pressed once. A press has to
// do something: open, change, move or ask the server.
//   node tests/web-layout.mjs              everything, two parts at a time
//   node tests/web-layout.mjs room         one part: the names stand in `parts`
//   ONLY=blank node tests/web-layout.mjs room      one screen of it, told in detail
// The server is the real one with invented people. After the first sign-in its
// answers are recorded, and nothing is written any more. So every press starts
// from the same place, and many pages can work at the same time.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { settledColors } from "./ui.mjs";
import { chromium } from "playwright-core";
import { SHOP, account, enter, gate, paid, world } from "./room-fixture.mjs";

const HOUR = 3600000, DAY = 24 * HOUR;
const only = process.env.ONLY?.split(","), tell = only || process.env.TELL, shots = process.env.HUB_SHOTS;
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
// Panes lie over the room below 1060 and below 780. A pane is opened anew for each group, as on such a window.
const sizes = [[[1440, 900]], [[1024, 768]], [[768, 1024], [390, 844], [320, 568], [844, 390]]];

/* What the test asks inside the page */

function inside() {
  // What turns without end is drawn sixty times a second on every page of the test.
  const still = new CSSStyleSheet();
  still.replaceSync("*, ::before, ::after { animation: none !important }");
  document.adoptedStyleSheets = [still];
  const pressable = "button, a[href], input:not([type=hidden]), textarea, [role=option], [role=button]";
  const flat = (s) => (s || "").replace(/\s+/g, " ").trim();
  const seen = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && e.checkVisibility({ visibilityProperty: true });
  };
  // What shows only when the mouse is near does not lie over anything.
  const clear = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  // The same window for another account or conversation is the same window.
  const short = (s) => s.replace(/ (?:Mây|Bơ|Mochi|Quế|Sen)(?!\p{L}).*$/u, " …").replace(/ · .*$/, " · …");
  // Not covered by a dialog. Their order in the page says little about that.
  const over = (e) => {
    const own = e.closest("dialog"), r = (own || e).getBoundingClientRect();
    return own ? own.contains(document.elementFromPoint(r.left + r.width / 2, Math.max(0, r.top) + 6)) : !document.querySelector("dialog[open]");
  };
  const hub = (window.see = {
    // The layers that lie over the page, the topmost last.
    layers: () => [...document.querySelectorAll("dialog[open], .popover, aside.cover")].filter(seen).sort((a, b) => over(a) - over(b)),
    top: () => hub.layers().at(-1),
    where: () => {
      const top = hub.top();
      return top && short(flat(top.querySelector("h2")?.textContent || top.getAttribute("aria-label") || top.getAttribute("role"))) || "";
    },
    name: (e) => flat(e.getAttribute("aria-label") || e.innerText || e.labels?.[0]?.innerText || document.getElementById(e.getAttribute("aria-labelledby")?.split(" ")[0])?.textContent || e.placeholder || e.className).replace(/(?: \d+ (?:giờ|phút|giây))+$/, "").slice(0, 70),
    // The controls of the topmost layer, or of one part of the page.
    controls: (part) => {
      const top = hub.top(), own = [...document.querySelectorAll(part || "body")].filter((x) => !top || top.contains(x)), roots = own.length || !top ? own : [top];
      return roots.flatMap((r) => [...r.querySelectorAll(pressable)]).filter(seen);
    },
    list: (part) => {
      const count = {};
      return hub.controls(part).map((e) => {
        const name = hub.name(e), n = (count[name] = (count[name] ?? -1) + 1);
        // Where it stands. The same button of the same part is pressed once, not on every screen that has it.
        let place = name;
        for (let p = e, i = 0; p && i < 5; p = p.parentElement, i++) place += "<" + (p.className || p.tagName);
        return { name, n, place: hub.where() + ">" + place, off: e.matches(":disabled, [aria-disabled=true]"), here: e.matches("[aria-current], [role=radio][aria-checked=true], [role=option][aria-selected=true], .option[role=checkbox][aria-checked=true]") };
      });
    },
    find: ({ part, name, n }) => hub.controls(part).filter((e) => hub.name(e) === name)[n],
    // What a person could notice, without what moves by itself.
    sign: (rest) => {
      const text = document.body.innerHTML.replace(/ data-(?:tip|active)="[^"]*"/g, "").replace(/<div popover="manual" class="tip".*?<\/div>/g, "").replace(/<span class="elapsed">.*?<\/span>/g, "");
      const at = document.activeElement;
      // To begin another trial from here, only what stands on the page counts.
      if (rest) return [location.hash, text.replace(/<div popover="manual" class="toasts".*?<\/div>(?=<|$)/g, "").replace(/ (?:id|for|form|aria-controls|aria-labelledby|aria-describedby|aria-activedescendant)="[^"]*"/g, ""), [...document.querySelectorAll("input, textarea")].map((e) => e.value)].join("\n");
      return [location.hash, text, [...document.querySelectorAll(".feed, .setPage, .railList")].map((e) => Math.round(e.scrollTop)), at?.matches("input, textarea") ? hub.name(at) + at.selectionStart : "", at?.value, hub.left, document.documentElement.dataset.theme].join("\n");
    },
  });

  hub.quiet = async () => {
    const at = performance.now();
    for (let last, same = 0; same < 2 && performance.now() - at < 3000; ) {
      const now = document.querySelector(".waiting, [aria-busy=true]") && performance.now() - at < 1000 ? NaN : hub.sign();
      same = now === last ? same + 1 : 0;
      last = now;
      await new Promise((ok) => setTimeout(ok, 16));
    }
  };

  hub.look = () => {
    // A button that is just fading away is gone.
    for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
    const wrong = new Set(), W = document.documentElement.clientWidth, H = innerHeight, top = hub.top(), root = top || document.body;
    const say = (e, text) => wrong.add(text + " · " + (e.matches?.("[class]") ? "." + String(e.getAttribute("class")).split(" ")[0] : e.tagName) + " “" + flat(e.textContent || e.placeholder).slice(0, 40) + "”");
    if (document.documentElement.scrollWidth > W) wrong.add("the page scrolls sideways");
    if (top && !top.matches("aside")) {
      const r = top.getBoundingClientRect();
      if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) say(top, "a layer leaves the window");
    }
    // The part of a box that a person sees. What a pane scrolls is not lost, what a box cuts off is.
    const part = (e, box, ends = "") => {
      const r = { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
      for (let p = e; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p), b = p.getBoundingClientRect();
        if (s.clipPath !== "none" || b.width <= 1 || b.height <= 1) return null;
        const hides = (v) => v === "hidden" || v === "clip";
        if (ends && hides(s.overflowX) && (r.right > b.right + 1 || r.left < b.left - 1) && s.textOverflow !== "ellipsis") say(e, "cut at the side");
        if (ends && hides(s.overflowY) && s.webkitLineClamp === "none" && (r.bottom > b.bottom + 3 || r.top < b.top - 3)) say(e, "cut at the bottom");
        if (s.overflowX !== "visible") (r.left = Math.max(r.left, b.left)), (r.right = Math.min(r.right, b.right));
        if (s.overflowY !== "visible") (r.top = Math.max(r.top, b.top)), (r.bottom = Math.min(r.bottom, b.bottom));
        if (r.right - r.left < 1 || r.bottom - r.top < 1) return null;
        if (p === root || s.position === "fixed") break;
      }
      return r;
    };
    // Lines of text and what stands in fields.
    const lines = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let t; (t = walk.nextNode()); ) {
      const e = t.parentElement;
      if (!flat(t.data) || e.closest(".tip, .toasts, .shade") || !clear(e)) continue;
      const s = getComputedStyle(e);
      if (parseFloat(s.fontSize) < 12) say(e, "smaller than 12 px");
      const range = document.createRange();
      range.selectNodeContents(t);
      if (/^\s*[.,;:?!)](?!\w)/.test(t.data) && t.previousSibling && range.getClientRects()[0]?.top > t.previousSibling.getBoundingClientRect?.().bottom - 4) say(e, "a line begins with “" + flat(t.data)[0] + "”");
      for (const box of range.getClientRects()) {
        if (box.width < 2) continue;
        const r = part(e, box, "text");
        if (!r) continue;
        if (r.right > W + 1 || r.left < -1) say(e, "outside the window");
        lines.push({ e, ...r });
      }
    }
    for (const e of root.querySelectorAll("button, input, textarea, a[href]")) {
      if (!seen(e)) continue;
      const r = part(e, e.getBoundingClientRect());
      if (r && (r.right > W + 1 || r.left < -1)) say(e, "outside the window");
      // A label on a button has to be whole. A name in a list may end with "…".
      if (e.matches(".btn")) for (const x of e.querySelectorAll("span, b")) if (x.scrollWidth > x.clientWidth + 1 && x.clientWidth && getComputedStyle(x).overflowX !== "visible") say(e, "the label is cut");
      if (e.matches("input, textarea") && e.placeholder && !e.value) {
        const s = getComputedStyle(e), c = (hub.pen ??= document.createElement("canvas").getContext("2d"));
        c.font = s.font;
        const room = e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), need = c.measureText(e.placeholder).width;
        if (e.matches("input") ? need > room + 1 : e.rows === 1 && need > room + 1) say(e, "the hint is cut");
      }
      if (r && clear(e)) lines.push({ e, field: true, ...r });
    }
    lines.sort((a, b) => a.top - b.top);
    for (const [i, a] of lines.entries())
      for (let k = i + 1; k < lines.length && lines[k].top < a.bottom - 4; k++) {
        const b = lines[k];
        // A button may lie in the empty end of a row that is a button too. The words of the row are looked at by themselves.
        if (a.field && b.field && (flat(a.e.textContent) || flat(b.e.textContent))) continue;
        // The list of names opens over the page.
        if (a.e.contains(b.e) || b.e.contains(a.e) || a.e.closest("[role=listbox]") !== b.e.closest("[role=listbox]")) continue;
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - b.top > 4)
          say(b.e, "lies over “" + flat(a.e.textContent || a.e.className).slice(0, 30) + "”");
      }
    // Code and tables may be wider than their box. Nothing else is moved sideways.
    for (const e of [root, ...root.querySelectorAll("*")])
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && /auto|scroll/.test(getComputedStyle(e).overflowX) && !e.matches("pre, .codeBox, .tableBox, .diff, input, textarea")) say(e, "scrolls sideways");
    // One button is the way on.
    const main = [...root.querySelectorAll(".primary, .btn.danger")].filter(seen).filter((e) => part(e, e.getBoundingClientRect()));
    for (const [i, a] of main.entries())
      for (const b of main.slice(i + 1)) if (Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 90) say(b, "two main buttons, also “" + flat(a.textContent) + "”");
    const own = [...document.querySelectorAll("select, details, meter, progress, [title], input")].find((e) => !e.matches("input") || !["text", "email", "password", "file"].includes(e.type) || (e.type === "file" && seen(e)));
    if (own) say(own, "a control of the browser");
    const words = root.innerText.match(/(?<!\p{L})(?:Trung tâm Hybrid|Hybrid|Ledger|Companion|Portal|Job|undefined|NaN|null|\[object \w+\]|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9-]{22})(?!\p{L})/u);
    if (words) wrong.add("a word nobody should read: " + words[0]);
    return [...wrong];
  };

  // A link to somewhere else would open a tab for an address that nobody answers. That it was followed is enough.
  addEventListener("click", (e) => {
    const link = e.target.closest?.("a[href^=http][target=_blank]");
    if (!link || e.defaultPrevented) return;
    e.preventDefault();
    hub.left = (hub.left || 0) + 1;
  });

  // How a control looks, to compare it with and without the keyboard on it.
  const dress = (e) => {
    const out = [];
    for (let p = e, i = 0; p && i < 4; p = p.parentElement, i++) {
      const s = getComputedStyle(p);
      if (!i) for (const a of p.getAnimations({ subtree: true })) if (a instanceof CSSTransition) a.finish();
      if (!i) out.push(getComputedStyle(p, "::after").backgroundColor);
      out.push(s.outlineStyle === "none" ? "" : s.outline, s.boxShadow, s.borderColor, i ? "" : s.backgroundColor);
    }
    return out.join("|");
  };
  const waits = new Set();
  hub.begin = () => {
    hub.been = undefined;
    waits.clear();
  };
  hub.step = () => {
    const e = document.activeElement, bare = [], cut = [];
    // Compared when the keyboard has left the control and what stands around it.
    for (const x of waits) {
      if (x.around.contains(e)) continue;
      waits.delete(x);
      if (x.e.isConnected && dress(x.e) === x.look) bare.push(hub.name(x.e));
    }
    // Where a press of the mouse has put it, no sign is needed.
    if (e !== document.body && hub.been) {
      dress(e);
      const s = getComputedStyle(e), out = s.outlineStyle === "none" ? 0 : parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset), r = e.getBoundingClientRect();
      for (let p = e.parentElement; out > 0 && p && p !== document.body; p = p.parentElement) {
        const b = p.getBoundingClientRect();
        if (getComputedStyle(p).overflowX !== "visible" && (r.left - out < b.left - 0.5 || r.right + out > b.right + 0.5)) cut.push(hub.name(e));
        if (p.matches("dialog, .popover")) break;
      }
    }
    if (e !== document.body && hub.been) waits.add({ e, around: e.closest(".withButton, .searchBox, .composer") || e, look: dress(e) });
    hub.been ??= new Set();
    const again = e !== document.body && hub.been.has(e);
    hub.been.add(e);
    return { bare, cut, again, layers: hub.layers().length };
  };
  // What Tab must reach. A group with arrows has one place of its own.
  hub.missed = (part) => hub.controls(part).filter((e) => e.tabIndex >= 0 && !e.disabled && !hub.been?.has(e)).map(hub.name);
}

/* The website, and what the pages are told */

const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const at = (n) => "#work/" + id(n) + "/" + encodeURIComponent(SHOP);
const may = account("Mây ☁️", "codex", { limits: [{ name: "5 giờ", remaining: 72, reset: Date.now() + 2 * HOUR }, { name: "7 ngày", remaining: 41, reset: Date.now() + 3 * DAY }] }),
  bo = account("Bơ 🥑", "codex", { method: "token", limits: [{ name: "5 giờ", remaining: 9, reset: Date.now() + HOUR }] }),
  mochi = account("Mochi", "antigravity", { method: "device", limits: [{ name: "Gemini", remaining: 88, reset: Date.now() + 5 * HOUR }] }),
  que = paid("Quế", "claudecode"), sen = { ...paid("Sen", "gemini"), state: "failed" };
const ref = (p, more) => ({ profileId: p.id, alias: p.name, tag: p.name.split(" ")[0], agent: p.agent, tuning: { model: "", effort: "high" }, ...more });

async function site() {
  const wait = gate();
  const w = await world({
    profiles: [may, bo, mochi, que, sen],
    files: { "package.json": '{"type":"module"}', "README.md": "# Cửa hàng\n", "src/product.mjs": "export const list = [];\n", "src/login.mjs": "export const login = () => {};\n", "src/mot-thu-muc-co-ten-rat-dai/danh-sach-san-pham-theo-thuong-hieu.mjs": "export {};\n", "tests/product.test.mjs": "import '../src/product.mjs';\n" },
    // They write their first words, and then they work until the test is over.
    answer: async (_call, seat) => {
      seat.step = "Đang đọc src/login.mjs";
      seat.partial = "Phiên đăng nhập có **hai chỗ** cần sửa:\n\n1. Đổi mật khẩu không thu hồi phiên cũ.\n2. Phiên làm mới được kéo dài";
      await wait.promise;
      return { text: "Xong." };
    },
  });
  const browser = await chromium.launch({ channel: "msedge" });
  const first = await enter(browser, w, { reducedMotion: "reduce" });
  first.p.setDefaultTimeout(30000);
  const now = Date.now();
  let n = 100;
  const talk = (task, start, rows) => rows.forEach((r, i) => w.row(id(task), { run: "r" + task, at: now - start + i * 1000, ...r }, r.id || id(++n)));
  const me = (text, more) => ({ type: "user", source: "Bạn", alias: "Chính", text, title: text, run: undefined, ...more });
  const by = (p) => ({ source: p.agent, alias: p.name });
  w.project("Thử nhóm");
  talk(1, 2 * HOUR, [
    me("@Mây @Bơ @Mochi thêm mã giảm giá vào giỏ hàng, có kiểm thử cho trường hợp hết hạn và trùng mã.", { people: ["Mây", "Bơ", "Mochi"] }),
    { type: "start" },
    { type: "plan", ...by(may), text: "Thêm hàm áp mã giảm giá và bài kiểm thử", steps: [
      { source: "codex", alias: may.name, task: "Viết hàm áp dụng mã giảm giá", write: true, paths: ["src/coupon.mjs"], tuning: { model: "gpt-6.2-sol", effort: "medium" } },
      { source: "test", task: "node --test" },
      { source: "antigravity", alias: mochi.name, task: "Đối chiếu yêu cầu và cách làm tròn", review: true, tuning: { effort: "high" } }] },
    { type: "answer", ...by(may), text: "Thêm `applyCoupon(cart, code, now)`. Mã hết hạn trả về giỏ hàng cũ.", tuning: { model: "gpt-6.2-sol", effort: "medium" }, usage: { input: 15000, output: 1200, total: 16200 } },
    { type: "test", source: "test", ok: true, text: "# tests 6\n# pass 6\n# fail 0", report: { complete: true, passed: 6, failed: 0, exit: 0 } },
    { type: "answer", ...by(mochi), text: "Đồng ý. Đúng yêu cầu, làm tròn theo đồng nhất quán ở cả hai nơi." },
    { type: "finish", state: "done", text: "6 bài kiểm thử đạt, Mochi đồng ý.", took: 221000, people: 3, turns: 5, saved: ["src/coupon.mjs", "tests/coupon.test.mjs"], save: "s1" },
  ]);
  const long = "**Khuyến nghị: lưu trữ đối tượng, có CDN phía trước.** Dưới 50 GB thì chi phí gần như bằng không.\n\n| Cách | Chi phí | Phù hợp khi |\n|---|---|---|\n| Máy chủ hiện có | Không thêm phí | Dưới 5 GB ảnh |\n| Lưu trữ đối tượng | Theo GB | Ảnh tăng đều |\n| Dịch vụ ảnh | Theo lượt | Cần cắt, nén tự động |\n\n### Ba việc nên làm trước\n\n1. Đặt tên tệp theo mã băm.\n2. Tạo hai cỡ ảnh khi tải lên, xem https://example.test/" + "du-an/".repeat(30) + "\n\n```js\nexport const key = (hash, size) => `products/${hash}/${size}.webp`; // " + "x".repeat(120) + "\n```\n\n> Giá có thể đổi theo khu vực.";
  const table = Buffer.from("Nhà cung cấp,20 GB,100 GB\nMột,12000,58000\n").toString("base64");
  talk(2, 5 * HOUR, [
    me("Nên lưu ảnh sản phẩm ở đâu? So sánh giúp mình ba cách, ưu tiên chi phí thấp.", { id: id(21) }),
    { type: "artifact", name: "bang-gia.csv", text: "Tệp đầu vào · bang-gia.csv", data: table, ref: id(21) },
    { type: "start" },
    { type: "answer", ...by(may), text: "Mình nhờ một trợ lý tra giá.", to: [{ tag: "Mây_1", name: "Tra giá lưu trữ" }], asks: [{ tag: "Mây_1", text: "Tra bảng giá lưu trữ, tính cho 20 GB và 100 GB mỗi tháng.", tuning: { effort: "low" } }] },
    { type: "answer", ...by(may), helper: { tag: "Mây_1", name: "Tra giá lưu trữ", parent: "Mây" }, text: "Bảng giá tính theo GB và lượt tải." },
    { type: "answer", ...by(may), conclusion: true, text: long, tuning: { model: "gpt-6.3-astra", effort: "high" }, reported: "gpt-6.3-astra", usage: { input: 31000, output: 1500, total: 32500 }, remembered: [{ id: id(31), text: "Ảnh sản phẩm đặt tên theo mã băm." }] },
    { type: "finish", state: "done", text: "Hoàn tất.", took: 74000, people: 2, turns: 3 },
  ]);
  talk(3, 3 * DAY, [me("Kiểm tra quyền của trang quản trị"), { type: "finish", state: "failed", error: "login", account: may.name, text: "Mây ☁️ cần đăng nhập lại." }]);
  talk(4, 3 * HOUR, [
    me("Thêm trang theo dõi đơn hàng cho khách, tra bằng số điện thoại.", { people: ["Mây"] }),
    { type: "start" },
    { type: "answer", ...by(may), text: "Viết trang tra cứu và hàm tìm đơn." },
    { type: "test", source: "test", ok: false, text: "✖ tìm đơn theo số điện thoại\n  expected: 2\n  actual: 1", report: { complete: true, passed: 11, failed: 1, exit: 1 } },
    { type: "finish", state: "partial", text: "Chưa lưu, còn 1 bài kiểm thử không đạt.", missing: ["tests/order.test.mjs: “tìm đơn theo số điện thoại” cần 2 đơn nhưng chỉ có 1."], draft: "d1", took: 312000 },
  ]);
  const plan = {
    summary: "Thêm bộ lọc theo thương hiệu và khoảng giá cho danh mục, kèm kiểm thử.",
    parts: [ref(may, { task: "Viết bộ lọc và nối vào trang danh mục", paths: ["src/filter.mjs", "src/catalog.mjs"] }), ref(bo, { task: "Viết kiểm thử cho khoảng giá", paths: ["tests/filter.test.mjs"] })],
    reviewers: [ref(mochi, { task: "Đối chiếu" })], paths: ["src/filter.mjs", "src/catalog.mjs", "tests/filter.test.mjs"], added: ["src/filter.mjs", "tests/filter.test.mjs"],
    unlocked: ["package.json"], tests: ["tests/filter.test.mjs"], turns: 8, hashes: {},
  };
  talk(5, 4 * 60000, [
    me("Thêm bộ lọc theo thương hiệu và khoảng giá cho trang danh mục."),
    { type: "start" },
    { type: "answer", ...by(may), conclusion: true, text: "Bộ lọc nên là một hàm riêng để dễ kiểm thử. Kế hoạch gồm ba tệp ở bên dưới." },
    { type: "plan", id: id(51), ...by(may), text: plan.summary, steps: [], approval: plan },
    { type: "finish", state: "approval", ref: id(51), text: "Chờ bạn duyệt." },
  ]);
  for (const [i, title] of ["Vì sao trang thanh toán chậm?", "Danh mục sản phẩm nhiều cấp, có lọc theo thương hiệu, khoảng giá và nơi sản xuất"].entries())
    talk(8 + i, (i * 6 + 1) * DAY, [me(title), { type: "answer", ...by(may), text: "Đã trả lời.", conclusion: true }, { type: "finish", state: "done", text: "Hoàn tất." }]);
  for (const [i, text] of ["Giá luôn lưu bằng số nguyên theo đồng, không dùng số thực.", "Ảnh sản phẩm đặt tên theo mã băm."].entries())
    await first.p.evaluate(() => 0), w.row(id(2), { type: "note", title: "Ghi nhớ", text, tag: i ? "Quyết định" : "Quy tắc", source: "Bạn", status: "accepted", verified: true, run: undefined }, id(30 + i));
  for (const i of [0, 1]) w.row(id(2), { type: "note", title: "Gợi ý", text: "Kiểm thử mã giảm giá phải truyền thời điểm, lần " + (i + 1) + ".", tag: "Bài học", source: "codex", status: "candidate" }, id(40 + i));
  w.pulse("PC-01", [SHOP]);
  // One room where they are at work. It goes on until the end.
  await first.p.goto("about:blank");
  await first.p.goto(w.url + "/#work//" + encodeURIComponent(SHOP));
  await first.box.waitFor();
  await first.box.fill("@Mây @Mochi rà soát phần đăng nhập");
  await first.box.press("Enter");
  await first.p.locator(".mate").nth(1).waitFor();
  await first.p.locator(".live .answer").waitFor();
  const running = await first.p.evaluate(() => location.hash);
  const state = await first.context.storageState();
  await first.context.close();
  return { w, browser, state, running, end: async () => {
    wait.resolve();
    // It may take long to clean up behind itself. The end of this program ends it too.
    await Promise.race([browser.close(), new Promise((ok) => setTimeout(ok, 1500))]);
    await w.close();
  } };
}

// Asking changes nothing. Everything else is refused, and counts as something done.
const asks = new Set("resume salt sessions infra view destination search artifact changes hybrid.state hybrid.info hybrid.cloudQuotas hybrid.heads hybrid.download hybrid.versions".split(" "));
const nameOf = ({ op, data }) => (op !== "hub" ? op : data.op === "hybrid" ? "hybrid." + data.action : data.op);
const refuse = { status: 409, body: { error: "Bản thử không lưu thay đổi." } };
const device = "Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile";
const people = [["lan@example.test", { active: 1, mfa: 1 }], ["minh.mot-dia-chi-rat-dai@phong-kinh-doanh.example.test", { active: 1, blocked: 1 }], ["ha@example.test", { active: 0, expiry: Date.now() + HOUR }], ["cu@example.test", { active: 0, expiry: Date.now() - HOUR }]]
  .map(([email, more]) => ({ email, role: "member", team: "Finora", blocked: 0, mfa: 0, ...more }));
// Where the invented site has nothing to show.
const usual = {
  "hybrid.cloudQuotas": { refreshing: false, agents: [] },
  "hybrid.versions": {},
  changes: { files: [{ path: "src/cart.mjs", before: "// Tổng tiền.\nexport function total(list) {\n  return list.length;\n}\n", after: "// Tổng tiền sau khi giảm.\nexport function total(list, code) {\n  return list.length - code.percent;\n}\n" }, { path: "src/coupon.mjs", before: null, after: "export const rates = {};\n" }] },
  infra: { server: { ram: 24e9, available: 15e9, disk: 190e9, free: 120e9, uptime: 900000 } },
  sessions: (v) => ({ ...v, items: [...v.items, { id: id(901), device: "Finora Windows", name: "PC-01", created: 1, seen: Date.now() }, { id: id(902), device, created: 1, seen: Date.now() - 2 * DAY, until: Date.now() + DAY }] }),
  admin: { people, events: [{ at: Date.now() - HOUR, actor: "admin@example.test", event: "Mời thành viên", target: "ha@example.test" }] },
  setup: { uri: "otpauth://totp/Finora%20Memory:admin@example.test?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=Finora%20Memory", secret: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP" },
  invite: { ticket: "ab".repeat(32) },
  rescue: { rescue: "0123456789abcdef".repeat(2) },
  "hybrid.upload": refuse,
};
async function pages({ w, browser, state }) {
  const known = new Map(), problems = [];
  const open = async (screen) => {
    const context = await browser.newContext({ reducedMotion: "reduce", colorScheme: "light", permissions: ["clipboard-read", "clipboard-write"], ...(screen.out ? {} : { storageState: state }) });
    const page = await context.newPage();
    const t = { page, context, did: 0, busy: 0, screen };
    page.setDefaultTimeout(30000);
    await context.addInitScript((device) => {
      try {
        localStorage.clear();
        sessionStorage.clear();
        if (device) localStorage.setItem("finora-device", device);
        document.cookie = "hub-theme=; Path=/; Max-Age=0";
        localStorage.setItem("finora-project", "Cửa hàng");
      } catch {}
    }, screen.out ? "" : state.origins.flatMap((o) => o.localStorage).find((x) => x.name === "finora-device")?.value);
    await context.addInitScript(inside);
    const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" }).first();
    Object.assign(t, { button, click: (name) => button(name).click(), label: (name) => page.getByLabel(name, { exact: true }).first() });
    page.on("pageerror", (e) => problems.push(t.screen.name + ": " + e.message));
    page.on("console", (m) => m.type() === "error" && !/status of|ERR_/.test(m.text()) && problems.push(t.screen.name + ": " + m.text()));
    page.on("dialog", (d) => (problems.push(t.screen.name + ": a box of the browser, " + d.message()), d.dismiss().catch(() => {})));
    page.on("filechooser", () => t.did++);
    page.on("download", () => t.did++);
    context.on("page", (p) => p !== page && (t.did++, p.close().catch(() => {})));
    await context.route((u) => u.hostname !== "127.0.0.1", (r) => r.abort());
    await context.route("**/v1", async (route) => {
      const a = route.request().postDataJSON(), op = nameOf(a), { seen, ...data } = a.data || {};
      const send = ({ status = 200, body, headers }) => route.fulfill({ status, json: body, headers }).catch(() => {});
      // Nothing is new, so nothing comes. The page asks again when it gives up.
      if (op === "view" && seen && Object.keys(seen).length) return;
      if (!["view", "hybrid.state", "hybrid.cloudQuotas", "infra", "resume"].includes(op)) t.did++;
      t.busy++;
      try {
        let answer = t.screen.answers?.[op] ?? usual[op];
        if (answer === "cut") return await route.abort();
        if (answer?.status) return await send(answer);
        if (answer && typeof answer !== "function") return await send({ body: answer });
        if (!asks.has(op)) return await send(refuse);
        const key = JSON.stringify([a.op, data, a.email]);
        if (!known.has(key)) known.set(key, route.fetch().then(async (r) => ({ status: r.status(), body: await r.json() })));
        const v = await known.get(key);
        await send(answer && v.status === 200 ? { status: 200, body: answer(structuredClone(v.body), data) } : v);
      } catch (e) {
        if (!/closed|disposed|handled/i.test(e.message)) problems.push(op + ": " + e.message.split("\n")[0]);
      } finally {
        t.busy--;
      }
    });
    // Two looks in a row show the same, and nothing is on its way.
    t.quiet = async () => {
      for (let i = 0; i < 20; i++) {
        await page.evaluate(() => window.see.quiet());
        if (!t.busy) return;
      }
    };
    // The same screen as at the beginning, by the same steps.
    t.start = async (screen, size = screen.at || [1440, 900]) => {
      t.screen = screen;
      const base = screen.base || screen, steps = screen.steps || [], sign = () => page.evaluate(() => window.see.sign(true));
      await page.setViewportSize({ width: size[0], height: size[1] });
      // Often the last trial left the page as it was before, or one step earlier.
      let done = -1;
      if (t.at?.base === base && t.at.width === size[0]) {
        await page.evaluate(() => document.querySelector(".toasts:popover-open")?.hidePopover());
        await t.quiet();
        const now = await sign();
        done = t.at.signs.findLastIndex((x, i) => x === now && i <= steps.length && steps.slice(0, i).every((s, k) => s === t.at.steps[k]));
      }
      const signs = done < 0 ? [] : t.at.signs.slice(0, done + 1);
      t.at = undefined;
      if (done < 0) {
        // An address that only differs after "#" would not load the page again.
        if (page.url().startsWith(w.url)) {
          await page.evaluate((to) => history.replaceState(null, "", "/" + to), screen.to || "");
          await page.reload();
        } else await page.goto(w.url + "/" + (screen.to || ""));
        await page.locator(screen.ready || (screen.out ? ".authCard" : screen.to?.startsWith("#settings") ? ".setPage:visible, .setNav:visible" : ".composer textarea")).first().waitFor();
        await t.quiet();
        await screen.go?.(t, size);
        await t.quiet();
        signs.push(await sign());
        done = 0;
      }
      for (const s of steps.slice(done)) {
        const e = await t.control(s);
        if (!e) return false;
        await e.click();
        await t.quiet();
        signs.push(await sign());
      }
      t.at = { base, steps, signs, width: size[0] };
      return true;
    };
    t.control = async (s) => (await page.evaluateHandle((s) => window.see.find(s), { ...s, part: t.screen.part })).asElement();
    return t;
  };
  return { open, problems };
}

/* The screens. What opens from one of them is found by pressing. */

const text = "Rà soát phần đăng nhập giúp mình";
const rail = async (t) => { if (!(await t.page.locator(".rail").isVisible())) await t.click("Mở thanh bên"); };
const memory = async (t) => { if (!(await t.page.locator(".panel").isVisible())) await t.click("Mở Ghi nhớ"); };
const room = (name, n, more) => ({ name, to: n ? at(n) : "#work//" + encodeURIComponent(SHOP), part: "main", ...more });
const view = (change) => ({ view: (v, data) => ({ ...v, ...change(v, data) }) });
const thread = (change) => view((v, { task }) => ({ tasks: v.tasks.map((x) => (x.id === task ? { ...x, ...change } : x)) }));
const login = async (t) => { await t.label("Email").fill("admin@example.test"); await t.label("Mật khẩu").fill("Sample-password-2026!"); await t.click("Đăng nhập"); };
const admin = { resume: (v) => ({ ...v, mfa: true }), sessions: (v) => ({ ...usual.sessions(v), mfa: true }) };
const needs = { status: 403, body: { error: "Xác nhận mật khẩu.", confirm: true, needCode: true } };
const settings = (name, to = name, more) => ({ name: "settings " + name, to: "#settings/" + to, part: ".setPage", ...more });
const vps = (change) => ({ "hybrid.state": (v) => ({ ...v, ...change(v) }) });

const parts = (running) => ({
  // Before and at the sign in.
  portal: [
    { name: "sign in", out: true },
    { name: "wrong password", out: true, answers: { login: { status: 403, body: { error: "Email hoặc mật khẩu chưa đúng." } } }, go: login },
    { name: "blocked", out: true, answers: { login: { status: 423, body: { error: "Tài khoản này đang bị khóa. Hãy liên hệ người quản trị Hub." } } }, go: login },
    { name: "code", out: true, answers: { login: { needCode: true } }, go: async (t) => { await login(t); await t.label("Mã 6 chữ số").waitFor(); } },
    { name: "first password", out: true, to: "#invite=" + "a".repeat(64), answers: { invitation: { email: "lan@example.test", salt: "ab".repeat(32) } } },
    { name: "used link", out: true, to: "#invite=" + "b".repeat(64), answers: { invitation: { status: 403, body: { error: "Liên kết đã dùng hoặc hết hạn. Hãy xin liên kết mới." } } } },
    { name: "link without network", out: true, to: "#invite=" + "c".repeat(64), answers: { invitation: "cut" } },
    { name: "server restarts", ready: ".authCard button", answers: { resume: { status: 502, body: {} } } },
    { name: "session over", ready: ".authCard form", answers: { resume: { status: 401, body: { error: "Phiên đã kết thúc. Hãy đăng nhập lại." } } } },
    { name: "a PC asks", to: "#connect=47999." + "a".repeat(64) + "." + "b".repeat(64) + ".LAPTOP-02", ready: ".authCard .primary", flat: true },
    { name: "a PC asks before sign in", out: true, to: "#connect=47999." + "a".repeat(64) + "." + "b".repeat(64) + ".LAPTOP-02" },
  ],
  security: [
    settings("security"),
    settings("security with code", "security", { answers: admin }),
    settings("password again", "security", { answers: { ...admin, rescue: needs }, part: ".x", go: async (t) => { await t.click("Tạo mã mới"); await t.page.getByRole("dialog", { name: "Tạo mã khôi phục mới?" }).getByRole("button", { name: "Tạo mã mới" }).click(); await t.label("Mã 6 chữ số").waitFor(); } }),
    settings("second step on", "security", { answers: { confirm: usual.rescue }, part: ".x", go: async (t) => { await t.click("Bật"); await t.label("Mã 6 chữ số ứng dụng đang hiện").fill("123456"); await t.click("Bật xác minh"); await t.page.getByRole("dialog", { name: /khôi phục/ }).waitFor(); } }),
    settings("members without code", "members"),
    settings("members", "members", { answers: admin }),
    settings("invited", "members", { answers: admin, part: ".newLink", go: async (t) => { await t.label("Email").fill("moi@example.test"); await t.click("Tạo liên kết mời"); await t.label("Liên kết mời").waitFor(); } }),
    settings("no members", "members", { answers: { ...admin, admin: { people: [], events: [] } } }),
  ],
  server: [
    settings("server"),
    settings("server full", "server", { answers: { ...admin, infra: { server: { ram: 24e9, available: 1e9, disk: 190e9, free: 5e9, uptime: 9000 } }, ...vps(() => ({ admin: true, cli: [{ id: "codex", current: "1.0.0", latest: "1.1.0" }, { id: "antigravity", current: "", latest: "2.0.0" }] })) } }),
    settings("sections", "accounts", { part: ".setNav" }),
    { ...settings("sections on a phone", ""), to: "#settings", part: ".settings", at: [390, 844], small: true },
    { ...settings("section on a phone", "look"), part: ".settings", at: [390, 844], small: true },
  ],
  sync: [
    settings("sync"),
    settings("no machines", "sync", { answers: vps(() => ({ devices: [] })) }),
    settings("machines in trouble", "sync", { answers: vps((v) => ({ devices: [["PC-01", { live: true, mirror: [{ files: 42, waiting: 3, at: Date.now(), state: "choose" }] }], ["LAPTOP-CUA-PHONG-KINH-DOANH-02", { live: false, at: Date.now() - 3 * DAY, mirror: [{ files: 42, waiting: 0, at: Date.now() - 3 * DAY }] }]].map(([name, more], i) => ({ id: id(700 + i), name, at: Date.now(), projects: [v.local.id], ...more })) })) }),
    settings("import"),
    settings("import read", "import", { part: ".x, .lines", answers: { preview: { key: "k", total: 2, duplicates: 0, missing: 1 } }, go: async (t) => { await t.page.locator(".fileDrop input").setInputFiles({ name: "chat.md", mimeType: "text/markdown", buffer: Buffer.from("# Kế hoạch\n\n**User:** Xin chào\n\n**Assistant:** Chào bạn\n") }); await t.page.locator(".importFound").waitFor(); } }),
    settings("look"),
    settings("guide"),
    settings("guide searched", "guide", { go: async (t) => { await t.label("Tìm trong hướng dẫn").fill("hoan tac"); await t.page.locator(".guide .fold.open").nth(1).waitFor(); if (await t.page.locator(".guide .fold:not(.open)").count() || !(await t.page.locator(".guide .foldHead").first().innerText()).includes("hoàn tác")) throw Error("what was found is closed or in a wrong order"); } }),
    settings("guide without a match", "guide", { go: async (t) => { await t.label("Tìm trong hướng dẫn").fill("zzz"); await t.page.getByText("Chưa có mục nào về điều này").waitFor(); } }),
    { ...settings("guide on a phone", "guide"), part: ".settings", at: [390, 844], small: true },
  ],
  ask: [
    room("plan to approve", 5),
  ],
  write: [
    { ...room("rename", 2), go: async (t) => { await t.click("Tùy chọn cuộc trò chuyện"); await t.page.getByRole("menuitem", { name: "Đổi tên" }).click(); await t.label("Tên cuộc trò chuyện").waitFor(); } },
    { ...room("names", 0), part: ".composer", arrows: "@", go: async (t) => { await t.label("Tin nhắn").pressSequentially("@"); await t.page.getByRole("listbox").waitFor(); } },
    { ...room("a message with a file", 0), part: ".composer", go: async (t) => { await t.label("Tin nhắn").fill("@Quế " + text); await t.page.locator(".composer input[type=file]").setInputFiles({ name: "mot-tep-co-ten-that-dai-de-thu-cho-hep.csv", mimeType: "text/csv", buffer: Buffer.from("a,b") }); await t.page.locator(".chip").waitFor(); } },
    { ...room("not sent", 0), part: ".turn", answers: { run: "cut" }, go: async (t) => { await t.label("Tin nhắn").fill(text); await t.click("Gửi"); await t.button("Gửi lại").waitFor(); } },
    room("no accounts in the room", 0, { answers: view(() => ({ accounts: [] })) }),
    room("no files in the project", 0, { answers: { ...view(() => ({ tasks: [], rows: [] })), ...vps(() => ({ files: [] })) } }),
  ],
  elsewhere: [
    room("on another machine", 2, { answers: view((v, { task }) => ({ target: "x", targetName: "LAPTOP-02", machines: [], tasks: v.tasks.map((t) => (t.id === task ? { ...t, state: "remote", machine: "LAPTOP-02" } : t)) })) }),
    room("another machine is off", 2, { answers: view((v, { task }) => ({ target: "x", targetName: "LAPTOP-02", machines: [{ id: "x", name: "LAPTOP-02", live: false, files: 0, waiting: 0, at: 1 }], tasks: v.tasks.map((t) => (t.id === task ? { ...t, state: "waiting", machine: "LAPTOP-02" } : t)) })) }),
    room("look before going on", 2, { answers: thread({ state: "review", machine: "LAPTOP-02" }) }),
    room("plan is old", 5, { answers: view((v) => ({ approval: v.approval && { ...v.approval, stale: true, untested: "Dự án này chưa có bài kiểm thử." } })) }),
    room("no space left", 0, { ready: ".composer", answers: view(() => ({ issue: "Web đã hết chỗ lưu. Xóa bớt cuộc trò chuyện cũ.", full: true })) }),
    room("another request waits", 0, { answers: view((v) => ({ remoteRequests: [{ id: id(1), project: SHOP }] })) }),
  ],
  accounts: [
    settings("accounts"),
    settings("no answer", "accounts", { bare: true, answers: vps(() => ({ offline: true })) }),
  ],
  trouble: [
    settings("no accounts", "accounts", { answers: vps(() => ({ profiles: [] })) }),
    settings("accounts in trouble", "accounts", { answers: vps((v) => ({ profiles: v.profiles.map((p, i) => ({ ...p, ...[{ state: "login" }, { state: "login" }, { state: "pending", url: "https://example.test" }, {}, {}][i] })) })) }),
  ],
  chatgpt: [
    settings("code of ChatGPT", "accounts", { part: ".x", answers: { "hybrid.add": { id: id(801) }, ...vps((v) => ({ profiles: [...v.profiles, { id: id(801), name: "Codex 1", agent: "codex", method: "device", state: "pending", url: "https://example.test/device", code: "KX4P-9TQZ2" }] })) }, go: async (t) => { await t.click("Kết nối tài khoản"); await t.click(/^Codex/); await t.page.getByLabel("Mã đăng nhập").waitFor(); } }),
  ],
  google: [
    settings("code of Google", "accounts", { part: ".x", answers: { "hybrid.add": { id: id(802) }, ...vps((v) => ({ profiles: [...v.profiles, { id: id(802), name: "Antigravity 1", agent: "antigravity", method: "device", state: "pending", url: "https://example.test/device" }] })) }, go: async (t) => { await t.click("Kết nối tài khoản"); await t.click(/^Antigravity/); await t.label("Mã từ Google").waitFor(); } }),
    settings("connected", "accounts", { part: ".x", answers: { "hybrid.add": { id: que.id } }, go: async (t) => { await t.click("Kết nối tài khoản"); await t.click(/^Claude Code/); await t.label("Khóa API").fill("sample-key-not-real"); await t.click("Kết nối"); await t.label("Tên gọi").waitFor(); } }),
  ],
  files: [
    settings("files"),
    settings("files chosen", "files", { part: ".fileBox", go: async (t) => { await t.page.getByRole("checkbox", { name: "Chọn README.md" }).click(); } }),
    settings("upload", "files", { part: ".x", go: async (t) => { const [chooser] = await Promise.all([t.page.waitForEvent("filechooser"), t.click("Tải lên").then(() => t.page.getByRole("menuitem", { name: "Chọn tệp" }).click())]); await chooser.setFiles([{ name: "README.md", mimeType: "text/plain", buffer: Buffer.from("# Mới\n") }, { name: "gia.txt", mimeType: "text/plain", buffer: Buffer.from("12000") }, { name: "anh.png", mimeType: "image/png", buffer: Buffer.from([0, 1, 2, 255]) }]); await t.page.getByRole("dialog", { name: /^Tải tệp lên/ }).waitFor(); } }),
  ],
  projects: [
    settings("no files", "files", { answers: { ...vps(() => ({ files: [] })), ...view(() => ({ hidden: ["Dự án cũ"] })) } }),
    settings("files kept back", "files", { answers: vps(() => ({ withheld: Array.from({ length: 9 }, (_, i) => ({ path: "du-lieu/mot-ten-tep-rat-dai-de-thu-" + i + ".env", why: "Có thể chứa mật khẩu" })) })) }),
  ],
  rail: [
    { ...room("rail"), part: ".rail", go: rail },
    room("new conversation", 0),
    { ...room("at work"), to: running },
  ],
  room: [
    room("saved files", 1),
    room("long answer", 2),
    room("sign in again", 3),
    room("draft", 4),
  ],
  notes: [
    { ...room("memory", 2), part: ".panel", go: memory },
    { ...room("search", 2), part: ".railList", go: async (t) => { await rail(t); await t.label("Tìm cuộc trò chuyện").fill("ảnh"); await t.button("Tìm trong mọi dự án").waitFor(); } },
  ],
});

/* The whole way with the keyboard, on the server itself: in, settings, colours, back, a message, stop */

async function byKeyboard({ w, browser }) {
  const context = await browser.newContext({ reducedMotion: "reduce", colorScheme: "light" }), page = await context.newPage();
  page.setDefaultTimeout(15000);
  await context.addInitScript(inside);
  const key = (k) => page.keyboard.press(k), on = () => page.evaluate(() => window.see.name(document.activeElement));
  const reach = async (name) => {
    for (let i = 0; i < 80; i++) {
      if ((await on()).startsWith(name)) return;
      await key("Tab");
    }
    throw Error("Tab does not come to " + name);
  };
  const until = (f, v) => page.waitForFunction(f, v);
  await page.goto(w.url);
  await page.getByLabel("Email").waitFor();
  await reach("Email");
  await page.keyboard.type("admin@example.test");
  await reach("Mật khẩu");
  await page.keyboard.type("Sample-password-2026!");
  await key("Enter");
  await page.locator(".composer textarea").waitFor();
  await reach("Cài đặt");
  await key("Enter");
  await page.getByRole("dialog", { name: "Cài đặt" }).waitFor();
  await reach("Giao diện");
  await key("Enter");
  await reach("Theo máy");
  await key("ArrowDown");
  await key("ArrowDown");
  await until(() => document.documentElement.dataset.theme === "dark");
  await key("Escape");
  await until(() => !document.querySelector("dialog[open]"));
  if (!(await on()).startsWith("Cài đặt")) throw Error("after the settings the keyboard is on " + (await on()));
  await reach("Dự án: ");
  await key("Enter");
  await page.getByRole("dialog", { name: "Chọn dự án" }).waitFor();
  await key("Escape");
  await reach("Dự án: ");
  await reach("Tin nhắn");
  await page.keyboard.type("Chào cả nhà");
  await key("Enter");
  await page.locator(".feed").getByText("Chào cả nhà").waitFor();
  await page.getByRole("button", { name: "Dừng" }).waitFor();
  await reach("Dừng");
  await key("Enter");
  await page.getByRole("button", { name: "Dừng" }).waitFor({ state: "hidden" });
  await context.close();
}

/* The three trials of every screen */

// Windows that have to come up on the way. When one is missing, the test has lost its way to it.
const expected = {
  security: ["Bật xác minh hai bước", "Tắt xác minh hai bước?", "Tạo mã khôi phục mới?", "Đóng khi chưa lưu mã?", "Đổi mật khẩu", "Đăng xuất PC-01?", "Khóa lan@example.test?", "Hủy lời mời cho ha@example.test?"],
  accounts: ["Kết nối tài khoản AI", "Kết nối Codex", "Kết nối Antigravity", "Kết nối Claude Code", "Kết nối Gemini", "Đổi tên tài khoản", "Gỡ …", "Tùy chọn cho …", "listbox"],
  trouble: ["Đăng nhập …", "Thay token của …", "Kết nối tài khoản AI", "Kết nối Codex", "Kết nối Gemini"],
  files: ["Dự án mới", "Tải lên", "Xóa 1 tệp trên VPS?", "README.md", "Tùy chọn cho Cửa hàng", "listbox"],
  projects: ["Dự án mới", "Tải lên", "Tùy chọn cho Cửa hàng"],
  sync: ["Thêm máy", "Gỡ LAPTOP-CUA-PHONG-KINH-DOANH-02 khỏi danh sách?", "listbox"],
  rail: ["Chọn dự án", "Chọn AI nhận tin", "Model và mức suy luận", "Xóa cuộc trò chuyện này?", "listbox"],
  room: ["Chọn AI nhận tin", "Tùy chọn cuộc trò chuyện", "Xóa cuộc trò chuyện này?", "Những gì đã thay đổi", "Hoàn tác 2 tệp?", "Bản nháp chưa lưu", "Bỏ bản nháp này?", "bang-gia.csv"],
  notes: ["Tùy chọn ghi nhớ", "Bỏ 2 gợi ý?"],
  write: ["Dùng tài khoản tính phí?"],
};

async function trial(name) {
  const began = Date.now(), s = await site(), found = [], told = [], all = parts(s.running)[name].filter((x) => !only || only.includes(x.name));
  const { open, problems } = await pages(s);
  if (tell) console.log("the site is up after " + (Date.now() - began) + " ms");
  // The same at several sizes is one line.
  const at = new Map(), seen = (screen, size, text) => {
    const key = screen.name + ": " + text;
    if (!at.has(key)) at.set(key, new Set());
    at.get(key).add(size);
  };
  const jobs = [], done = { screens: 0, pressed: 0, looks: 0 }, dialogs = new Set(), off = new Set();
  const bad = (screen, text) => (tell && console.log("! " + screen.name + ": " + text), found.push(screen.name + ": " + text));
  const once = new Set(), pressed = new Set();

  // A new screen: list what can be pressed, and walk through it with the keyboard.
  async function meet(t, screen) {
    if (!(await t.start(screen))) return bad(screen, "could not be opened again");
    done.screens++;
    const { page } = t;
    const whole = await page.evaluate((p) => window.see.list(p), screen.part), list = whole.filter((c) => !screen.fresh || screen.fresh.includes(c.name));
    if (tell) console.log(((Date.now() - began) / 1000).toFixed(0) + " s · " + screen.name + ": " + list.map((c) => c.name + (c.off ? " (off)" : "")).join(" | "));
    // A choice that the server refuses is taken back.
    if (!list.length && screen.steps) return told.push(screen.name + ": was there for a moment only");
    if (!list.length && !screen.bare) bad(screen, "has nothing to press");
    const many = Object.groupBy(list, (c) => c.name), where = await page.evaluate(() => window.see.where());
    for (const c of list) once.add(where + ">" + c.name);
    for (const c of list) {
      if (c.off) { off.add(c.name); continue; }
      // The same name again and again is one row after the other.
      if (many[c.name].length > 2 && c.n > 0) continue;
      if (pressed.has(c.place + c.n) && c.name !== "Gửi") continue;
      pressed.add(c.place + c.n);
      jobs.push([screen, (t) => press(t, screen, c)]);
    }
    jobs.push([screen, (t) => look(t, screen)]);
    const role = await page.evaluate(() => window.see.top()?.getAttribute("role"));
    if (["menu", "listbox"].includes(role) || screen.arrows) {
      const been = new Set();
      for (let i = 0; i <= whole.length; i++) {
        been.add(await page.evaluate(() => window.see.name(document.getElementById(document.activeElement.getAttribute("aria-activedescendant")) || document.activeElement)));
        await page.keyboard.press("ArrowDown");
      }
      if (tell) console.log("  arrows: " + [...been].join(" | "));
      for (const c of list) if (!c.off && !been.has(c.name) && c.name.startsWith(screen.arrows || "")) bad(screen, "the arrows do not reach " + c.name);
      return;
    }
    let layers, more = 0;
    await page.evaluate(() => window.see.begin());
    for (let i = 0; i < 160; i++) {
      const v = await page.evaluate(() => window.see.step());
      // A small window closes when the keyboard leaves it.
      if (v.layers < (layers ??= v.layers)) return;
      for (const x of v.cut) bad(screen, "the sign of the keyboard is cut off on " + x);
      for (const x of v.bare) bad(screen, "no sign of the keyboard on " + x);
      // Been there: the circle is closed, or one Tab came to nothing on a busy machine. What is
      // still missing gets a second circle before it counts as out of reach.
      if (v.again) {
        const left = await page.evaluate((p) => window.see.missed(p), screen.part);
        if (!left.length || more > 60) break;
        if (!more++) told.push(screen.name + ": a second circle for " + left.join(" | ") + ", from " + (await page.evaluate(() => window.see.name(document.activeElement))) + " after " + i);
      }
      await page.keyboard.press("Tab");
    }
    for (const m of await page.evaluate((p) => window.see.missed(p), screen.part)) if (!screen.fresh || screen.fresh.includes(m)) bad(screen, "Tab does not reach " + m);
  }

  // Six sizes. The colours of the dark one are measured where it is wide and where it is narrow.
  async function look(t, screen) {
    const { page } = t;
    let open = false;
    for (const group of screen.small ? [sizes[2].slice(1)] : sizes) {
      // A small window belongs to a button that may be gone now, and a pane opens in another way.
      if (!open || screen.part?.match(/rail|panel/)) open = await t.start(screen, group[0]);
      if (!open) {
        told.push(screen.name + " is not there at " + group[0][0]);
        continue;
      }
      for (const [width, height] of group) {
        // A small window has its place from the button that opens it.
        const small = screen.steps && (await page.locator(".popover:popover-open").count());
        if (small) await page.keyboard.press("Escape");
        await page.setViewportSize({ width, height });
        if (small) {
          const from = await t.control(screen.steps.at(-1));
          if (from) await from.click();
          else if (!(open = await t.start(screen, [width, height]))) {
            told.push(screen.name + " is not there at " + width);
            break;
          }
        }
        const read = [1440, 390].includes(width);
        const chosen = await page.evaluate(() => document.cookie.includes("hub-theme"));
        for (const theme of read && !chosen ? ["light", "dark"] : ["light"]) {
          await page.emulateMedia({ colorScheme: theme });
          if (!chosen) await page.waitForFunction((v) => document.documentElement.dataset.theme === v, theme);
          await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
          done.looks++;
          if (theme === "light") for (const f of await page.evaluate(() => window.see.look())) seen(screen, width, f);
          if (shots) await page.screenshot({ path: join(shots, [name, screen.name.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 90), width, theme].join("-") + ".png"), animations: "disabled" });
          if (!read) continue;
          await settledColors(page);
          await page.evaluate((code) => window.axe || (0, eval)(code), axe);
          const rules = theme === "light" ? undefined : { runOnly: { type: "rule", values: ["color-contrast"] } };
          const issues = await page.evaluate(async (rules) => (await axe.run(window.see.layers().findLast((e) => e.matches("dialog, aside")) || document, { resultTypes: ["violations"], ...rules })).violations.map((v) => v.id + " " + v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")), rules);
          for (const v of issues) seen(screen, width + " " + theme, "axe " + v);
        }
      }
    }
  }

  async function press(t, screen, c) {
    const { page } = t;
    // Often the last press left everything as it was.
    if (!(await t.start(screen))) return;
    const e = await t.control(c);
    if (!e) return told.push(screen.name + ": gone before the press: " + c.name);
    done.pressed++;
    const before = await page.evaluate(() => ({ sign: window.see.sign(), layers: window.see.layers().length, where: window.see.where(), hash: location.hash }));
    const names = new Set((await page.evaluate((p) => window.see.list(p), screen.part)).map((x) => x.name)), did = t.did;
    const failed = await e.click({ timeout: 10000 }).then(() => "", (x) => x.message.split("\n").find((l) => /intercepts|not (?:visible|stable|enabled)/.test(l)) || x.message.split("\n")[0]);
    if (failed) return bad(screen, "cannot press " + c.name + ": " + failed.trim().slice(0, 140));
    const works = async () => t.did > did || (await page.evaluate(() => window.see.sign())) !== before.sign;
    let fine = false;
    // A new tab takes its time on a busy machine.
    for (const end = Date.now() + (c.here ? 200 : 10000); !(fine = await works()) && Date.now() < end; ) await page.waitForTimeout(20);
    if (await e.evaluate((x) => x.isConnected && x.matches("input:not([readonly]), textarea"))) {
      // The place of the cursor is not much of a change. A letter is.
      const old = await e.inputValue();
      await page.keyboard.type("1");
      if ((await e.inputValue()) === old) bad(screen, "nobody can write in " + c.name);
      return page.keyboard.press("Backspace");
    }
    if (!fine) return c.here || bad(screen, "nothing happens: " + c.name);
    await t.quiet();
    const after = await page.evaluate((p) => ({ list: window.see.list(p), layers: window.see.layers().length, where: window.see.where(), hash: location.hash, lost: document.activeElement === document.body, focus: !!window.see.top()?.contains(document.activeElement) || document.activeElement.matches("[role=combobox][aria-expanded=true], .composer textarea") }), screen.part);
    // What is new here, and was not met on another way. A copy button says for a moment that it is done.
    const fresh = [...new Set(after.list.map((x) => x.name))].filter((x) => (!names.has(x) || after.where !== before.where) && x !== "Đã sao chép" && !once.has(after.where + ">" + x));
    // Behind a window that the screen began with lies a screen of its own.
    const back = screen.part === ".x" && after.layers < Math.min(2, before.layers);
    if (!screen.flat && !back && after.hash === before.hash && fresh.length && (screen.steps?.length || 0) < 4) {
      for (const x of fresh) once.add(after.where + ">" + x);
      if (after.where) dialogs.add(after.where);
      const next = { ...screen, base: screen.base || screen, name: screen.name + " > " + c.name, steps: [...(screen.steps || []), c], fresh };
      jobs.unshift([next, (t) => meet(t, next)]);
    }
    if (after.lost && after.hash === before.hash) told.push(screen.name + ": the keyboard is nowhere after " + c.name);
    if (after.layers <= before.layers) return;
    if (!after.focus) bad(screen, "the keyboard is not in what " + c.name + " opens");
    await page.keyboard.press("Escape");
    await t.quiet();
    // After Send one writes on, so the message box has the keyboard.
    const then = await page.evaluate((e) => ({ layers: window.see.layers().length, there: e.isConnected && e.checkVisibility(), on: document.activeElement === e || (e.matches(".send") && document.activeElement.matches(".composer textarea")), lost: document.activeElement === document.body }), e);
    if (then.layers !== before.layers) bad(screen, "Escape does not close what " + c.name + " opens");
    else if (then.there ? !then.on : then.lost) bad(screen, "the keyboard does not come back to " + c.name);
  }

  for (const screen of all) jobs.push([screen, (t) => meet(t, screen)]);
  if (name === "portal" && !only) jobs.unshift([{ name: "the whole way with the keyboard", out: true }, () => byKeyboard(s)]);
  let working = 0;
  await Promise.all(Array.from({ length: Number(process.env.PAGES || 8) }, async () => {
    // One window that is signed in and one that is not.
    const tabs = {};
    while (jobs.length || working) {
      // Rather one that begins where this window is.
      const near = jobs.findIndex(([x]) => [tabs.in, tabs.out].some((t) => t?.at?.base === (x.base || x)));
      const [screen, job] = jobs.splice(Math.max(0, near), 1)[0] || [];
      if (!job) {
        await new Promise((ok) => setTimeout(ok, 20));
        continue;
      }
      const kind = screen.out ? "out" : "in";
      working++;
      try {
        await job((tabs[kind] ??= await open(screen)));
      } catch (e) {
        if (shots) await tabs[kind]?.page.screenshot({ path: join(shots, "stopped-" + found.length + ".png") }).catch(() => {});
        bad(screen, "stopped, " + e.message.split("\n").slice(0, 3).join(" "));
        await tabs[kind]?.context.close().catch(() => {});
        tabs[kind] = undefined;
      } finally {
        working--;
      }
    }
  }));
  await s.end();
  // Off until something is typed, or while the conversation is at work.
  for (const x of off) if (!["Gửi", "Lưu", "Tạo", "Xóa"].includes(x)) found.push("cannot be pressed: " + x);
  for (const x of only ? [] : expected[name] || []) if (!dialogs.has(x)) found.push("never opened: " + x);
  return { found: [...new Set([...found, ...[...at].map(([text, sizes]) => text + " (" + [...sizes].join(", ") + ")"), ...problems])], told, done, dialogs, off };
}

const names = Object.keys(parts()), wanted = process.argv.slice(2);
if (wanted.length === 1) {
  const start = Date.now(), { found, told, done, dialogs, off } = await trial(wanted[0]);
  for (const f of found) console.log("  " + f);
  if (tell) console.log({ told, dialogs, off });
  console.log((found.length ? "FAIL " : "PASS ") + wanted[0] + " · " + done.screens + " screens, " + done.looks + " looks, " + done.pressed + " controls pressed · " + ((Date.now() - start) / 1000).toFixed(1) + " s");
  process.exit(found.length ? 1 : 0);
}
const rest = wanted.length ? wanted : [...names];
await Promise.all([0, 1].map(async () => {
  for (let name; (name = rest.shift()); ) {
    const p = spawn(process.execPath, [import.meta.filename, name], { stdio: "inherit" });
    await new Promise((ok) => p.on("close", (code) => (code && (process.exitCode = 1), ok())));
  }
}));
