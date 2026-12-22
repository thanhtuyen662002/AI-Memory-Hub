import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { isIP } from "node:net";
import { Fault } from "./service.mjs";
export function web(portal, root, origin) {
  const host = new URL(origin).host;
  const assets = new Map(
    Object.entries({
      "index.html": "text/html; charset=utf-8",
      "app.js": "text/javascript",
      "app.css": "text/css",
      "inter.woff2": "font/woff2",
      "viet.woff2": "font/woff2",
      ...(existsSync(root + "/hub.svg") ? { "hub.svg": "image/svg+xml" } : {}),
    }).map(([file, mime]) => [
      "/" + file,
      { mime, data: readFileSync(root + "/" + file) },
    ]),
  );
  return createServer(
    { requestTimeout: 15000, headersTimeout: 10000, maxHeaderSize: 8192 },
    async (req, res) => {
      const reply = (status, v) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(v));
      };
      for (const [name, value] of Object.entries({
        "Cache-Control": "private, no-store",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self' http://127.0.0.1:1455; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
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
      if (h.host !== host) return reply(403, {});
      const asset = assets.get(req.url === "/" ? "/index.html" : req.url);
      if (asset && ["GET", "HEAD"].includes(req.method)) {
        res.writeHead(200, { "Content-Type": asset.mime });
        return res.end(asset.data);
      }
      const native = req.url === "/device";
      if ((!native && req.url !== "/v1") || req.method !== "POST")
        return reply(404, {});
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
        return reply(403, {});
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
          return reply(400, {});
        }
        if (native) return reply(200, await portal.device(a, ctx));
        if (a?.op === "codexInstaller" && !large) {
          portal.authenticated(ctx);
          const path = root + "/Finora-Codex.exe";
          if (!existsSync(path)) return reply(503,{error:"Tiện ích chưa có trong bản phát hành này."});
          const bytes = readFileSync(path);
          res.writeHead(200, {
            "Content-Type": "application/octet-stream",
            "Content-Length": bytes.length,
            "Content-Disposition": "attachment; filename=Finora-Codex.exe",
          });
          return res.end(bytes);
        }
        if (a?.op === "windowsPackage" && !large) {
          portal.authenticated(ctx);
          const bytes = readFileSync(root + "/Finora-Windows.zip");
          res.writeHead(200, {
            "Content-Type": "application/zip",
            "Content-Disposition": "attachment; filename=Finora-Windows.zip",
          });
          return res.end(bytes);
        }
        if (
          large &&
          !(
            a?.op === "hub" &&
            (a.data?.op === "preview" ||
              (a.data?.op === "hybrid" && a.data.action === "upload") ||
              a.data?.op === "run")
          )
        )
          return reply(413, {});
        reply(200, await portal.act(a, ctx));
      } catch (e) {
        if (e instanceof Fault) return reply(e.status, { error: e.message });
        console.error("Web request failed", e.code || "internal");
        reply(500, { error: "Dịch vụ đang bận. Vui lòng thử lại." });
      }
    },
  );
}
