// Which account an AI of this PC is signed in to, as its own program noted it in
// the home the Hub gave it. Only shown on this PC: never saved, never sent.
import { closeSync, openSync, readFileSync, readSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const mail = /^[^\s@"<>]{1,64}@[^\s@"<>]{1,190}$/;
const said = (...all) => {
  for (const x of all) if (typeof x === "string" && mail.test(x.trim())) return x.trim();
  for (const x of all) if (typeof x === "string" && x.trim()) return x.trim().slice(0, 80);
  return "";
};
const json = (path) => {
  try {
    if (statSync(path).size > 20e6) return {};
    return JSON.parse(readFileSync(path, "utf8")) || {};
  } catch {
    return {};
  }
};
const list = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};
// The part of a signed ticket that says who it is for. Nothing is decided by it.
const claims = (token) => {
  try {
    return JSON.parse(Buffer.from(String(token).split(".")[1], "base64url").toString()) || {};
  } catch {
    return {};
  }
};
// The program writes the name right after it started, so the beginning is enough.
const start = (path) => {
  let f;
  try {
    f = openSync(path, "r");
    const b = Buffer.alloc(131072);
    return b.toString("utf8", 0, readSync(f, b, 0, b.length, 0));
  } catch {
    return "";
  } finally {
    if (f !== undefined) closeSync(f);
  }
};
const readers = {
  codex(home) {
    const { email, name } = claims(json(join(home, ".codex", "auth.json")).tokens?.id_token);
    return said(email, name);
  },
  claudecode(home) {
    for (const dir of [join(home, ".claude"), home]) {
      const a = json(join(dir, ".claude.json")).oauthAccount, who = a && said(a.emailAddress, a.displayName);
      if (who) return who;
    }
    return "";
  },
  antigravity(home, apart) {
    const dir = join(home, ".gemini", "antigravity-cli");
    if (apart)
      for (const n of list(dir).filter((n) => n.startsWith("antigravity-oauth-token"))) {
        const who = said(json(join(dir, n)).id_token_email);
        if (who) return who;
      }
    // Its names hold the time, so the newest is the last.
    const logs = list(join(dir, "log")).filter((n) => /^cli-.*\.log$/.test(n)).sort().reverse().slice(0, 5);
    for (const n of logs) {
      const who = said([...start(join(dir, "log", n)).matchAll(/applyAuthResult: email=([^\s,]+)/g)].at(-1)?.[1]);
      if (mail.test(who)) return who;
    }
    return "";
  },
};
export const identity = (p, home) => (p.method === "api" || p.method === "token" ? "" : readers[p.agent]?.(home, p.apart) || "");
