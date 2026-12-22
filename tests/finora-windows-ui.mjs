// Exercise the packaged companion against a disposable portal. Only the transport
// and the Windows URL launcher are substituted. No personal profile is opened.
import { chromium } from "playwright-core";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
} from "node:fs";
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
   if(args?.includes("--ended")){process.send("ended");return {unref(){}}}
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
  const boot = (cwd = dir, args = []) =>
    spawn(
      process.execPath,
      ["--input-type=module", "-e", js, "--", ...args],
      {
        cwd,
        windowsHide: true,
        env: {
          ...process.env,
          LOCALAPPDATA: dir,
          USERPROFILE: dir,
          APPDATA: dir,
        },
        stdio: ["ignore", "ignore", "inherit", "ipc"],
      },
    );
  child = boot();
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
  // Opening the app again shows the page that is already running.
  const open = (extra = []) =>
    spawn(process.execPath, [join("agent", "finora-open.mjs"), ...extra], {
      cwd: dir,
      windowsHide: true,
      env: { ...process.env, LOCALAPPDATA: dir, USERPROFILE: dir, APPDATA: dir },
      stdio: ["ignore", "ignore", "pipe"],
    });
  const again = opened(),
    second = open();
  const [[left], shown] = await Promise.all([once(second, "exit"), again]);
  assert.equal(left, 0);
  assert.equal(new URL(shown).origin, new URL(p.url()).origin);
  assert.equal(child.exitCode, null);
  // A damaged package must say so instead of closing in silence.
  const part = join(dir, "agent", "semantic.mjs");
  renameSync(part, part + ".off");
  const broken = open();
  let said = "";
  broken.stderr.setEncoding("utf8").on("data", (t) => (said += t));
  assert.equal((await once(broken, "close"))[0], 1);
  assert.match(said, /Chưa mở được Hub Windows/);
  renameSync(part + ".off", part);
  // A path copied from Windows has quotes. A missing folder is named as such.
  await p.getByRole("button", { name: "Cài đặt dự án" }).first().click();
  const box = p.getByLabel("Thư mục dự án trên máy này");
  await box.fill(join(dir, "missing"));
  await p.getByRole("button", { name: "Lưu", exact: true }).click();
  await p.getByText(/Thư mục này chưa có trên máy/).waitFor();
  // The form stays usable while the Windows dialog is open.
  let finish;
  const held = new Promise((ok) => (finish = ok));
  await p.route("**/hub/action", async (r) => {
    if (r.request().postDataJSON()?.action !== "chooseFolder")
      return r.continue();
    await held;
    await r.fulfill({ json: { folder: "C:\\late" } });
  });
  await p.getByRole("button", { name: "Chọn thư mục", exact: true }).click();
  await p.getByRole("button", { name: "Mở lại hộp chọn" }).waitFor();
  const work = join(dir, "work");
  mkdirSync(work);
  await box.fill('"' + work + '"');
  finish();
  await p.waitForTimeout(400);
  assert.equal(await box.inputValue(), '"' + work + '"');
  await p.getByRole("button", { name: "Lưu", exact: true }).click();
  await box.waitFor({ state: "detached" });
  await p.getByRole("button", { name: "Cài đặt dự án" }).first().click();
  assert.equal(
    (await box.inputValue()).toLowerCase(),
    realpathSync(work).toLowerCase(),
  );
  await p.keyboard.press("Escape");
  // After a power cut the Hub comes back by itself, without a page or a code.
  const store = join(dir, "AI-Memory-Hub", "finora", "session.dpapi");
  const atSignIn = join(
    dir,
    "Microsoft/Windows/Start Menu/Programs/Startup/Finora Hub.vbs",
  );
  assert.ok(existsSync(store) && existsSync(atSignIn));
  const stop = async () => {
    const gone = once(child, "exit");
    child.kill();
    await gone;
  };
  await stop();
  await act("hub", {
    data: { op: "note", project: "Cá nhân", text: "Ghi khi máy tắt" },
  });
  child = boot(dir, ["--background"]);
  let pages = 0;
  child.on("message", () => pages++);
  await new Promise((ok) => setTimeout(ok, 6000));
  assert.equal(pages, 0);
  const shownAgain = opened();
  assert.equal((await once(open(), "exit"))[0], 0);
  await p.goto(await shownAgain);
  await p.getByText("Ghi khi máy tắt", { exact: true }).first().waitFor();
  // A newer package in another folder takes over without pairing again.
  const newer = join(dir, "newer");
  mkdirSync(newer);
  execFileSync(
    "tar.exe",
    ["-xf", resolve(".local/AI-Memory-Hub-Windows.zip"), "-C", newer],
    { windowsHide: true },
  );
  const older = child,
    replaced = once(older, "exit");
  child = boot(newer);
  await p.goto(await opened());
  await replaced;
  await p.getByLabel("Tin nhắn").waitFor();
  assert.ok(readFileSync(atSignIn, "utf16le").includes(newer));
  const { items } = await act("sessions");
  const device = items.find((x) => x.device === "Finora Windows");
  assert.ok(device);
  assert.ok(!existsSync(join(dir, "AI-Memory-Hub", "vault.key")));
  assert.equal(items.filter((x) => x.device === "Finora Windows").length, 1);
  assert.ok(device.until > Date.now());
  const ended = opened();
  await act("revoke", { id: device.id });
  await p.getByText(/Phiên Windows đã đóng/).waitFor({ timeout: 21000 });
  // Revoked: nothing is left on disk, and the user is asked instead of silence.
  assert.equal(await ended, "ended");
  assert.ok(!existsSync(store) && !existsSync(atSignIn));
  console.log(
    "PASS Windows ZIP paired once, back after a power cut, taken over by a newer package, reopened, folder bound, note synchronized, worker revoked and locked",
  );
} finally {
  if (child?.exitCode === null) child.kill();
  await browser?.close();
  server.closeAllConnections();
  server.close();
  portal.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
}
