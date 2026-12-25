// Windows · run after vite build. The reviewer keeps objecting although the tests
// pass: the owner reads why, saves all the same and undoes. Fake Codex only.
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createWebServer } from "../agent/web.mjs";
import { fixture } from "./draft-fixture.mjs";
import { edge, tidy } from "./merge-fixture.mjs";
import { project } from "./run-world.mjs";
import { choose, themes } from "./ui.mjs";
import { AxeBuilder } from "@axe-core/playwright";

const { browser, end } = await edge(), cleanup = [], path = "src/price.ts", old = "export const price = 25;";
let server, p;
try {
  const { pc, hub, cli } = await fixture({ after: (f) => cleanup.push(f) }, { path, old, files: {} });
  writeFileSync(join(cli, "refuse"), "on");
  hub.token = randomBytes(32).toString("hex");
  const gate = {
    checked: true, email: "owner@example.test", valid: () => true,
    api: (_, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ member: true, email: gate.email, locked: false, companion: true }));
    },
  };
  server = createWebServer(hub, gate, hub.call, async () => ({ at: Date.now(), sources: {} }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  hub.origin = "http://127.0.0.1:" + server.address().port;
  p = await (await browser.newContext({ viewport: { width: 1280, height: 850 }, reducedMotion: "reduce" })).newPage();
  p.setDefaultTimeout(40000);
  const btn = (name, root = p) => root.getByRole("button", { name, exact: typeof name === "string" }).last(), dialog = p.getByRole("dialog").last();
  await p.goto(hub.origin + "/#unlock/" + hub.token);
  await btn("Trò chuyện với AI trên máy này").click();
  await choose(p, "Dự án", project);
  const input = p.getByRole("textbox", { name: "Tin nhắn" });
  await input.fill("Adjust the rule");
  await input.press("Enter");
  await btn(/^Duyệt/, p.locator(".approve")).click();
  await btn("Xem và lưu").click();
  await dialog.getByText(/AI phản biện chưa đồng ý/).waitFor();
  await dialog.getByText(/Name is unclear/).waitFor();
  await tidy(p, "owner-decides");
  await themes(p, async (scheme) => {
    const result = await new AxeBuilder({ page: p }).include("dialog").analyze();
    assert.deepEqual(result.violations.map((v) => scheme + " " + v.id), []);
  });
  assert.equal(await btn("Lưu", dialog).count(), 0);
  assert.equal(pc.get(project + "/" + path), old);
  await btn("Vẫn lưu", dialog).click();
  await p.getByText(/Đã lưu 1 tệp/).first().waitFor();
  assert.equal(pc.get(project + "/" + path), old.replace("25", "30"));
  await btn("Hoàn tác").click();
  await btn("Hoàn tác", dialog).click();
  await p.getByText(/Đã hoàn tác 1 tệp/).waitFor();
  assert.equal(pc.get(project + "/" + path), old);
  console.log("PASS · the owner reads the objection, saves all the same and undoes");
} catch (e) {
  if (p) console.error((await p.locator("body").innerText()).slice(-1400));
  throw e;
} finally {
  await end();
  server?.closeAllConnections();
  server?.close();
  for (const f of cleanup) await f();
}
