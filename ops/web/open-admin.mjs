import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import https from "node:https";
import { Resolver } from "node:dns/promises";
const site = "https://memory.finora.io.vn/", title = "AI Memory Hub 2.0 · Finora";
const ticket = readFileSync(0, "utf8").trim();
if (!/^[a-f0-9]{64}$/.test(ticket)) process.exit(1);
// Windows and the browser may use different DNS caches. Both paths verify
// the certificate against the public hostname before opening a browser.
async function reachable() {
  const page = await fetch(site, {
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (page)
    return page.ok && (await page.text()).includes(title);
  const host = new URL(site).hostname;
  const resolver = new Resolver({ timeout: 3000, tries: 2 });
  resolver.setServers(["1.1.1.1", "1.0.0.1"]);
  const [address] = await resolver.resolve4(host);
  if (!address) return false;
  return new Promise((resolve) => {
    https
      .get(
        {
          host: address,
          servername: host,
          headers: { Host: host },
          signal: AbortSignal.timeout(8000),
        },
        (res) => {
          let text = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            if (text.length < 8192) text += chunk;
          });
          res.on("end", () =>
            resolve(
              res.statusCode === 200 && text.includes(title),
            ),
          );
          res.on("error", () => resolve(false));
        },
      )
      .on("error", () => resolve(false));
  });
}
if (!(await reachable().catch(() => false))) process.exit(1);
const path = "/" + randomBytes(32).toString("hex");
let host,
  used = false;
const server = createServer((req, res) => {
  if (
    used ||
    req.method !== "GET" ||
    req.headers.host !== host ||
    req.url !== path ||
    req.headers["sec-fetch-site"] === "cross-site"
  ) {
    res.writeHead(404);
    return res.end();
  }
  used = true;
  res.writeHead(302, {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    Location: site + "#invite=" + ticket,
  });
  res.end();
  server.close();
});
server.listen(0, "127.0.0.1", () => {
  host = "127.0.0.1:" + server.address().port;
  spawn(
    "rundll32.exe",
    ["url.dll,FileProtocolHandler", "http://" + host + path],
    { windowsHide: true, stdio: "ignore" },
  ).unref();
});
setTimeout(() => {
  server.close();
  if (!used) process.exitCode = 1;
}, 60000).unref();
