import { DatabaseSync } from "node:sqlite";
import { readdirSync } from "node:fs";
import { join } from "node:path";
export default async ({ page, d, shot, theme, size, button }) => {
  // Two-step sign-in, as the owner should have it.
  const name = readdirSync(d.dir).find((f) => f.endsWith(".db") && f !== "engine.db"), db = new DatabaseSync(join(d.dir, name));
  console.log(readdirSync(d.dir).join(" "));
  db.exec("UPDATE users SET otp='x'"); db.close();
  const e = d.engine, old = e.handle.bind(e);
  const cli = [
    { id: "codex", current: "0.144.0", latest: "", message: undefined },
    { id: "antigravity", current: "1.0.12", latest: "", message: undefined },
    { id: "claudecode", current: "2.1.90", latest: "", message: undefined },
  ];
  e.handle = async (actor, a) => {
    if (a.op === "versions") { await new Promise((r) => setTimeout(r, 700)); cli[0].latest = "0.145.0"; cli[1].latest = "1.0.12"; cli[2].latest = "2.2.0"; return { ...(await old(actor, { ...a, op: "info" })), cli, admin: true }; }
    if (a.op === "upgrade") { const c = cli.find((x) => x.id === a.agent); c.message = "Đang cài…"; setTimeout(() => { if (a.agent === "codex") { c.current = c.latest; c.message = "Đã cập nhật"; } else c.message = "Chưa cài được, giữ bản cũ."; }, 2500); return {}; }
    const v = await old(actor, a);
    if (a.op === "info" && !a.rosterOnly) { v.cli = cli; v.admin = true; }
    return v;
  };
  await page.evaluate(() => (location.hash = "#settings/server"));
  await page.getByText("Đang chạy bình thường").waitFor();
  await shot("server-first");
  await page.getByText("có bản mới 0.145.0").waitFor();
  await shot("server-light");
  await theme("dark"); await shot("server-dark"); await theme("light");
  const update = page.getByRole("button", { name: "Cập nhật", exact: true });
  if (await update.count()) {
    await update.first().click();
    await page.getByText("Đang cài bản 0.145.0").waitFor();
    await shot("server-installing");
    await page.getByText("Bản 0.145.0, mới nhất").waitFor();
    await update.last().click();
    await page.getByText("giữ bản cũ").waitFor();
    await shot("server-failed");
  } else console.log("no update button (no two-step sign-in in the demo)");
  await size(1024, 768); await shot("server-1024");
  await size(390, 844); await shot("server-390");
  await size(320, 640); await shot("server-320");
};
