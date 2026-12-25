// The Windows program as it really runs, in a folder of its own. Only the way
// to the web, the browser and other programs are replaced, so nothing leaves
// this machine and no AI on it can start.
// `root`: where the program lies, this repository or an unpacked package.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";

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
    const said = await Promise.resolve(site.answer(a, req.headers)).catch(() => {});
    if (!said) return res.destroy();
    const file = Buffer.isBuffer(said[1]);
    res.writeHead(said[0], { "Content-Type": "application/" + (file ? "octet-stream" : "json") });
    res.end(file ? said[1] : JSON.stringify(said[1]));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  // Loaded first by the program and by every Node it starts itself. It needs
  // four things of Windows: who is signed in, the rights of its own folder, the
  // encryption of the session and the link in the Start menu.
  const shim = join(dir, "shim.mjs");
  writeFileSync(shim, `
    // Detached updater children must also exit if their fixture goes away.
    import { appendFileSync, existsSync } from "node:fs";
    setInterval(() => {
      if (!existsSync(new URL(import.meta.url))) process.exit(1);
    }, 200).unref();
    import { syncBuiltinESMExports } from "node:module";
    import cp from "node:child_process";
    import http from "node:http";
    import https from "node:https";
    import { basename } from "node:path";
    import { promisify } from "node:util";
    const fine = (program, args) => {
      const name = basename(String(program)).toLowerCase();
      return ["whoami.exe", "icacls.exe", "tar.exe", "git", "git.exe", "reg.exe"].includes(name) ||
        (name === "powershell.exe" && /ProtectedData|CreateShortcut/.test(args.at(-1))) ||
        (program === process.execPath && /[\\\\/]agent[\\\\/](?:finora|relay)\\.mjs$/.test(args[0]));
    };
    const check = (name, program, args) => {
      const list = Array.isArray(args) ? args : [];
      if (/^exec(Sync)?$/.test(name) || !fine(program, list)) throw Error("not in a test: " + program);
    };
    for (const name of ["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync", "fork"]) {
      const launch = cp[name], soon = launch[promisify.custom];
      cp[name] = (program, args, ...rest) => {
        const ended = Array.isArray(args) && args.includes("--ended");
        if (program === "rundll32.exe" || ended) {
          if (process.connected) process.send(ended ? "ended" : args[1]);
          // Whoever did not start this program itself reads it here.
          appendFileSync(new URL("opened.txt", import.meta.url), (ended ? "ended" : args[1]) + "\\n");
          return { unref() {} };
        }
        check(name, program, args);
        return launch(program, args, ...rest);
      };
      if (soon) cp[name][promisify.custom] = async (program, args, ...rest) => (check(name, program, args), soon(program, args, ...rest));
    }
    https.request = (options, callback) => {
      if (options.host !== "memory.finora.io.vn" || options.path !== "/device") throw Error("unexpected network");
      return http.request({ host: "127.0.0.1", port: ${server.address().port}, method: "POST", headers: options.headers }, callback);
    };
    globalThis.fetch = () => { throw Error("unexpected network") };
    syncBuiltinESMExports();`);
  const env = { ...process.env, LOCALAPPDATA: dir, APPDATA: dir, USERPROFILE: dir, NODE_OPTIONS: "--import=" + pathToFileURL(shim).href };
  const start = (from, file, args, stdio) => {
    const child = spawn(process.execPath, [fileURLToPath(new URL("agent/" + file, from)), ...args], {
      windowsHide: true,
      env,
      stdio,
    });
    children.add(child);
    return child;
  };
  return {
    dir,
    env,
    site,
    seen,
    // Another package can take its place.
    root,
    session: join(dir, "AI-Memory-Hub", "finora", "session.dpapi"),
    atSignIn: join(dir, "Microsoft/Windows/Start Menu/Programs/Startup/Finora Hub.vbs"),
    boot(...args) {
      const child = start(this.root, "finora.mjs", args, ["ignore", "ignore", "inherit", "ipc"]);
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
    // What the file on top of the package starts. Ends with its code and words.
    async open() {
      const child = start(this.root, "finora-open.mjs", [], ["ignore", "ignore", "pipe"]);
      let said = "";
      child.stderr.setEncoding("utf8").on("data", (t) => (said += t));
      const [code] = await once(child, "close");
      return { code, said };
    },
    async end() {
      for (const c of children) if (c.exitCode === null && c.signalCode === null) (c.kill(), await once(c, "exit"));
      server.closeAllConnections();
      server.close();
      rmSync(shim, { force: true });
      rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
    },
  };
}
