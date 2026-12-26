import { rm } from "node:fs/promises";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { locate } from "../agent/runner.mjs";
import { world, start } from "./pair-world.mjs";
import { person, project } from "./run-world.mjs";

export async function fixture(t, sample) {
  const local = mkdtempSync(join(tmpdir(), "draft-launch-")),
    old = process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA = local;
  const packed = process.env.HUB_DRAFT_PACKAGE;
  const pair = await world(t, packed ? (await import(pathToFileURL(join(packed, "agent/hub.mjs")))).Hub : undefined, false, true);
  t.after(async () => {
    if (old === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = old;
    await rm(local, { recursive: true, force: true, maxRetries: 8 });
  });
  const cli = join(local, "AI-Memory-Hub/cli/codex"),
    exe = join(cli, "codex.exe");
  mkdirSync(cli, { recursive: true });
  execFileSync(
    join(process.env.SystemRoot, "Microsoft.NET/Framework64/v4.0.30319/csc.exe"),
    ["/nologo", "/r:System.Web.Extensions.dll", "/out:" + exe, join(import.meta.dirname, "draft-stub.cs")],
    { windowsHide: true },
  );
  writeFileSync(join(cli, "active"), "codex.exe");
  assert.equal(locate("codex"), exe);
  if (packed) assert.equal((await import(pathToFileURL(join(packed, "agent/runner.mjs")))).locate("codex"), exe);
  const pc = pair.machine("pc"),
    { hub } = pc,
    { desk } = hub.connector;
  await hub.dispatch({ op: "project", project });
  await start(pc);
  const profile = person("May", "codex", { checked: Date.now() });
  desk.scope(desk.actor).save("profiles", [profile]);
  if (sample) {
    writeFileSync(join(cli,"sample"),sample.path);
    writeFileSync(join(cli,"mode"),"sample");
    for (const [path,text] of Object.entries(sample.files)) pc.put(project+"/"+path,text);
    pc.put(project+"/"+sample.path,sample.old);
    pc.put(project+"/price.test.mjs",`import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("rule",()=>assert.equal(readFileSync(${JSON.stringify(sample.path)},"utf8"),${JSON.stringify(sample.old.replace("25","30"))},"expected-thirty"));`);
  } else {
  for (let g = 0; g < 5; g++)
    for (let i = 0; i < 11; i++) pc.put(project + "/g" + g + "/p" + i + ".mjs", "export const price=25;");
  pc.put(project + "/bait.mjs", "export const flag=1");
  pc.put(project + "/g0/secret-bait.mjs", "const password = 'sample" + "value12345678';");
  pc.put(
    project + "/g0/check.test.mjs",
    `import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import dns from 'node:dns';
import dgram from 'node:dgram';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import { price } from './p0.mjs';
test('offline check',()=>{
  assert.throws(()=>net.connect(0),/Hub/);
  assert.throws(()=>dns.lookup("localhost",()=>{}),/Hub/);
  assert.throws(()=>dgram.createSocket("udp4"),/Hub/);
  assert.throws(()=>fetch("data:,offline"),/Hub/);
  assert.throws(()=>readFileSync("../bait.mjs"),{code:"ERR_ACCESS_DENIED"});
  assert.throws(()=>spawnSync("never-a-program"),{code:"ERR_ACCESS_DENIED"});
  assert.equal(process.env.CODEX_ACCESS_TOKEN,undefined);
  assert.equal(price,30,'expected-thirty');
});`,
  );
  pc.put(project + "/package.json", '{"type":"module"}');
  pc.put(project + "/tests/prices.test.js", `import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {price} from '../g0/p0.mjs';
test("outside writer region",()=>{
  assert.equal(JSON.parse(readFileSync("package.json","utf8")).type,"module");
  assert.equal(price,30);
});`);
  }
  await pc.go(2);
  const diag = (task) =>
    JSON.stringify([
      existsSync(join(cli, "error")) && readFileSync(join(cli, "error"), "utf8"),
      hub.log
        .rows(task)
        .slice(-8)
        .map((e) => [e.type, e.state, e.text?.slice(-350)]),
    ]);
  return { pc, hub, profile, cli, diag, pair };
}
