import assert from "node:assert/strict";
import { parts, until } from "./pc-fixture.mjs";
import { choose } from "./ui.mjs";

await parts("destination-ui", { async tabs({ world, visit }) {
  const project = "Hai cửa sổ";
  const w = await world({ answer: async () => ({ text: "VPS" }) });
  const pc = await w.main("PC-01", { programs: ["codex"], play: async () => ({ text: "Máy" }) });
  await pc.project(project);
  const a = await visit(pc.url), b = await visit(pc.url);
  for (const tab of [a,b]) await choose(tab.p, "Dự án", project);
  const box = b.label("Tin nhắn");
  await box.fill("Tin trong cửa sổ kia");
  await a.settings("Dự án & tệp");
  await choose(a.dialog(), "Nơi AI làm việc", "VPS");
  await until(() => pc.hub.connector.target(project) === "cloud", "VPS");
  await box.press("Enter");
  await until(() => pc.hub.log.all.some(e=>e.text==="Tin trong cửa sổ kia") ||
    b.p.getByText(/Nơi chạy vừa đổi ở cửa sổ khác/).count(), "target synchronized or change shown");
  assert.deepEqual(pc.did, []);
  await assert.rejects(pc.hub.dispatch({ op:"run",project,target:"local",folder:"",text:"Cũ" }), /Nơi chạy hoặc thư mục đã đổi/);
} });
