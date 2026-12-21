// SSH forced command. The key is bound to a single account and cannot select a URL.
import { createInterface } from "node:readline";
const id = process.argv[2];
if (!/^[a-f0-9-]{36}$/.test(id)) process.exit(1);
const lines = createInterface({ input: process.stdin });
for await (const line of lines) {
  let seq;
  try {
    if (line.length > 11000000) break;
    const a = JSON.parse(line);
    seq = a.seq;
    if (
      !Number.isSafeInteger(seq) ||
      !["/api/status", "/api/sync", "/api/account", "/api/hybrid"].includes(
        a.path,
      )
    )
      break;
    const account = a.path === "/api/account";
    if (account && a.body.length > 4096) break;
    const token = /^[a-f0-9]{64}$/.test(a.token) ? a.token : "";
    const r = await fetch("http://127.0.0.1:47831" + a.path, {
      method: a.path === "/api/status" ? "GET" : "POST",
      headers: { "X-Hub-Person": id, Authorization: "Member " + token },
      body:
        a.path === "/api/status"
          ? undefined
          : account
            ? JSON.stringify({ ...JSON.parse(a.body), id })
            : a.body,
      signal: AbortSignal.timeout(35000),
      redirect: "error",
    });
    process.stdout.write(
      JSON.stringify({ seq, status: r.status, body: await r.text() }) + "\n",
    );
  } catch {
    process.stdout.write(JSON.stringify({ seq, status: 503, body: "" }) + "\n");
  }
}
