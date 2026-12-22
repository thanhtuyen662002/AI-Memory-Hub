// A laptop with data of its own and the shared data: pair, switch, merge.
import { once } from "node:events";
import "./guard.mjs";
import { from } from "./base.mjs";
import { safe } from "./world.mjs";
import { run } from "./view.mjs";
const { fixture } = await from("tests/merge-fixture.mjs");
const { createWebServer } = await from("agent/web.mjs");
async function world() {
  const f = await fixture();
  safe(f.hub);
  const server = createWebServer(f.hub, f.gate, f.call, async () => ({ sources: {} }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  f.hub.origin = "http://127.0.0.1:" + server.address().port;
  const over = f.close;
  return { ...f, url: f.hub.origin + "/#unlock/" + f.hub.token, close: async () => (server.closeAllConnections(), server.close(), await over()) };
}
await run(world, async (w, v) => {
  const { gate, hub } = w;
  gate.switchTo = "own";
  gate.vaultState = () => "ready";
  let switched = 0;
  gate.switchVault = () => switched++;
  const p = await v.page(w.url);
  await p.getByRole("button", { name: "Cài đặt" }).first().click();
  const nav = p.getByRole("navigation", { name: "Các mục cài đặt" });
  await nav.getByRole("button", { name: "Tài khoản", exact: true }).click();
  await p.getByText("Dữ liệu trên laptop này").waitFor();
  await v.all(p, "laptop", { large: [1440] });
  await p.getByRole("button", { name: "Xem trước" }).click();
  const box = p.getByRole("dialog", { name: "Gộp dữ liệu của laptop" });
  await box.getByLabel("Mật khẩu của dữ liệu riêng trên laptop").fill("sai-mat-khau");
  await box.getByLabel("Mật khẩu máy khi ghép dữ liệu chung").fill("primary-10");
  await box.getByRole("button", { name: "Xem trước" }).click();
  await box.getByRole("alert").or(box.getByText(/Sai mật khẩu/)).first().waitFor();
  await v.shot(p, "merge-error");
  await box.getByLabel("Mật khẩu của dữ liệu riêng trên laptop").fill("laptop--10");
  await box.getByLabel("Mật khẩu máy khi ghép dữ liệu chung").fill("primary-10");
  await box.getByRole("button", { name: "Xem trước" }).click();
  await box.getByText("Khác nhau, giữ cả hai bản").waitFor();
  await v.all(p, "merge-seen", { large: [1440], tall: 844 });
  console.log("not yet", hub.log.events.has(w.entry), "holds", !!w.merge.previews?.size);
  await box.getByRole("button", { name: "Hủy" }).click();
  await p.waitForTimeout(400);
  console.log("dropped, still not", hub.log.events.has(w.entry));
  await p.getByRole("button", { name: "Xem trước" }).click();
  await box.getByLabel("Mật khẩu của dữ liệu riêng trên laptop").fill("laptop--10");
  await box.getByLabel("Mật khẩu máy khi ghép dữ liệu chung").fill("primary-10");
  await p.keyboard.press("Enter");
  await box.getByRole("button", { name: /Sao lưu và gộp \d+ mục/ }).click();
  await box.getByText(/Đã gộp và VPS đã xác nhận/).waitFor();
  await v.shot(p, "merge-done");
  console.log("merged", hub.log.events.has(w.entry));
  await box.getByRole("button", { name: "Đóng" }).last().click();
  // The other data.
  await p.getByRole("button", { name: "Mở dữ liệu riêng của laptop" }).click();
  await p.getByText(/Trang này đóng lại/).waitFor();
  await v.shot(p, "switch-ask");
  await p.getByRole("dialog").last().getByRole("button", { name: "Mở dữ liệu riêng của laptop" }).click();
  await p.getByText("Hub mở ở cửa sổ khác").waitFor();
  await v.shot(p, "switched");
  console.log("switched", switched);
  // Signed out: this PC has a password of its own.
  gate.lock();
  await p.reload();
  await p.getByRole("heading", { name: "Đăng nhập" }).waitFor();
  await v.shot(p, "signin-pc");
});
