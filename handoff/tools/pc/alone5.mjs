import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { alone } from "./alone.mjs";
import { run } from "./view.mjs";
// A second PC of the owner, let in by a code. It can pass its file on.
await run(alone, async (w, v) => {
  const { pc, gate } = w;
  gate.member = true;
  gate.email = "may-4f2a9c@device.local";
  gate.id = "11111111-1111-4111-8111-111111111111";
  pc.hub.member = gate.id;
  writeFileSync(join(pc.base, "oracle_hosts"), "invented host line\n");
  writeFileSync(join(pc.base, "link.key"), randomBytes(32));
  const p = await v.page("about:blank");
  const sid = randomBytes(32).toString("hex");
  gate.sessions.set(sid, Date.now() + 3600000);
  await p.context().addCookies([{ name: "aimh", value: sid, url: w.origin }]);
  await p.goto(w.url);
  await p.getByRole("button", { name: "Cài đặt" }).first().waitFor();
  await p.evaluate(() => (location.hash = "#settings/people"));
  await p.getByText("Máy này của bạn").waitFor();
  await v.all(p, "member-pc-account", { large: [1440], tall: 844 });
  await p.getByRole("navigation", { name: "Các mục cài đặt" }).getByRole("button", { name: "Máy và sao lưu" }).click();
  await p.getByText("Tệp kết nối", { exact: true }).waitFor();
  await v.all(p, "member-pc", { large: [1440], tall: 844 });
  const got = p.waitForEvent("download");
  await p.getByRole("button", { name: "Tải tệp" }).click();
  const file = await got;
  console.log(file.suggestedFilename(), Object.keys(JSON.parse(readFileSync(await file.path(), "utf8"))).join(" "));
  await p.getByText("Đã tải tệp kết nối.").waitFor();
  // Its name, with a mistake first.
  await p.getByRole("button", { name: "Đổi tên" }).click();
  await p.getByRole("textbox", { name: "Tên máy" }).fill("   ");
  console.log("empty name can be saved:", await p.getByRole("button", { name: "Lưu tên" }).isEnabled());
  await p.getByRole("textbox", { name: "Tên máy" }).fill("Máy ở xưởng");
  await p.keyboard.press("Enter");
  await p.getByText("Máy ở xưởng").first().waitFor();
});
