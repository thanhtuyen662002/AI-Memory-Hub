// The first accounts of a new owner: the choice of the AI, the numbers right after
// the sign-in, a key that is refused, who leads and who steps in.
export default async ({ page, d, shot, theme, size, button, label }) => {
  const e = d.engine, handle = e.handle.bind(e), asked = [];
  let scope;
  e.handle = async (actor, a) => {
    scope ||= e.scope(actor);
    if (a.op === "limits") {
      asked.push(Date.now());
      await new Promise((ok) => setTimeout(ok, 1500));
      e.update(scope, a.id, { limits: [{ name: "5 giờ", remaining: 80, reset: Date.now() + 2 * 3600000 }, { name: "7 ngày", remaining: 95, reset: Date.now() + 6 * 86400000 }], checked: Date.now() });
      return { limits: [] };
    }
    return handle(actor, a);
  };
  let signed;
  e.login = (s, p) => {
    e.logins.set(p.id, { child: { kill() {}, stdin: { end() {} } }, actor: s.actor, at: Date.now(), url: p.agent === "codex" ? "https://auth.openai.com/codex/device" : "https://accounts.google.com/o/oauth2/auth", code: p.agent === "codex" ? "KX4P-9TQZ2" : "" });
    signed = (state = "ready") => (e.logins.delete(p.id), e.update(s, p.id, { state, issue: state === "ready" ? "" : "x" }));
  };
  e.checkKey = async () => {};
  await page.evaluate(() => { window.open = () => null; });
  await page.evaluate(() => (location.hash = "#settings/accounts"));
  await page.getByText("Mây").first().waitFor();
  const old = scope.load("profiles", []);
  scope.save("profiles", []);
  scope.save("routes", {});
  await page.evaluate(() => (location.hash = "#settings/look"));
  await page.evaluate(() => (location.hash = "#settings/accounts"));
  await page.getByText("Chưa có tài khoản nào").waitFor();
  await shot("first-none");
  await theme("dark");
  await size(320, 640);
  await shot("first-none-320-dark");
  await theme("light");
  await size(1440, 900);
  // Given up at once: the choice is there again and nothing is left behind.
  await page.getByRole("button", { name: /^Codex/ }).click();
  await page.getByText("KX4P").waitFor();
  await shot("first-code");
  await page.keyboard.press("Escape");
  await page.getByText("Chưa có tài khoản nào").waitFor();
  console.log("given up:", scope.load("profiles", []).length, "accounts left");

  const add = async (ai, name) => {
    await page.getByRole("button", { name: ai }).click();
    await page.getByText(/^(KX4P|Mở trang Google)/).first().waitFor();
    signed();
    await page.getByText(/^Đã kết nối/).waitFor();
    const at = Date.now();
    await label("Tên gọi").fill(name);
    await button("Xong").click();
    const card = page.locator(".line").filter({ hasText: name });
    await card.waitFor();
    if (name === "Lan") await shot("first-looking");
    console.log(name, "says", JSON.stringify(await card.locator(".accountMore > small").innerText().catch(() => "nothing")));
    await card.getByRole("progressbar").first().waitFor({ timeout: 20000 });
    console.log(name, "has numbers after", ((Date.now() - at) / 1000).toFixed(1), "s, asked", asked.length, "times");
  };
  await add(/^Codex/, "Lan");
  await button("Kết nối tài khoản").click();
  await add(/^Antigravity/, "Cúc");
  await button("Kết nối tài khoản").click();
  await add(/^Codex/, "Mai");
  // A key that Codex refuses after all. What was typed stays, whatever is pressed, until the dialog is closed on purpose.
  await button("Kết nối tài khoản").click();
  await page.getByRole("button", { name: /^Codex/ }).click();
  await page.getByRole("button", { name: "Cách khác" }).click();
  await page.getByRole("button", { name: /^Khóa API/ }).click();
  await label("Khóa API").fill("sample-key-not-real");
  await button("Kết nối").click();
  await button("Đang kiểm tra…").waitFor();
  signed("failed");
  await page.getByText(/^OpenAI không nhận khóa này/).waitFor();
  await shot("first-refused");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Escape");
  console.log("after four times Escape the key is", await label("Khóa API").inputValue() ? "still there" : "gone");
  await button("Đóng").last().click();
  await label("Khóa API").waitFor({ state: "hidden" });
  await button("Kết nối tài khoản").click();
  await page.getByRole("button", { name: /^Claude Code/ }).click();
  await label("Khóa API").waitFor();
  await page.keyboard.press("Escape");
  await label("Khóa API").waitFor({ state: "hidden" });
  console.log("accounts:", scope.load("profiles", []).map((p) => p.name).join(", "));
  scope.save("profiles", [...scope.load("profiles", []), ...old.filter((p) => p.method === "api")]);
  await page.getByText("Dự phòng khi hết hạn mức").waitFor({ timeout: 30000 });

  const kept = () => {
    const names = Object.fromEntries(scope.load("profiles", []).map((p) => [p.id, p.name])), [mine = {}] = Object.values(scope.load("routes", {}));
    return JSON.stringify(Object.fromEntries(Object.entries(mine).map(([agent, r]) => [agent, [names[r.primary], names[r.backup] || ""]])));
  };
  const main = async () => (await page.locator(".line").filter({ hasText: "Tài khoản chính" }).locator(".lineTitle b").allInnerTexts()).join(" and ");
  const spare = page.getByRole("combobox", { name: "Tài khoản dự phòng" });
  const wait = () => page.waitForTimeout(900);
  await shot("first-list");
  console.log("main:", await main(), "| backup:", await spare.innerText(), "| kept:", kept());
  await spare.click();
  await page.getByRole("option", { name: /^Sen/ }).click();
  await wait();
  console.log("main:", await main(), "| backup:", await spare.innerText(), "| kept:", kept());
  await button("Tùy chọn cho Cúc").click();
  await shot("first-menu");
  await page.getByRole("menuitem", { name: /^Đặt làm tài khoản chính/ }).click();
  await wait();
  console.log("main:", await main(), "| backup:", await spare.innerText(), "| kept:", kept());
  await spare.click();
  await shot("first-backup");
  await page.getByRole("option", { name: /^Quế/ }).click();
  await wait();
  console.log("main:", await main(), "| backup:", await spare.innerText(), "| kept:", kept());
  await button("Tùy chọn cho Mai").click();
  await page.getByRole("menuitem", { name: /^Đặt làm tài khoản chính/ }).click();
  await wait();
  console.log("main:", await main(), "| backup:", await spare.innerText(), "| kept:", kept());
  await spare.click();
  await page.getByRole("option", { name: /^Không dùng/ }).click();
  await wait();
  console.log("main:", await main(), "| backup:", await spare.innerText(), "| kept:", kept());
  await shot("first-end");
};
