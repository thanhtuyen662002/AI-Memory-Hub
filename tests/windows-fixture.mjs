// The Windows program as it really runs, in a folder of its own. Only the way
// to the web and the browser are replaced, so nothing leaves this machine.
// `root`: where the program lies, this repository or an unpacked package.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";

export async function windows(root = new URL("../", import.meta.url)) {
  const dir = mkdtempSync(join(tmpdir(), "finora-")),
    children = new Set(),
    seen = [];
  // The website: answers with [status, body], or cuts the line without one.
  const site = { answer: () => [200, {}] };
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const b of req) raw += b;
    const a = JSON.parse(raw);
    seen.push(a);
    const said = site.answer(a);
    if (!said) return res.destroy();
    res.writeHead(said[0], { "Content-Type": "application/json" });
    res.end(JSON.stringify(said[1]));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const js = `
    import { syncBuiltinESMExports } from "node:module";
    import cp from "node:child_process";
    import http from "node:http";
    import https from "node:https";
    const launch = cp.spawn;
    cp.spawn = (program, args, options) => {
      const ended = args?.includes("--ended");
      if (program !== "rundll32.exe" && !ended) return launch(program, args, options);
      process.send(ended ? "ended" : args[1]);
      return { unref() {} };
    };
    https.request = (options, callback) => {
      if (options.host !== "memory.finora.io.vn" || options.path !== "/device") throw Error("unexpected network");
      return http.request({ host: "127.0.0.1", port: ${server.address().port}, method: "POST", headers: options.headers }, callback);
    };
    globalThis.fetch = () => { throw Error("unexpected network") };
    syncBuiltinESMExports();
    await import(${JSON.stringify(new URL("agent/finora.mjs", root).href)});`;
  return {
    dir,
    site,
    seen,
    session: join(dir, "AI-Memory-Hub", "finora", "session.dpapi"),
    atSignIn: join(dir, "Microsoft/Windows/Start Menu/Programs/Startup/Finora Hub.vbs"),
    boot(...args) {
      const child = spawn(process.execPath, ["--input-type=module", "-e", js, "--", ...args], {
        windowsHide: true,
        env: { ...process.env, LOCALAPPDATA: dir, APPDATA: dir, USERPROFILE: dir },
        stdio: ["ignore", "ignore", "inherit", "ipc"],
      });
      children.add(child);
      const gone = once(child, "exit");
      // `next`: the address of the next page it opens, or "ended".
      return {
        child,
        gone,
        next: () => Promise.race([
          once(child, "message").then(([m]) => m),
          gone.then(([code]) => { throw Error("The program ended with " + code + " and opened nothing."); }),
        ]),
      };
    },
    async end() {
      for (const c of children) if (c.exitCode === null && c.signalCode === null) (c.kill(), await once(c, "exit"));
      server.closeAllConnections();
      server.close();
      rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
    },
  };
}
