// Exercise the packaged companion against a disposable portal. Only the transport
// and the Windows URL launcher are substituted. No personal profile is opened.
import { chromium } from "playwright-core";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { createPortal, digest } from "../enterprise/service.mjs";
import { web } from "../enterprise/http.mjs";
import { rooms } from "../enterprise/rooms.mjs";

const dir = mkdtempSync(join(tmpdir(), "finora-ui-"));
const portal = createPortal(dir, randomBytes(32), (d, k, db) =>
  rooms(d, k, db, async () =>
    Response.json({ files: [], profiles: [], routes: {}, jobs: [], cli: [] }),
  ),
);
const origin = "http://127.0.0.1";
const server = web(portal, ".local/enterprise/public", origin);
const ticket = randomBytes(32).toString("hex");
const email = "worker@example.test";
portal.bootstrap(email, digest(ticket));
const ctx = {
  ip: "127.0.0.1",
  setCookie(value) {
    this.cookie = value;
  },
};
const act = (op, args) => portal.act({ op, ...args }, ctx);
let child, browser;
try {
  ctx.sid = (
    await act("activate", {
      ticket,
      email,
      proof: randomBytes(32).toString("hex"),
      wrapped: randomBytes(100).toString("base64"),
      pub: randomBytes(65).toString("base64"),
    })
  ).sid;
  const { code } = await act("hub", { data: { op: "pairWindows" } });
  await act("hub", {
    data: { op: "note", project: "Cá nhân", text: "Ghi chú qua Finora" },
  });
  await act("hub", { data: { op: "sync" } });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  execFileSync(
    "tar.exe",
    ["-xf", resolve(".local/AI-Memory-Hub-Windows.zip"), "-C", dir],
    { windowsHide: true },
  );
  const js = `
 import {syncBuiltinESMExports} from "node:module"
 import cp from "node:child_process"
 import http from "node:http"
 import https from "node:https"
 const launch=cp.spawn
 cp.spawn=(program,args,opts)=>{
   if(program!=="rundll32.exe")return launch(program,args,opts)
   process.send(args[1])
   return {unref(){}}
 }
 https.request=(opts,callback)=>{
   if(opts.path!=="/device"||opts.host!=="memory.finora.io.vn")throw Error("unexpected network")
   return http.request({host:"127.0.0.1",port:${server.address().port},method:"POST",path:opts.path,headers:{...opts.headers,Host:"127.0.0.1"}},callback)
 }
 syncBuiltinESMExports()
 await import("./agent/finora.mjs")`;
  browser = await chromium.launch({ channel: "msedge" });
  child = spawn(process.execPath, ["--input-type=module", "-e", js], {
    cwd: dir,
    windowsHide: true,
    env: { ...process.env, LOCALAPPDATA: dir, USERPROFILE: dir, APPDATA: dir },
    stdio: ["ignore", "ignore", "inherit", "ipc"],
  });
  const opened = async () =>
    Promise.race([
      once(child, "message").then(([link]) => link),
      once(child, "exit").then(() => {
        throw Error("Worker exited");
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(Error("Worker timed out")), 13000).unref(),
      ),
    ]);
  const p = await browser.newPage();
  p.setDefaultTimeout(10000);
  await p.route("**/api/status", (r) => r.fulfill({ status: 503, body: "" }));
  await p.goto(await opened());
  await p.getByLabel("Email Finora").fill(email);
  await p.getByLabel("Mã ghép dùng một lần").fill(code);
  const next = opened();
  await p.getByRole("button", { name: "Ghép và mở Hub Windows" }).click();
  await p.goto(await next);
  await p.getByLabel("Tin nhắn").waitFor();
  await p.getByText("Ghi chú qua Finora", { exact: true }).first().waitFor();
  const { items } = await act("sessions");
  const device = items.find((x) => x.device === "Finora Windows");
  assert.ok(device);
  assert.ok(!existsSync(join(dir, "AI-Memory-Hub", "vault.key")));
  await act("revoke", { id: device.id });
  await p.getByText(/Phiên Windows đã đóng/).waitFor({ timeout: 21000 });
  console.log(
    "PASS Windows ZIP paired, browser note synchronized, worker revoked and locked",
  );
} finally {
  if (child?.exitCode === null) child.kill();
  await browser?.close();
  server.closeAllConnections();
  server.close();
  portal.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
}
