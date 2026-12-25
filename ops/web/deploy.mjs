// Run from repo root after build:web. The only bootstrap input is an email and the SHA-256 digest.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { credentials, connect } from "../../agent/vps.mjs";
const [folder] = process.argv.slice(2);
const seed = readFileSync(0, "utf8").trim();
if (seed) {
  const { email, digest } = JSON.parse(seed);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\w{64}$/.test(digest))
    throw Error("Invalid bootstrap");
}
const archive = execFileSync(
  "tar.exe",
  [
    "-czf",
    "-",
    "-C",
    ".local/enterprise",
    "server.mjs",
    "engine.mjs",
    "embedding.mjs",
    "document-worker.mjs",
    "public/hub.svg",
    "public/Finora-Windows.zip",
    "public/Finora-Windows.json",
    "public/Finora-Codex.exe",
    "public/Cai-Hub-Windows.exe",
    "public/Hub-Tim-Y.zip",
    "public/app.css",
    "public/app.js",
    "public/theme.js",
    "public/index.html",
    "public/inter.woff2",
    "public/viet.woff2",
    "-C",
    "../../ops/web",
    "install.sh",
    "check-idle.mjs",
    "Caddyfile",
    "finora-web.service",
    "finora-engine.service",
    "finora-https.service",
  ],
  { maxBuffer: 128 * 1024 * 1024 },
);
const client = await connect(credentials(folder));
try {
  const tmp = (
    await client.run("umask 077; mktemp -d /tmp/finora.XXXXXXXXXXXX")
  ).trim();
  if (!/^\/tmp\/finora\.[A-Za-z0-9]{12}$/.test(tmp))
    throw Error("Invalid staging directory");
  try {
    await client.run(
      "cd " +
        tmp +
        ' && tar -xzf - && sed -i "s/\\r$//" install.sh Caddyfile *.service',
      archive,
      // Some 50 MB, also over a slow line.
      900000,
    );
    if (seed) await client.run("umask 077; cat > " + tmp + "/initial", seed);
    const result = await client.run(
      "cd " + tmp + " && { bash install.sh 2>&1 || echo DEPLOY_FAILED; }",
      "",
      // It waits up to a minute for the website, and may have to go back.
      180000,
    );
    console.log(result);
    if (result.includes("DEPLOY_FAILED")) process.exitCode = 1;
  } finally {
    await client.run("rm -rf -- " + tmp);
  }
} finally {
  client.close();
}
