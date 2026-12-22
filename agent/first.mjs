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
    picking = false,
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
      res.end(html.replace("APP_NONCE", nonce));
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
      return fail(403, "Phiên không hợp lệ.");
    if (finished || pairing) return fail(409, "Đang ghép hoặc đã ghép xong.");
    if (req.url === "/initial-folder")
      return fail(200, show ? process.env.AIMH_VPS_FOLDER || "" : "");
    if (req.url === "/choose-key" || req.url === "/choose-vps") {
      if (picking) return fail(409, "Hộp chọn tệp đang mở.");
      picking = true;
      try {
        return fail(
          200,
          await choosePath(req.url === "/choose-key" ? "key" : "vps"),
        );
      } catch {
        return fail(
          400,
          "Không mở được hộp chọn tệp. Bạn có thể nhập đường dẫn.",
        );
      } finally {
        picking = false;
      }
    }
    pairing = true;
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const b of req) {
        raw += b;
        if (raw.length > 40000) return fail(400, "Gói quá lớn.");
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
            e.code || e instanceof SyntaxError || !/[À-ỹ]/.test(e.message)
              ? "Không thể ghép. Kiểm tra thư mục VPS, mật khẩu và kết nối rồi thử lại."
              : e.message,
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
            e.code || e instanceof SyntaxError
              ? "Kiểm tra tệp mời và quyền Windows."
              : e.message,
          );
        }
        res.end(
          fromLaptop
            ? "Đã ghép. Quay lại cửa sổ kho laptop và chọn Mở kho chính."
            : "Đã kết nối tài khoản. Hub đang mở trên máy này.",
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
        "Không thể ghép máy. Kiểm tra mật khẩu, gói .aimh và hồ sơ hiện có.",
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
  const expiry = setTimeout(() => server.close(), 900000);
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
