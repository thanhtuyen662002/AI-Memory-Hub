// Plays `codex app-server` while somebody signs in, as a program of its own.
// It keeps the sign-in in CODEX_HOME, as Codex does. `delay`: until the browser
// has answered, or -1 for a refusal. `node codex-login.mjs <delay> <who>`
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";

const delay = Number(process.argv[2]), who = process.argv[3] || "";
const say = (x) => console.log(JSON.stringify(x));
let ready = false;
createInterface({ input: process.stdin }).on("line", (line) => {
  const m = JSON.parse(line);
  if (m.method === "initialize") say({ id: m.id, result: {} });
  if (m.method === "initialized") ready = true;
  if (m.method === "account/rateLimits/read") say({ id: m.id, error: { message: "none" } });
  if (m.method !== "account/login/start" || !ready || m.params.type !== "chatgpt") return;
  say({ id: m.id, result: { type: "chatgpt", loginId: "l", authUrl: "https://auth.openai.com/oauth/authorize?state=ABCD-12345" } });
  setTimeout(() => {
    if (delay >= 0) {
      mkdirSync(process.env.CODEX_HOME, { recursive: true });
      writeFileSync(join(process.env.CODEX_HOME, "auth.json"), JSON.stringify({ who }));
    }
    say({ method: "account/login/completed", params: { loginId: "l", success: delay >= 0, error: null } });
  }, Math.max(0, delay));
});
