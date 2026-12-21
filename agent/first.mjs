import { enroll } from "./member.mjs";
import http from "node:http";
import { randomBytes } from "node:crypto";
import {
  readFileSync,
  mkdirSync,
  existsSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, isAbsolute } from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { dir } from "./client.mjs";
import { unpack } from "./transfer.mjs";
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
export async function first(base = dir, show = true) {
  prepare(base);
  const token = randomBytes(32).toString("hex"),
    nonce = randomBytes(32).toString("hex");
  let origin;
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
      res.end(html.replace("APP_NONCE", nonce));
      return;
    }
    if (
      req.method !== "POST" ||
      req.url !== "/pair" ||
      req.headers.origin !== origin ||
      req.headers["x-hub-pair"] !== token
    )
      return fail(403, "Phiên không hợp lệ.");
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const b of req) {
        raw += b;
        if (raw.length > 40000) return fail(400, "Gói quá lớn.");
      }
      const { pass, data, path, op } = JSON.parse(raw);
      if (op === "register" || op === "login") {
        try {
          await enroll(base, data, pass, op);
        } catch (e) {
          return fail(
            400,
            e.code || e instanceof SyntaxError
              ? "Kiểm tra tệp mời và quyền Windows."
              : e.message,
          );
        }
        res.end("Đã kết nối tài khoản. Hub đang mở trên máy này.");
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
        pass.length < 14 ||
        typeof data !== "string"
      )
        return fail(400, "Kiểm tra mật khẩu và gói ghép máy.");
      unpack(base, pass, data, path);
      res.end("Đã ghép máy. Bạn có thể đóng trang này.");
      server.close();
    } catch {
      fail(
        400,
        "Không thể ghép máy. Kiểm tra mật khẩu, gói .aimh và hồ sơ hiện có.",
      );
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
  const expiry = setTimeout(() => server.close(), 900000);
  server.on("close", () => clearTimeout(expiry));
  return { server, origin, token };
}
