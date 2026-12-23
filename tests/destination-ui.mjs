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
  const pending = Promise.withResolvers(), release = Promise.withResolvers();
  let checks = 0;
  await b.p.route("**/hub/action",async route=>{
    if (route.request().postDataJSON().op==="destination") {
      checks++;
      pending.resolve();
      await release.promise;
    }
    await route.continue();
  });
  await box.press("Enter");
  await pending.promise;
  await box.press("Enter");
  await choose(a.dialog(), "Nơi AI làm việc", "VPS");
  await until(() => pc.hub.connector.target(project) === "cloud", "VPS");
  release.resolve();
  await b.p.getByText(/Nơi chạy vừa đổi ở cửa sổ khác/).first().waitFor();
  assert.equal(checks,1);
  assert.equal(await box.inputValue(),"Tin trong cửa sổ kia");
  assert.ok(!pc.hub.log.all.some(e=>e.text==="Tin trong cửa sổ kia"));
  assert.deepEqual(pc.did, []);
  await assert.rejects(pc.hub.dispatch({ op:"run",project,target:"local",folder:"",text:"Cũ" }), /Nơi chạy hoặc thư mục đã đổi/);
} });
