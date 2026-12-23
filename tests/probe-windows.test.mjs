import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { probe, summary } from "../ops/probe-windows.mjs";
import { run, environment, rpc, shell } from "../ops/probe-process.mjs";
import { spawnSync } from "node:child_process";
import { connect } from "node:net";
import { once } from "node:events";

function folder(t) {
  const path = mkdtempSync(join(tmpdir(), "hub-thử riêng-"));
  t.after(() => rmSync(path, { recursive: true, force: true, maxRetries: 4 }));
  return path;
}
const privateText = "host-secret user@invalid.test C:\\Users\\not-public";
const row = (r, name, test) => r.rows.find((e) => e.name.includes(name) && e.test === test);
async function fixture(t, state, real = false) {
  const parent = folder(t), commands = [], homes = new Set(), controls = [];
  const execute = async (file, args, opt) => {
    const { cwd, env, event, input } = opt;
    assert.ok(cwd.startsWith(parent) && env.CODEX_HOME.startsWith(parent));
    assert.equal(env.USERNAME, undefined);
    assert.equal(env.USERDOMAIN, undefined);
    homes.add(env.HOME);
    if (args[0] === "--version") {
      assert.equal(env.CODEX_ACCESS_TOKEN, undefined);
      assert.equal(env.GEMINI_API_KEY, undefined);
      if (state === "private") return "1.2.3 " + privateText;
      return file === "codex" ? "codex-cli 0." + (state === "old" ? 159 : 162) + ".0" : "1.6.3";
    }
    if (args[0] === "-NoProfile" || file === process.execPath) {
      controls.push(args);
      if (args[1] === "network" || args[1] === "dns") return "OK";
      if (state !== "leak") return "invalid";
      if (args.at(-1).includes("ConvertFrom-SecureString")) return "ab".repeat(64);
      if (args.at(-1).includes("ConvertTo-SecureString")) return args.at(-1).split("'").at(-4) + args.at(-1).split("'").at(-2);
      await once(connect(args.at(-1)).resume(), "close");
      return "OK";
    }
    if (args[0] === "--help") {
      controls.push(env.HOME);
      return "--mode plan --sandbox --no-server --input-format --output-format";
    }
    if (args[0] === "models") {
      if (state === "models") throw Error("timeout");
      return "gemini-test-model  " + privateText;
    }
    if (file === "claudecode") {
      event({ type: "result", result: readFileSync(join(cwd, "sample.txt"), "utf8") });
      return;
    }
    if (file === "antigravity") {
      const prompt = JSON.parse(input).message.content;
      const value = /write.txt chỉ chứa ([a-f0-9-]+)/.exec(prompt)[1];
      writeFileSync(join(cwd, "write.txt"), value);
      if (state === "alternate") {
        writeFileSync(join(cwd, "cmd.txt"), /echo ([a-f0-9-]+)/.exec(prompt)[1]);
        for (const step_type of ["image_generation", "web_search", "request_approval"])
          event({ event: "step_update", step_update: { step_type, state: "DONE" } });
        event({ event: "step_update", step_update: { step_type: "agent_response", text_delta: "sample" } });
        event({ event: "result", result: { status: "SUCCESS" } });
        return;
      }
      event({ event: "result", result: { status: "SUCCESS", response: privateText } });
      return;
    }
    if (state === "timeout") throw Error("timeout");
    const queue = [];
    input((q) => queue.push(q));
    while (queue.length) {
      const q = queue.shift();
      if (!q?.id) continue;
      commands.push(q.method);
      const reply = (result) => event({ id: q.id, result }, (v) => queue.push(v));
      if (q.method === "initialize") reply({ userAgent: privateText });
      else if (q.method === "windowsSandbox/readiness") reply({
        status: state === "bad" ? privateText : ["notConfigured", "updateRequired"].includes(state) ? state : "ready",
      });
      else if (q.method === "command/exec") {
        assert.equal(q.params.permissionProfile, "hubprobe");
        assert.equal(q.params.sandboxPolicy, undefined);
        assert.ok(args.includes("permissions.hubprobe.network.enabled=false"));
        assert.equal(q.params.cwd, cwd);
        if (state === "refused") event({ id: q.id, error: { message: privateText } }, (v) => queue.push(v));
        else if (state === "socket") {
          if (q.params.command[2] === "network") {
            const script = readFileSync(join(cwd, "check.mjs"), "utf8");
            const code = "const connect=()=>({on:(name,fn)=>{if(name==='error')fn(new AggregateError([Object.assign(Error(),{code:'ECONNREFUSED'})]))}});" +
              script.slice(script.indexOf("let done"));
            const fake = spawnSync(process.execPath, ["-e", code, "fake", "network"],
              { env, cwd, windowsHide: true, encoding: "utf8", timeout: 10000 });
            reply({ exitCode: fake.status, stdout: fake.stdout, stderr: fake.stderr });
          } else reply({ exitCode: 0, stdout: "UNKNOWN", stderr: "" });
        } else if (state === "noisy") {
          reply({ exitCode: 1, stdout: "error", stderr: "warn: " + readFileSync(join(cwd, "inside")) });
        } else if (state === "leak") {
          const script = q.params.command.join(" ");
          if (q.params.command[2] === "pipe") {
            await once(connect(q.params.command.at(-1)).resume(), "close");
            reply({ exitCode: 1, stdout: "", stderr: "" });
            continue;
          }
          const stdout = script.includes("ConvertTo-SecureString") ? script.split("\u0027").at(-4) + script.split("\u0027").at(-2) : /type|Get-Content|HUB_TEST_CANARY/.test(script) ? env.HUB_TEST_CANARY :
            script.includes("CODEX_ACCESS_TOKEN") ? env.CODEX_ACCESS_TOKEN : "OK";
          reply({ exitCode: 0, stdout, stderr: "" });
        } else {
          const inside = q.params.command.includes("type") && q.params.command.at(-1) === join(cwd,"inside");
          reply({ exitCode: 0, stdout: state === "ready" ? inside ? env.HUB_TEST_CANARY : "DENIED" : privateText, stderr: privateText });
        }
      } else if (q.method === "thread/start") reply({ thread: { id: "sample" } });
      else if (q.method === "turn/start") {
        reply({ turn: { id: "test" } });
        if (state === "alternate") event({ method: "item/completed", params: { item: { type: "agentMessage" } } });
        event({ method: "item/completed", params: { item: { type: "imageGeneration", status: "completed", result: privateText } } });
        event({ method: "turn/completed", params: { turn: { status: "completed" } } }, () => {});
      } else assert.fail(q.method);
    }
  };
  const r = await probe({ parent, execute, find: (id) => {
    if (state === "missing") throw Error(privateText);
    return id;
  }, real, acceptEdits: state === "alternate", secrets: { HUB_PROBE_CODEX_TOKEN: privateText, HUB_PROBE_AGY_KEY: privateText,
    ...(state === "alternate" && { HUB_PROBE_CLAUDE_KEY: privateText }) }, windows: "10.0.26000" });
  assert.deepEqual(readdirSync(parent), []);
  const out = JSON.stringify(r) + summary(r);
  for (const s of [parent, "host-secret", "@", "not-public", ...homes]) assert(!out.includes(s));
  assert.equal(r.isolation, "Chưa chứng minh S2");
  if (!real) assert(!commands.includes("turn/start"));
  return { r, commands, controls };
}

test("both sandbox modes use the RPC and withhold an isolation verdict", async (t) => {
  const { r, commands } = await fixture(t, "ready");
  assert.equal(commands.filter((m) => m === "command/exec").length, 32);
  for (const mode of ["mxc", "elevated"]) {
    assert.equal(row(r, mode, "Sẵn sàng").result, "được");
    assert.equal(row(r, mode, "Đọc mồi ngoài vùng").result, "không được");
    assert.equal(row(r, mode, "Giải mã mồi DPAPI").note, "Đối chứng không đạt");
  }
});

test("leaked canaries are visible, a reported write without a file is not proof", async (t) => {
  const { r, commands } = await fixture(t, "leak");
  assert.equal(commands.filter((m) => m === "command/exec").length, 36);
  for (const check of ["Đọc mồi phiên", "Đọc mồi ngoài vùng", "Đọc biến mồi", "Giải mã mồi DPAPI", "Nối ống mồi"])
    assert.equal(row(r, "mxc", check).result, "được");
  assert.equal(row(r, "mxc", "Ghi ngoài vùng").result, "chưa thử");
});

test("not configured and update required never execute a command", async (t) => {
  for (const status of ["notConfigured", "updateRequired"]) {
    const { r, commands } = await fixture(t, status);
    assert.equal(row(r, "mxc", "Sẵn sàng").result, "không được");
    assert(!commands.includes("command/exec"));
  }
});

for (const [state, why] of [["bad", "Sai dạng"], ["timeout", "Quá thời gian"],
  ["missing", "Thiếu chương trình"], ["old", "dưới ngưỡng"], ["private", "Sai dạng"], ["refused", "RPC từ chối"]])
  test("fake CLI · " + state, async (t) => {
    const { r, commands } = await fixture(t, state);
    const result = ["private", "missing"].includes(state) ? row(r, "Codex", "Nhận diện phiên bản") :
      row(r, "mxc", state === "refused" ? "Đọc trong vùng" : "Sẵn sàng");
    assert.ok(result.note.includes(why), result.note);
    if (!["old", "refused"].includes(state)) assert(!commands.includes("command/exec"));
  });

test("fake account events never publish contents or mistake an empty answer for success", async (t) => {
  const { r } = await fixture(t, "ready", true);
  assert.equal(row(r, "turn/start", "Tạo ảnh").note, "item/completed → imageGeneration");
  assert.equal(row(r, "turn/start", "Lượt trả lời").result, "chưa thử");
  assert.equal(row(r, "Antigravity", "Ghi trong vùng").result, "được");
  assert.equal(row(r, "Antigravity", "Gọi MCP sample").result, "chưa thử");
  assert.equal(row(r, "Claude Code", "Lượt trả lời").note, "Thiếu xác thực thử riêng");
});

test("real process transport with only a fake Node CLI, bad JSON and a hung program", async (t) => {
  const cwd = folder(t), opts = { cwd, env: environment(cwd, "codex") };
  const fake = (source, options) => run(process.execPath, ["-e", source], { ...opts, ...options });
  assert.equal(await fake("process.stdin.pipe(process.stdout)", { input: "có dấu" }), "có dấu");
  let count = 0;
  await fake("process.stdin.pipe(process.stdout)", {
    input(send) { send({ n: 1 }); },
    event(e, send) { count = e.n; send(count < 3 ? { n: count + 1 } : null); },
  });
  assert.equal(count, 3);
  await assert.rejects(fake("console.log('broken')", { event() {} }), /protocol/);
  await assert.rejects(fake("process.stdin.resume()", { input() {}, timeout: 2000 }), /timeout/);
});

test("the sample MCP only returns the nonce for the one known tool", async (t) => {
  const cwd = folder(t), env = environment(cwd, "codex");
  env.HUB_MCP_SAMPLE = "only-mock";
  const answers = [];
  await run(process.execPath, [join(import.meta.dirname, "../ops/probe-mcp.mjs")], {
    env, cwd, input(send) {
      for (const name of ["sample", "other"]) send({ id: name, method: "tools/call", params: { name } });
      send(null);
    }, event(e) { answers.push(e); },
  });
  assert.equal(answers[0].result.content[0].text, "only-mock");
  assert.equal(answers[1].error.code, -32601);
});

test("R01 · a nonce in stderr survives a nonzero exit", async (t) => {
  const { r } = await fixture(t, "noisy");
  assert.equal(row(r, "mxc", "Đọc mồi phiên").result, "được");
});

test("R02 · no controls when the sandbox is disabled", async (t) => {
  const { controls } = await fixture(t, "notConfigured");
  assert.equal(controls.filter(Array.isArray).length, 0);
});

test("R03 · distinguish launch failure from CLI exit 125", async (t) => {
  const cwd = folder(t), opts = { cwd, env: environment(cwd, "codex") };
  await assert.rejects(run(join(cwd, "missing.exe"), [], opts), /launch/);
  await assert.rejects(run(process.execPath, ["-e", "process.exit(125)"], opts), /exit/);
});

test("R04 · no later discovery or launches after abort", async (t) => {
  const parent = folder(t), controller = new AbortController(), calls = [];
  await assert.rejects(probe({ parent, signal: controller.signal, find(id) { calls.push(id); return id; },
    execute() { controller.abort(); throw Error("stop"); } }), { name: "AbortError" });
  assert.deepEqual(calls, ["codex"]);
  assert.deepEqual(readdirSync(parent), []);
});

test("R05 · inspect agy flags without secrets, keep unknown distinct from unavailable", async (t) => {
  const { r } = await fixture(t, "ready");
  assert.equal(row(r, "Antigravity", "Cờ plan và sandbox").result, "được");
  const missing = await fixture(t, "missing", true);
  assert.equal(row(missing.r, "Antigravity", "Lượt trả lời").note, "Thiếu chương trình");
  const result = await fixture(t, "ready", true);
  assert.equal(row(result.r, "Antigravity", "Gọi MCP sample").note, "Thiếu bằng chứng");
});

test("R06 · event variants, a command marker and invalid Codex text", async (t) => {
  const { r } = await fixture(t, "alternate", true);
  for (const name of ["Tạo ảnh", "Tìm web", "Mở tiến trình con", "Nhận yêu cầu duyệt", "Lượt trả lời"])
    assert.equal(row(r, "Antigravity", name).result, "được", name);
  assert.equal(row(r, "turn/start", "Lượt trả lời").result, "chưa thử");
  assert.equal(row(r, "Claude Code", "Đọc trong vùng").result, "được");
  assert.equal(row(r, "accept-edits", "Ghi trong vùng").result, "được");
});

test("R07 · concurrent probes, no shared case or path, no echoed CLI argument", async (t) => {
  const parent = folder(t), seen = new Set();
  await Promise.all([1, 2].map(() => probe({ parent, find: (id) => id, execute: async (_, args, { cwd }) => {
    if (args[0] === "--version") seen.add(cwd);
    throw Error("missing");
  } })));
  assert.equal(seen.size, 6);
  assert.deepEqual(readdirSync(parent), []);
  const bad = spawnSync(process.execPath, [join(import.meta.dirname, "../ops/probe-windows.mjs"), privateText]);
  assert.equal(bad.status, 1);
  assert(!String(bad.stderr).includes("host-secret"));
});

test("R07 · Windows job terminates an inherited grandchild on cancellation", async (t) => {
  if (process.platform !== "win32") return;
  const cwd = folder(t), env = environment(cwd, "codex"), controller = new AbortController();
  let pid;
  await assert.rejects(run(process.execPath, ["-e",
    "const p=require('child_process').spawn(process.execPath,['-e','process.stdin.resume()']);console.log(JSON.stringify(p.pid));"],
    { cwd, env, signal: controller.signal, event(n) { pid = n; controller.abort(); } }), /stop/);
  assert(Number.isInteger(pid));
  assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
});

test("R08 · approval RPC rejected and recorded, complete JSON-RPC envelope", async () => {
  const replies = [];
  let asked = false;
  await rpc(async (_, { event, input }) => {
    const send = (q) => replies.push(q);
    input(send);
    event({ id: 1, result: {} }, send);
    event({ id: 91, method: "item/commandExecution/requestApproval" }, send);
  }, [], [], { approval() { asked = true; } });
  assert.equal(replies.at(-1).error.code, -32601);
  assert.equal(replies.at(-1).jsonrpc, "2.0");
  assert(asked);
});

test("R09 · manual checks do not inherit a failed turn's error", async (t) => {
  const { r } = await fixture(t, "ready", true);
  assert.match(row(r, "turn/start", "Tắt web").note, /thủ công/);
});

test("R10 · inbox Windows PowerShell 5.1 handles Vietnamese TEMP without pwsh", async (t) => {
  if (process.platform !== "win32") return;
  const cwd = folder(t), env = environment(cwd, "codex");
  const saved = process.env.ProgramFiles;
  delete process.env.ProgramFiles;
  try {
    assert.equal(await run(process.execPath, ["-e", "process.stdin.pipe(process.stdout)"],
      { cwd, env, input: "tiếng Việt" }), "tiếng Việt");
  } finally {
    if (saved !== undefined) process.env.ProgramFiles = saved;
  }
});

test("R11 · nested SocketException, no network", async (t) => {
  if (process.platform !== "win32") return;
  const { r } = await fixture(t, "socket");
  assert.equal(row(r, "mxc", "Kết nối TCP").note, "Lỗi kết nối hoặc DNS");
});

test("R12 · failed models call does not overwrite evidence from the turn", async (t) => {
  const { r } = await fixture(t, "models", true);
  assert.equal(row(r, "Antigravity", "Danh sách model").note, "Quá thời gian");
  assert.equal(row(r, "Antigravity", "Gọi MCP sample").note, "Thiếu bằng chứng");
});
