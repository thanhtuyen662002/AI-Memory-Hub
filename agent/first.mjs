import { enroll } from "./member.mjs";
import http from "node:http";
import { randomBytes } from "node:crypto";
import {
  readFileSync,
  mkdirSync,
  existsSync,
  statSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { join, isAbsolute } from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { dir } from "./client.mjs";
import { unpack } from "./transfer.mjs";
import { choosePath } from "./picker.mjs";
import { directSession } from "./direct.mjs";
import { dress } from "./look.mjs";
// Other programs answer in English or with a code. The Hub's own words stay.
const plain = (e, text) => (e.code || !/[À-ỹ]/.test(e.message) ? text : e.message);
export function prepare(base = dir) {
  mkdirSync(base, { recursive: true });
  const system = join(process.env.SystemRoot, "System32");
  const user = execFileSync(
    join(system, "whoami.exe"),
    ["/user", "/fo", "csv", "/nh"],
    { encoding: "utf8", windowsHide: true },
  ).match(/S-1-[0-9-]+/)?.[0];
  if (!user) throw Error("Không xác định được tài khoản Windows.");
  execFileSync(
    join(system, "icacls.exe"),
    [base, "/inheritance:r", "/grant:r", "*" + user + ":(OI)(CI)F"],
    { windowsHide: true },
  );
}
export async function first(
  base = dir,
  show = true,
  direct = directSession(base),
  fromLaptop = false,
) {
  prepare(base);
  const token = randomBytes(32).toString("hex"),
    nonce = randomBytes(32).toString("hex");
  let origin,
    pairing = false,
    finished = false;
  const server = http.createServer(async (req, res) => {
    const fail = (n, t) => {
      res.writeHead(n, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(t);
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; script-src 'nonce-" +
        nonce +
        "'; style-src 'unsafe-inline'",
    );
    if ("http://" + req.headers.host !== origin) return fail(403, "");
    if (req.method === "GET" && req.url === "/") {
      const html = readFileSync(
        new URL("./first.html", import.meta.url),
        "utf8",
      );
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(dress(html, req.headers.cookie).replace("APP_NONCE", nonce));
      return;
    }
    if (
      req.method !== "POST" ||
      ![
        "/pair",
        "/choose-key",
        "/choose-vps",
        "/initial-folder",
        "/inspect",
        "/direct",
      ].includes(req.url) ||
      req.headers.origin !== origin ||
      req.headers["x-hub-pair"] !== token
    )
      return fail(403, "Trang này đã cũ. Mở lại Open-Hub.vbs.");
    if (finished || pairing) return fail(409, "Đang ghép hoặc đã ghép xong.");
    if (req.url === "/initial-folder")
      return fail(200, show ? process.env.AIMH_VPS_FOLDER || "" : "");
    if (req.url === "/choose-key" || req.url === "/choose-vps")
      try {
        return fail(200, await choosePath(req.url.slice(8)));
      } catch {
        return fail(400, "Hộp chọn đã đóng. Bấm nút chọn để mở lại, hoặc dán đường dẫn vào ô.");
      }
    pairing = true;
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const b of req) {
        raw += b;
        if (raw.length > 40000) return fail(400, "Tệp này quá lớn.");
      }
      const body = JSON.parse(raw);
      if (req.url !== "/pair") {
        try {
          const result = await direct(req.url.slice(1), body);
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ ...result, fromLaptop }));
          if (req.url === "/direct") {
            finished = true;
            server.close();
          }
        } catch (e) {
          fail(
            400,
            plain(e, "Chưa ghép được. Kiểm tra thư mục VPS, mật khẩu và mạng rồi thử lại."),
          );
        }
        return;
      }
      const { pass, data, path, op } = body;
      if (op === "register" || op === "login") {
        try {
          await enroll(base, data, pass, op);
        } catch (e) {
          return fail(
            400,
            plain(e, "Chưa kết nối được. Kiểm tra mạng và mật khẩu, hoặc tải lại tệp kết nối."),
          );
        }
        res.end(
          fromLaptop
            ? "Đã ghép. Quay lại Hub trên laptop và bấm Mở dữ liệu chung."
            : "Đã kết nối. Hub đang mở trên máy này.",
        );
        finished = true;
        server.close();
        return;
      }
      if (
        typeof path !== "string" ||
        !isAbsolute(path) ||
        !/^[a-z]:\\/i.test(path) ||
        !existsSync(path) ||
        !statSync(path).isFile()
      )
        return fail(400, "Kiểm tra đường dẫn khóa SSH trên máy này.");
      if (
        typeof pass !== "string" ||
        pass.length < 10 ||
        typeof data !== "string"
      )
        return fail(400, "Kiểm tra mật khẩu và gói ghép máy.");
      unpack(base, pass, data, path);
      res.end("Đã ghép máy. Bạn có thể đóng trang này.");
      finished = true;
      server.close();
    } catch {
      fail(
        400,
        "Chưa ghép được. Kiểm tra mật khẩu và gói .aimh. Máy đã ghép rồi thì không ghép lại được.",
      );
    } finally {
      pairing = false;
    }
  });
  await new Promise((ok, bad) =>
    server.once("error", bad).listen(0, "127.0.0.1", ok),
  );
  origin = "http://127.0.0.1:" + server.address().port;
  if (show) {
    const path = join(base, "join.html");
    writeFileSync(
      path,
      '<!doctype html><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="0;url=' +
        origin +
        "/#" +
        token +
        '">',
    );
    spawn("explorer.exe", [path], {
      windowsHide: true,
      detached: true,
      stdio: "ignore",
    }).unref();
  }
  const expiry = setTimeout(() => server.close(), 3600000);
  server.on("close", () => {
    clearTimeout(expiry);
    if (show) {
      const path = join(base, "join.html");
      try {
        if (readFileSync(path, "utf8").includes(token)) unlinkSync(path);
      } catch {}
    }
  });
  return { server, origin, token };
}
