import { createServer } from "node:http";
import { createReadStream, readFileSync, existsSync, statSync } from "node:fs";
import { pipeline } from "node:stream";
import { isIP } from "node:net";
import { createHash } from "node:crypto";
import { brotliCompressSync, constants } from "node:zlib";
import { Fault } from "./service.mjs";
const downloads = new Map([
  ["codexInstaller", "Finora-Codex.exe"],
  ["windowsPackage", "Finora-Windows.zip"],
  ["windowsInstaller", "Cai-Hub-Windows.exe"],
]);
const refused = "Trang này đã cũ hoặc sai địa chỉ. Hãy tải lại trang.";
// The best level takes seconds, and a release must answer right after its start.
const pack = (data) =>
  brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } });
export function web(portal, root, origin) {
  const host = new URL(origin).host;
  const assets = new Map(
    Object.entries({
      "index.html": "text/html; charset=utf-8",
      "app.js": "text/javascript",
      "app.css": "text/css",
      "theme.js": "text/javascript",
      "inter.woff2": "font/woff2",
      "viet.woff2": "font/woff2",
      ...(existsSync(root + "/hub.svg") ? { "hub.svg": "image/svg+xml" } : {}),
    }).map(([file, mime]) => {
      const data = readFileSync(root + "/" + file),
        font = mime === "font/woff2";
      return [
        "/" + file,
        {
          mime,
          data,
          tag: 'W/"' + createHash("sha256").update(data).digest("hex").slice(0, 24) + '"',
          // Fonts are compressed already. Only a release changes them.
          keep: font ? "max-age=604800" : "no-cache",
          br: !font && pack(data),
        },
      ];
    }),
  );
  // The page compares this with its own, and offers a reload when it changed.
  const build = /name="build" content="(\w+)"/.exec(assets.get("/index.html").data)?.[1];
  // Only the scripts that the release put into the page may run in there.
  const own = [...String(assets.get("/index.html").data).matchAll(/<script(?: data-[^>]*)?>([\s\S]*?)<\/script>/g)]
    .map(([, text]) => " 'sha256-" + createHash("sha256").update(text).digest("base64") + "'").join("");
  return createServer(
    // An import can be 25 MB. A slow line needs a while for that.
    { requestTimeout: 60000, headersTimeout: 10000, maxHeaderSize: 8192 },
    async (req, res) => {
      const reply = (status, v) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(v));
      };
      for (const [name, value] of Object.entries({
        "Cache-Control": "private, no-store",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'" + own + "; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' http://127.0.0.1:1455; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
        "Strict-Transport-Security": "max-age=31536000",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        "Referrer-Policy": "no-referrer",
      }))
        res.setHeader(name, value);
      const h = req.headers;
      if (h.host !== host) return reply(403, { error: refused });
      const [path, version] = req.url.split(/\?v=(?=[0-9a-f]{24}$)/),
        asset = assets.get(path === "/" ? "/index.html" : path);
      if (asset && ["GET", "HEAD"].includes(req.method)) {
        const br = asset.br && h["accept-encoding"]?.includes("br");
        res.setHeader("Content-Type", asset.mime);
        res.setHeader("Vary", "Accept-Encoding");
        if (br) res.setHeader("Content-Encoding", "br");
        // The page itself is never stored. It says which release it belongs to.
        if (!asset.mime.startsWith("text/html")) {
          // Asked for by its content it can never become old. During a release a
          // page may still ask for the file before this one.
          res.setHeader("Cache-Control", "private, " + (asset.tag === 'W/"' + version + '"' ? "max-age=31536000, immutable" : asset.keep));
          res.setHeader("ETag", asset.tag);
          if (h["if-none-match"]?.includes(asset.tag)) {
            res.writeHead(304);
            return res.end();
          }
        }
        return res.end(br ? asset.br : asset.data);
      }
      if (build) res.setHeader("X-Build", build);
      const native = req.url === "/device";
      if ((!native && req.url !== "/v1") || req.method !== "POST")
        return reply(404, { error: refused });
      if (
        (native
          ? h.origin !== undefined ||
            h["sec-fetch-site"] !== undefined ||
            h.cookie !== undefined
          : h.origin !== origin) ||
        h["content-type"] !== "application/json" ||
        h["x-finora"] !== "1" ||
        (h["sec-fetch-site"] && h["sec-fetch-site"] !== "same-origin")
      )
        return reply(403, { error: refused });
      try {
        const ip = h["x-real-ip"];
        const ctx = {
          ip: isIP(ip || "") ? ip : req.socket.remoteAddress,
          access: native
            ? h.authorization?.match(/^Device ([0-9a-f]{64})$/)?.[1]
            : undefined,
          device: h["user-agent"],
          sid: h["x-tab"],
          cookie: h.cookie?.match(
            /(?:^|; )__Host-finora=([0-9a-f]{64})(?:;|$)/,
          )?.[1],
          setCookie(value, seconds = 43200) {
            res.setHeader(
              "Set-Cookie",
              "__Host-finora=" +
                value +
                "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" +
                (value ? seconds : 0),
            );
          },
        };
        let raw = "",
          large = false;
        req.setEncoding("utf8");
        for await (const chunk of req) {
          raw += chunk;
          if (!large && raw.length > 110000) {
            if (native) portal.deviceSession(ctx);
            else portal.authenticated(ctx);
            large = true;
          }
          if (raw.length > 26000000)
            return reply(413, { error: "Nội dung quá dài." });
        }
        let a;
        try {
          a = JSON.parse(raw);
        } catch {
          return reply(400, { error: "Yêu cầu không hợp lệ." });
        }
        // A connected PC keeps its Hub up to date. It checks what it gets.
        if (native && ["windowsRelease", "windowsPackage"].includes(a?.op)) {
          portal.deviceSession(ctx);
          const file = root + "/Finora-Windows." + (a.op === "windowsRelease" ? "json" : "zip");
          if (!existsSync(file)) return reply(200, {});
          const bytes = readFileSync(file);
          res.writeHead(200, { "Content-Type": a.op === "windowsRelease" ? "application/json" : "application/octet-stream", "Content-Length": bytes.length });
          return res.end(bytes);
        }
        // What the search by meaning runs on. It takes only the files it knows.
        if (native && a?.op === "windowsSearch") {
          portal.deviceSession(ctx);
          const file = root + "/Hub-Tim-Y.zip";
          if (!existsSync(file)) return reply(200, {});
          res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": statSync(file).size });
          return void pipeline(createReadStream(file), res, () => {});
        }
        if (native) return reply(200, await portal.device(a, ctx));
        const file = downloads.get(a?.op);
        if (file && !large) {
          portal.authenticated(ctx);
          if (!existsSync(root + "/" + file))
            return reply(503, { error: "Bản phát hành này chưa kèm " + file + "." });
          res.writeHead(200, {
            "Content-Type": "application/octet-stream",
            "Content-Length": statSync(root + "/" + file).size,
            "Content-Disposition": "attachment; filename=" + file,
          });
          // In pieces: the installer is large, and a slow line keeps it for minutes.
          return void pipeline(createReadStream(root + "/" + file), res, () => {});
        }
        if (
          large &&
          !(
            a?.op === "hub" &&
            // One answer can go to thousands of suggestions.
            ((["attachment","doc"].includes(a.data?.op) && a.data.action==="part" && raw.length<=1300000) ||
              ["preview", "run", "say", "note"].includes(a.data?.op) ||
              (a.data?.op === "hybrid" && a.data.action === "upload"))
          )
        )
          return reply(413, { error: "Nội dung quá dài." });
        reply(200, await portal.act(a, ctx));
      } catch (e) {
        if (e instanceof Fault)
          return reply(e.status, { error: e.message, ...e.more });
        console.error("Web request failed", e.code || "internal");
        reply(500, { error: "Dịch vụ đang bận. Vui lòng thử lại." });
      }
    },
  );
}
