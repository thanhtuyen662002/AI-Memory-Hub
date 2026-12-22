// Local, one-use callback for the official Codex browser flow. No outbound
// network calls, account access, filesystem writes, or permanent listener.
import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
const origin = "https://memory.finora.io.vn";
const sha = value => createHash("sha256").update(value).digest("hex");
const hex = s => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
export function bridge() {
  let channel, expected, result, until = Date.now() + 300000;
  let timer;
  function clear() {
    channel = expected = result = null;
    clearTimeout(timer);
    server.close();
  }
  const server = createServer({ requestTimeout: 5000, headersTimeout: 4000,
    maxHeaderSize: 8192, connectionsCheckingInterval: 1000 }, async (req, res) => {
    const h = req.headers;
    const send = (status, data = {}) => {
      res.writeHead(status, { "Content-Type":"application/json" });
      res.end(JSON.stringify(data));
    };
    const nonce = randomBytes(16).toString("hex");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Connection","close");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; script-src 'nonce-" + nonce + "'; style-src 'nonce-" + nonce + "'");
    const local = "http://127.0.0.1:" + server.address()?.port;
    if ("http://" + h.host !== local || req.socket.remoteAddress !== "127.0.0.1" ||
        Date.now() >= until || req.url.length > 6500) return send(403);
    try {
      if (req.method === "GET" && req.url.startsWith("/auth/callback?")) {
        const params = new URLSearchParams(req.url.split("?").slice(1).join("?"));
        const state = params.get("state");
        const code = params.get("code");
        const denied = params.has("error");
        const valid = !!expected && !result && params.getAll("state").length === 1 &&
          sha(state) === expected && (denied ? !params.has("code") :
            params.getAll("code").length === 1 && /^[A-Za-z0-9_.~-]{8,4096}$/.test(code));
        if (valid) result = denied ? { denied:true } : { code, state };
        const message = !valid ? "Liên kết đã hết hạn hoặc không thuộc lượt này." :
          denied ? "Bạn chưa cấp quyền cho Codex." : "Đã nhận phản hồi của OpenAI.";
        res.writeHead(valid ? 200 : 400, { "Content-Type":"text/html; charset=utf-8" });
        return res.end(`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
          <title>Finora · Codex</title><script nonce="${nonce}">history.replaceState(null,"","/")</script>
          <style nonce="${nonce}">body{font:17px/1.6 system-ui;background:#f5f6fc;color:#212446;padding:7vw}main{margin:auto;max-width:480px;background:white;padding:32px;border-radius:18px}b{color:#5945c5}h1{font-size:24px}</style>
          <main><b>Memory Hub · Finora</b><h1>${message}</h1>Quay lại thẻ Memory Hub để kiểm tra kết quả. Bạn có thể đóng thẻ này.</main></html>`);
      }
      if (h.origin !== origin || !["/check","/bind","/read","/close"].includes(req.url))
        return send(403);
      res.setHeader("Access-Control-Allow-Origin",origin);
      res.setHeader("Vary","Origin");
      if (req.method === "OPTIONS") {
        res.setHeader("Access-Control-Allow-Methods","POST");
        res.setHeader("Access-Control-Allow-Headers","Content-Type, X-Finora");
        res.setHeader("Access-Control-Allow-Private-Network","true");
        return send(204);
      }
      if (req.method !== "POST" || h["x-finora"] !== "1" ||
          h["content-type"] !== "application/json" || h.cookie) return send(403);
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 500) return send(413);
      }
      const data = JSON.parse(raw);
      if (req.url === "/check") return send(channel ? 409 : 200, {finora:1});
      if (!hex(data.channel) || Date.now() >= until) return send(403);
      if (req.url === "/bind") {
        if (channel || !hex(data.expected)) return send(409);
        channel = data.channel;
        expected = data.expected;
        until = Date.now() + 180000;
        clearTimeout(timer);
        timer = setTimeout(clear,180000);
        return send(200,{ok:true});
      }
      if (channel !== data.channel) return send(403);
      if (req.url === "/read" && !result) return send(200,{pending:true});
      const payload = req.url === "/read" ? result : {ok:true};
      send(200,payload);
      clear();
    } catch { send(400); }
  });
  server.maxConnections = 15;
  server.on("listening",()=> { timer = setTimeout(clear,300000); });
  server.on("close",()=>clearTimeout(timer));
  return server;
}
if (import.meta.main) {
  const server = bridge();
  server.on("error",()=>{
    console.error("Không mở được cổng 1455. Kiểm tra cửa sổ đăng nhập Codex đang mở rồi thử lại.");
    process.exitCode = 1;
  });
  server.listen(1455,"127.0.0.1",()=>{
    console.log("Finora · Đăng nhập Codex\nQuay lại memory.finora.io.vn, nhấn Bắt đầu đăng nhập.\nGiữ cửa sổ này mở. Tiện ích sẽ tự đóng sau khi dùng.");
  });
}
