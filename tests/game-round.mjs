// Manual test with real Docker Desktop and the pinned browser image.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture } from "./draft-fixture.mjs";
import { project, until } from "./run-world.mjs";
test("A Vite draft runs browser QA before the owner can save", async (t) => {
  const sample = {
    path: "src/price.ts",
    old: "export const price=25;",
    files: {
      "index.html": '<link rel="icon" href="data:,"><h1>Start</h1>',
      "package.json": JSON.stringify({
        scripts: {
          test: "node --test price.test.mjs",
          build: "mkdir dist && cp index.html dist/ # vite build",
        },
      }),
    },
  };
  const { hub, profile, diag, cli } = await fixture(t, sample);
  writeFileSync(join(cli, "browser"), "yes");
  const { task } = await hub.dispatch({
    op: "run",
    project,
    id: randomUUID(),
    members: [profile.id],
    target: "cloud",
    text: "Update the price rule and test the page",
  });
  const wait = () => until(() => !hub.runs.size, "room", 600),
    rows = () => hub.log.rows(task);
  await wait();
  const plan = rows().findLast((x) => x.type === "plan");
  assert.ok(plan?.approval.disk?.commands, diag(task));
  await hub.dispatch({
    op: "grant",
    project,
    task,
    id: plan.id,
    confirmed: true,
    box: true,
  });
  await wait();
  assert.ok(
    rows().some(
      (x) =>
        x.type === "test" &&
        x.ok &&
        x.text.includes("QA · Chromium") &&
        x.text.includes(".png"),
    ),
    diag(task),
  );
  assert.ok(rows().findLast((x) => x.type === "finish")?.ready, diag(task));
});
