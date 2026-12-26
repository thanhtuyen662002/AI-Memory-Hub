import { createHmac } from "node:crypto";
import http from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const origin = "http://127.0.0.1:47830";
export function createWebServer(hub, gate, call, probe) {
  let busy = false,
    localStatus;
  return http.createServer(async (req, res) => {
    const origin = hub.origin || "http://127.0.0.1:47830";
    const fail = (n) => {
      res.writeHead(n, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(
        n === 503
          ? "Chưa nối được VPS. Kiểm tra mạng rồi tải lại trang."
          : "Yêu cầu không hợp lệ.",
      );
    };
    if (
      "http://" + req.headers.host !== origin ||
      (req.headers.origin && req.headers.origin !== origin) ||
      (!["same-origin", "none", undefined].includes(
        req.headers["sec-fetch-site"],
      ) &&
        !(
          req.method === "GET" &&
          req.url === "/" &&
          req.headers["sec-fetch-mode"] === "navigate" &&
          req.headers["sec-fetch-dest"] === "document"
        ))
    )
      return fail(403);
    const path = req.url;
    if (path === "/hub/ready" && req.method === "POST") {
      let n = "";
      for await (const b of req) {
        n += b;
        if (n.length > 36) return fail(400);
      }
      if (!/^[a-f0-9-]{36}$/.test(n)) return fail(400);
      return res.end(createHmac("sha256", hub.token).update(n).digest("hex"));
    }
    if (path === "/hub/account") return gate.api(req, res);
    if (hub.suspended && path.startsWith("/hub/")) return fail(403);
    if (
      (path.startsWith("/hub/") || path === "/api/status") &&
      !(
        req.headers.authorization === "Bearer " + hub.clientToken &&
        !req.headers.origin &&
        path === "/hub/action"
      )
    ) {
      if (!gate.checked) {
        try {
          await gate.boot();
        } catch {
          return fail(503);
        }
      }
      if (gate.email && !gate.valid(req)) return fail(403);
    }
    if (path.startsWith("/hub/")) return hub.api(req, res);
    const scan = req.method === "POST" && path === "/api/status";
    if (
      !/^\/(|hub\.svg|theme\.js|assets\/[\w.-]+\.(css|js|woff2|svg)|api\/status)$/.test(
        path,
      )
    )
      return fail(404);
    if (
      scan &&
      (req.headers.origin !== origin || req.headers["x-hub-scan"] !== "1")
    )
      return fail(403);
    if (!scan && req.method !== "GET") return fail(405);
    if (scan && busy) return fail(409);
    if (!scan && path !== "/api/status") {
      try {
        const name = path === "/" ? "index.html" : path.slice(1);
        const mime = {
          html: "text/html; charset=utf-8",
          js: "text/javascript",
          css: "text/css",
          svg: "image/svg+xml",
          woff2: "font/woff2",
        };
        const bytes = readFileSync(join(process.cwd(), "dist", name));
        res.writeHead(200, {
          "Content-Type": mime[name.split(".").pop()],
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy":
            "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; img-src 'self' data:; media-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'",
        });
        return res.end(bytes);
      } catch {
        return fail(404);
      }
    }
    if (scan) busy = true;
    try {
      if (scan || !localStatus) localStatus = await probe();
      const r = await call(path);
      const bytes = r.ok
        ? Buffer.from(
            JSON.stringify({ ...(await r.json()), snapshot: localStatus }),
          )
        : Buffer.from(await r.arrayBuffer());
      for (const name of [
        "content-type",
        "cache-control",
        "content-security-policy",
        "x-content-type-options",
      ])
        if (r.headers.has(name)) res.setHeader(name, r.headers.get(name));
      res.writeHead(r.status);
      res.end(bytes);
    } catch {
      fail(503);
    } finally {
      if (scan) busy = false;
    }
  });
}
