import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { readFileSync, rmSync } from "node:fs";
const R = process.cwd().replaceAll("\\", "/"),
  out = ".local/pictures/pc";
const bridge = await import(pathToFileURL(join(R, "server/bridge.mjs")).href);
const Kind = Object.values(bridge).find((x) => x.prototype?.peers);
const old = Kind.prototype.peers;
// Every machine has the new Hub.
Kind.prototype.peers = function (actor, a) {
  if (a.mirror) a.mirror = a.mirror.map((m) => ({ state: "ok", ...m }));
  return old.call(this, actor, a);
};
// A machine that has been away for a while.
export default async ({ page: p, browser, shot, theme, size, button }) => {
  const real = Kind.prototype.peers;
  const away = await new Promise((done) => {
    Kind.prototype.peers = function (actor, a) {
      Kind.prototype.peers = real;
      const id = randomUUID(),
        then = Date.now;
      Date.now = () => then() - 26 * 3600000;
      real.call(this, actor, { op: "pulse", device: id, name: "MAY-XUONG", projects: [], mirror: [{ project: a.mirror?.[0]?.project || randomUUID(), files: 12, waiting: 2, at: then() - 27 * 3600000 }] });
      Date.now = then;
      done({ self: this, actor, id });
      return real.call(this, actor, a);
    };
  });
  await p.evaluate(() => (location.hash = "#settings/sync"));
  await p.getByText("MAY-XUONG").waitFor({ timeout: 20000 });
  console.log(await p.getByRole("list", { name: "Các máy của bạn" }).innerText().then((t) => t.replaceAll("\n", " | ")));
  await shot("web-three");
  await p.getByRole("button", { name: "Tùy chọn · MAY-XUONG" }).click();
  await shot("web-menu-away");
  await p.getByRole("menuitem", { name: "Gỡ khỏi danh sách" }).click();
  await p.getByText("Gỡ MAY-XUONG khỏi danh sách?").waitFor();
  await shot("web-forget");
  await button("Hủy").click();
  await p.getByRole("button", { name: "Tùy chọn · MAY-XUONG" }).click();
  await p.getByRole("menuitem", { name: "Gỡ khỏi danh sách" }).click();
  await button("Gỡ máy").click();
  await p.getByText("Đã gỡ MAY-XUONG.").waitFor();
  await p.getByText("MAY-XUONG", { exact: true }).waitFor({ state: "detached" });
  console.log("gone:", !away.self.peers(away.actor, { op: "devices", device: randomUUID() }).devices.some((d) => d.id === away.id));
  // The way to signing a machine out.
  await p.getByRole("button", { name: "Tùy chọn · PC-01" }).click();
  await p.getByRole("menuitem", { name: /Đăng xuất máy/ }).click();
  await p.waitForFunction(() => location.hash === "#settings/security");
  await p.waitForTimeout(600);
  await shot("web-security");
  // No machine at all.
  const all = away.self.users.get(away.actor);
  Kind.prototype.peers = (actor, a) => (a.op === "devices" ? { devices: [] } : real.call(away.self, actor, a));
  all.devices.clear();
  await p.evaluate(() => (location.hash = "#settings/sync"));
  await p.getByText("Dùng cùng một bộ tệp trên mọi máy").waitFor({ timeout: 15000 });
  await shot("web-none-1440");
  await theme("dark");
  await shot("web-none-1440-dark");
  await size(390, 844);
  await shot("web-none-390-dark");
  await theme("light");
  await size(320, 844);
  await shot("web-none-320");
};
