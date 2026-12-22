import { alone } from "./alone.mjs";
import { run } from "./view.mjs";
// A laptop that started on its own and is not paired yet.
await run(alone, async (w, v) => {
  const { gate } = w;
  gate.member = true;
  gate.save("laptop@device.local");
  gate.switchTo = "main";
  let state = "unpaired";
  gate.vaultState = () => state;
  let asked = 0;
  gate.pairPrimary = async () => (asked++, { server: { listening: true, close() {} }, origin: "http://127.0.0.1:" + new URL(w.origin).port, token: "a".repeat(64) });
  const { grant } = gate;
  const p = await v.page("about:blank");
  // Signed in from the start: the first answer of the Hub sets the cookie.
  const { writeFileSync } = await import("node:fs");
  writeFileSync(w.pc.base + "/enrolled", String(Date.now() + 60000));
  await p.goto(w.url);
  await p.getByRole("button", { name: "Cài đặt" }).first().click();
  const nav = p.getByRole("navigation", { name: "Các mục cài đặt" });
  await nav.getByRole("button", { name: "Tài khoản", exact: true }).click();
  await p.getByText("Chưa ghép với dữ liệu chung").waitFor();
  await v.all(p, "unpaired", { large: [1440] });
  const popup = p.waitForEvent("popup");
  await p.getByRole("button", { name: "Ghép", exact: true }).click();
  const tab = await popup;
  await tab.waitForURL(/#a{64}$/);
  console.log("opened", tab.url().replace(/\d+\/#a+/, "…"), "opener", await tab.evaluate(() => !!window.opener), "asked", asked);
  await p.getByRole("button", { name: "Mở lại trang ghép" }).waitFor();
  await v.shot(p, "pairing");
  state = "incomplete";
  await p.evaluate(() => dispatchEvent(new Event("focus")));
  await p.getByText("Chưa mở được dữ liệu chung").waitFor();
  await v.shot(p, "incomplete");
  await nav.getByRole("button", { name: "Sao lưu và khởi động" }).click();
  await p.waitForTimeout(500);
  await v.shot(p, "laptop-pc");
});
