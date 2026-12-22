import { alone } from "./alone.mjs";
import { run } from "./view.mjs";
// Sign out and in again.
await run(alone, async (w, v) => {
  const p = await v.page(w.url);
  await w.intercept(p);
  await p.getByRole("button", { name: "Cài đặt" }).first().waitFor();
  await p.evaluate(async () => {
    const token = localStorage.getItem("hub-session") || sessionStorage.getItem("hub-session");
    await fetch("/hub/account", { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Session": token }, body: JSON.stringify({ op: "register", email: "chu@finora.test", password: "mat-khau-chu" }) });
  });
  await p.reload();
  // Something typed must not stay for the next person.
  await p.getByRole("textbox", { name: /nhắn/i }).first().fill("Nội dung đang viết dở").catch((e) => console.log("composer", e.message.split("\n")[0]));
  await p.waitForTimeout(700);
  console.log("drafts", await p.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage)).join(", ")));
  const out = p.getByRole("button", { name: "Đăng xuất" });
  console.log("way out in the room:", await out.count());
  await p.evaluate(() => (location.hash = "#settings/server"));
  await p.waitForTimeout(900);
  await v.shot(p, "server-section");
  console.log("way out in settings:", await out.count());
  await p.keyboard.press("Escape");
  await out.first().click();
  await p.getByText("Đăng xuất khỏi Hub trên máy này?").waitFor();
  await v.shot(p, "signout");
  await p.getByRole("dialog").last().getByRole("button", { name: "Đăng xuất" }).click();
  await p.getByRole("heading", { name: "Đăng nhập" }).waitFor();
  console.log("drafts after", await p.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage)).join(", ")));
  await v.all(p, "signin", { tall: 700 });
  await p.getByLabel("Mật khẩu", { exact: true }).fill("sai-mat-khau");
  await p.getByRole("button", { name: "Đăng nhập" }).click();
  await p.getByText("Email hoặc mật khẩu chưa đúng.").waitFor();
  await v.shot(p, "signin-error");
  console.log("kept:", await p.getByLabel("Mật khẩu", { exact: true }).inputValue());
  await p.getByLabel("Mật khẩu", { exact: true }).fill("mat-khau-chu");
  await p.keyboard.press("Enter");
  await p.getByRole("heading", { name: "Đăng nhập" }).waitFor({ state: "detached" });
  await p.waitForTimeout(500);
  await v.shot(p, "signin-back");
  console.log(await p.evaluate(() => location.hash));
});
