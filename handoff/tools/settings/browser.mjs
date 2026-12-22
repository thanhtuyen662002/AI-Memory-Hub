// Signing in to ChatGPT through the small Windows program, all invented. No port is used.
import { randomBytes, createHash } from "node:crypto";
export default async ({ page, context, d, shot, theme, size, button, label }) => {
  const e = d.engine, calls = [];
  let bound, answer = { pending: true }, up = false;
  await context.route("http://127.0.0.1:1455/**", async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1), body = route.request().method() === "POST" ? route.request().postDataJSON() : {};
    const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Private-Network": "true" };
    if (!up) return route.abort();
    calls.push(path);
    const json = { check: { finora: 1, version: 2 }, bind: { ok: true }, read: answer, close: { ok: true } }[path] || {};
    if (path === "bind") bound = body;
    await route.fulfill({ status: 200, headers, json });
  });
  const state = randomBytes(32).toString("base64url");
  let begun;
  e.browser.handle = async (engine, scope, a) => {
    calls.push("vps " + a.action);
    if (a.action === "begin") {
      begun = { scope, item: { id: "11111111-1111-4111-8111-111111111111", name: a.name, agent: "codex", method: "browser", created: Date.now(), state: "ready" } };
      return { id: begun.item.id, ttl: 170000, url: "https://auth.openai.com/oauth/authorize?response_type=code&client_id=x&redirect_uri=" + encodeURIComponent("http://127.0.0.1:1455/auth/callback") + "&state=" + state };
    }
    if (a.action === "finish") return { ok: a.code === "invented" && a.state === state };
    if (a.action === "commit") { begun.scope.save("profiles", [...begun.scope.load("profiles", []), begun.item]); return { id: begun.item.id }; }
    return { ok: true };
  };
  e.login = (s, p) => { e.logins.set(p.id, { child: { kill() {} }, actor: s.actor, at: Date.now(), url: "https://auth.openai.com/codex/device", code: "KX4P-9TQZ2" }); };
  await page.evaluate(() => { window.opened = []; window.open = (u) => (window.opened.push(u), null); });
  await page.evaluate(() => (location.hash = "#settings/accounts"));
  await page.getByText("Mây").first().waitFor();
  await button("Kết nối tài khoản").click();
  await page.getByRole("button", { name: /^Codex/ }).click();
  await page.getByText("KX4P").waitFor();
  await page.getByRole("button", { name: "Cách khác" }).click();
  await shot("connect-other");
  await page.getByRole("button", { name: /máy Windows này/ }).click();
  await shot("connect-browser");
  await button("Bắt đầu").click();
  await page.getByText("Đánh dấu ô đồng ý").waitFor();
  const down = page.waitForEvent("download");
  await button("Tải Finora-Codex.exe").click();
  console.log("downloaded", (await down).suggestedFilename());
  await page.getByText(/^Tôi được phép/).click();
  // The program is not open yet.
  await button("Bắt đầu").click();
  await page.getByText(/^Chưa thấy tiện ích/).waitFor();
  await shot("connect-browser-missing");
  up = true;
  await button("Bắt đầu").click();
  await page.getByText("Chỉ tiếp tục khi tiện ích hiện đúng mã này.").waitFor();
  console.log("code matches the channel", (await page.locator("output.loginCode").textContent()) === bound.channel.slice(0, 6).toUpperCase(), "state only as a hash", bound.expected === createHash("sha256").update(state).digest("hex"));
  await shot("connect-browser-code");
  await theme("dark");
  await size(390, 844);
  await shot("connect-browser-code-390-dark");
  await theme("light");
  await size(1440, 900);
  await button("Đăng nhập trên trang OpenAI").click();
  answer = { code: "invented", state };
  await page.getByText("Đã kết nối Codex").waitFor();
  await button("Xong").click();
  await page.getByText("Codex 1").first().waitFor();
  console.log(calls.join(" "), JSON.stringify(await page.evaluate(() => window.opened.map((u) => u.slice(0, 40)))));
  // Closing in the middle ends the session on both sides.
  calls.length = 0;
  answer = { pending: true };
  await button("Kết nối tài khoản").click();
  await page.getByRole("button", { name: /^Codex/ }).click();
  await page.getByText("KX4P").waitFor();
  await page.getByRole("button", { name: "Cách khác" }).click();
  await page.getByRole("button", { name: /máy Windows này/ }).click();
  await page.getByText(/^Tôi được phép/).click();
  await button("Bắt đầu").click();
  await page.getByText("Chỉ tiếp tục khi").waitFor();
  await button("Quay lại").click();
  await page.waitForTimeout(500);
  console.log(calls.join(" "));
};
