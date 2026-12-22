// Invented AIs for the new release: they read the prompts of the room and of the
// build, answer in the format these ask for, write while they work, and run the
// project's tests for real (node --test in the folder the engine prepared).
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
export const block = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";

// The newest words of the user in a prompt, and what kind of seat it is.
export function read(prompt) {
  const said = [...prompt.matchAll(/^\[NGƯỜI DÙNG\]\n([\s\S]*?)(?=\n\n\[(?:NGƯỜI DÙNG|Hub|@)|$(?![\s\S]))/gm)].map((m) => m[1]);
  return {
    said, last: said.at(-1) || "",
    lead: prompt.includes("người phụ trách"), helper: /trợ lý do "@/.test(prompt),
    edit: prompt.includes("TEAM_EDIT"), review: prompt.includes("TEAM_REVIEW"),
    replies: prompt.includes(" trả lời bạn]"),
  };
}
const text1 = "**Kết luận:** nên lưu ảnh sản phẩm ở lưu trữ đối tượng, có CDN phía trước. Dưới 50 GB thì chi phí gần như bằng không.\n\n| Cách | Chi phí | Hợp khi |\n|---|---|---|\n| Máy chủ hiện có | Không thêm phí | Dưới 5 GB |\n| Lưu trữ đối tượng | Theo GB | Ảnh tăng đều |\n\nViệc nên làm trước:\n\n1. Đặt tên tệp theo mã băm.\n2. Tạo hai cỡ ảnh khi tải lên (src/product.mjs:1).\n\n```js\nexport const key = (hash) => `products/${hash}.webp`;\n```\n\nChưa kiểm tra giá của từng nhà cung cấp.";

// `d` is the demo. `o.pace` speeds everything up, `o.reply({who, ...})` may answer first.
export async function brain(d, o = {}) {
  const from = (p) => import(pathToFileURL(join(process.cwd(), p)).href);
  const { testArgs, testReport } = await from("server/sandbox.mjs");
  const calls = [], live = new Set(), pace = o.pace ?? 1;
  const wait = (ms) => sleep(ms * pace);
  const write = async (seat, full, ms = 900) => {
    const words = full.split(/(?<= )/), n = Math.min(12, words.length);
    for (let i = 1; i <= n; i++) {
      seat.partial = words.slice(0, Math.ceil((words.length * i) / n)).join("");
      await wait(ms / n);
    }
  };
  const usage = { input: 18200, cached: 12100, output: 640, total: 18840 };
  const tests = (opts) => new Promise((ok) => {
    const files = [];
    const walk = (at) => { for (const n of readdirSync(join(opts.work, at))) { const p = at + n; if (statSync(join(opts.work, p)).isDirectory()) walk(p + "/"); else if (/(^|\/)(test\/|tests\/)?[^/]*(\.|-|_)test\.m?js$/.test(p)) files.push(p); } };
    walk("");
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const p = spawn(process.execPath, [...testArgs, ...files], { cwd: opts.work, env, windowsHide: true });
    let out = "";
    p.stdout.on("data", (x) => (out += x));
    p.stderr.on("data", (x) => (out += x));
    p.on("close", (code) => ok(testReport(out, code)));
  });
  const perform = async (opts, seat, prompt) => {
    if (opts.id === "test") return tests(opts);
    const who = d.profiles.find((p) => p.id === basename(opts.home))?.name, now = read(prompt);
    const call = { who, at: Date.now(), prompt, tuning: opts.models?.[opts.id] || {}, size: prompt.length, ...now };
    calls.push(call);
    live.add(call);
    try {
      const own = await o.reply?.({ opts, seat, call, wait, write, usage });
      if (own) return { usage, ...own };
      if (now.edit) {
        seat.step = "Đang đọc src/product.mjs";
        await wait(900);
        const file = (p) => (existsSync(join(opts.work, p)) ? readFileSync(join(opts.work, p), "utf8") : "");
        const mine = prompt.match(/^Chỉ sửa: (.+)$|^Được sửa: (.+)$/m), paths = (mine?.[1] || mine?.[2] || "").split(", ");
        const edits = [];
        if (paths.includes("src/coupon.mjs")) edits.push(file("src/coupon.mjs")
          ? { path: "src/coupon.mjs", before: "total - total * rate", after: "Math.round(total - total * rate)" }
          : { path: "src/coupon.mjs", before: "", after: "const rates = { GIAM10: 0.1 };\n// Trả về tổng tiền sau khi giảm.\nexport function applyCoupon(total, code) {\n  const rate = rates[String(code).toUpperCase()] || 0;\n  return total - total * rate;\n}\n" });
        if (paths.includes("tests/coupon.test.mjs") && !file("tests/coupon.test.mjs")) edits.push({ path: "tests/coupon.test.mjs", before: "", after: 'import test from "node:test";\nimport assert from "node:assert/strict";\nimport { applyCoupon } from "../src/coupon.mjs";\ntest("giảm 10 phần trăm", () => assert.equal(applyCoupon(100000, "giam10"), 90000));\ntest("mã lạ giữ nguyên giá", () => assert.equal(applyCoupon(100000, "x"), 100000));\ntest("làm tròn theo đồng", () => assert.equal(applyCoupon(99999, "GIAM10"), 89999));\n' });
        await wait(700);
        return { usage, text: JSON.stringify({ note: edits.length ? "Đã viết " + edits.map((e) => e.path).join(", ") : "Không cần sửa thêm.", edits }) };
      }
      if (now.review) {
        await wait(1200);
        return { usage, text: '{"ok":true,"note":"Đúng yêu cầu. Làm tròn theo đồng, mã lạ giữ nguyên giá.","issues":[{"path":"src/coupon.mjs","line":1,"problem":"Mã giảm giá đang ghi trong mã nguồn","fix":"Chuyển sang cấu hình khi có nhiều mã","blocking":false}]}' };
      }
      if (now.helper) {
        seat.step = "Đang tìm trong 14 tệp";
        await write(seat, "Đã đọc luồng đăng nhập. Phiên hết hạn sau 12 giờ và chưa bị thu hồi khi đổi mật khẩu (src/login.mjs:1).", 2600);
        return { usage, text: "**Kết luận:** phiên hết hạn sau 12 giờ, chưa bị thu hồi khi đổi mật khẩu.\n\n**Căn cứ:** src/login.mjs:1\n\n**Điều chưa chắc:** chưa chạy thử trên trình duyệt." };
      }
      if (/đổi thành|sửa|thêm mã giảm giá/i.test(now.last) && now.lead) {
        seat.step = "Đang đọc src/product.mjs";
        const words = "Mình đề xuất thêm hàm tính giảm giá và bài kiểm thử cho ba trường hợp: mã đúng, mã lạ và làm tròn.";
        await write(seat, words, 1200);
        return { usage, text: words + block({
          title: "Thêm mã giảm giá",
          edit: { summary: "Thêm hàm áp dụng mã giảm giá và bài kiểm thử", work: [
            { member: "a1", paths: ["src/coupon.mjs"], task: "Hàm applyCoupon(total, code), mã lạ giữ nguyên giá", effort: "medium" },
            { member: "a2", paths: ["tests/coupon.test.mjs"], task: "Kiểm thử mã đúng, mã lạ và làm tròn theo đồng" },
          ], reviews: [{ member: "a3", task: "Đối chiếu cách làm tròn" }] },
        }) };
      }
      if (/rà soát phần đăng nhập/i.test(now.last) && now.lead && !now.replies) {
        await wait(500);
        return { usage, text: "Mình chia hai phần làm song song." + block({ title: "Rà soát đăng nhập", spawn: [
          { name: "Tìm lỗi phiên", task: "Đọc src/login.mjs, tìm lỗi phiên đăng nhập", account: "a2", effort: "high" },
          { name: "Liệt kê tệp liên quan", task: "Liệt kê tệp dùng src/login.mjs", effort: "low" },
        ] }) };
      }
      if (now.replies) {
        await write(seat, "Phần đăng nhập có một lỗi cần sửa: đổi mật khẩu chưa thu hồi phiên cũ (src/login.mjs:1). Các phần khác ổn.", 900);
        return { usage, text: "Phần đăng nhập có một lỗi cần sửa: đổi mật khẩu chưa thu hồi phiên cũ (src/login.mjs:1). Các phần khác ổn.\n\nChưa chạy thử trên trình duyệt." };
      }
      await wait(600);
      const text = /ảnh/i.test(now.last) ? text1 : "Đã xem: " + (now.last.replace(/@\S+\s*/g, "").trim().slice(0, 120) || "yêu cầu của bạn") + "\n\nDự án có 5 tệp, phần này nằm ở src/product.mjs:1.";
      await write(seat, text, 1200);
      return { usage, text: text + (now.lead ? block({ title: "Hỏi về " + now.last.replace(/@\S+\s*/g, "").trim().split(/\s+/).slice(0, 5).join(" ") }) : "") };
    } finally {
      live.delete(call);
    }
  };
  d.engine.perform = perform;
  return { calls, live, perform };
}
