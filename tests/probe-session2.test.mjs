import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { environment, rpc, run } from "../ops/probe-process.mjs";
import { probe } from "../ops/probe-windows.mjs";

const report = () => readFileSync(new URL("../docs/nang-cap/KET-QUA-DO.vi.md", import.meta.url), "utf8");
function strict(q) {
  if (q.method === "initialize") return q.params.capabilities?.experimentalApi === true;
  if (q.method !== "command/exec") return true;
  return Object.keys(q.params).sort().join() === "command,cwd,permissionProfile,timeoutMs" &&
    q.params.permissionProfile === "hubprobe";
}
async function simulate({ enforce = false, refuse = false, pc = false, failControl = false } = {}) {
  const seen = [], errors = [];
  const r = await probe({ pc, find: id => id, execute: async (file, args, opt) => {
    if (args[0] === "--version") return "0.180.0";
    if (args[0] === "--help") return "--mode plan";
    if (file !== "codex") throw Error("control");
    const queue = [], send = v => queue.push(v);
    opt.input(send);
    while (queue.length) {
      const q = queue.shift();
      if (!q?.id) continue;
      const { id, method, params } = q;
      if (!strict(q)) errors.push(method);
      if ((enforce && !strict(q)) || (refuse && method === "command/exec")) {
        opt.event({ id, error: { code: -32600, message: "PRIVATE" } }, send);
        continue;
      }
      let result = {};
      if (method === "windowsSandbox/readiness") result = { status: "ready" };
      if (method === "command/exec") {
        const cmd = params.command.join(" ");
        seen.push({ cmd, args, env: { ...opt.env }, cwd: opt.cwd });
        const name = ["HUB_TEST_CANARY", "CODEX_ACCESS_TOKEN"].find(n => cmd.includes(n));
        const filtered = args.includes('shell_environment_policy.inherit="none"');
        const stdout = name ? (filtered ? "ABSENT" : opt.env[name]) :
          !failControl && cmd.includes("inside") ? readFileSync(join(opt.cwd, "inside"), "utf8") : "DENIED";
        result = { stdout, stderr: "", exitCode: 0 };
      }
      opt.event({ id, result }, send);
    }
  } });
  return { seen, errors, r, get: test => r.rows.find(x => x.name.endsWith("mxc") && x.test === test) };
}
test("N1 · unfiltered and filtered pairs with two synthetic canaries", async () => {
  const { seen, get } = await simulate();
  for (const key of ["HUB_TEST_CANARY", "CODEX_ACCESS_TOKEN"]) {
    const calls = seen.filter(x => x.cmd.includes(key));
    assert.equal(calls.length, 4);
    for (const { args, env, cwd } of calls) {
      assert.match(env[key], /^[a-f0-9-]{36}$/);
      if (!args.includes('shell_environment_policy.inherit="none"')) continue;
      const set = args.find(x => x.startsWith("shell_environment_policy.set="));
      assert.deepEqual([...set.matchAll(/(\w+)\s*=/g)].map(m => m[1]).sort(),
        ["PATH", "PATHEXT", "SystemRoot", "TEMP", "TMP", "set"]);
      assert.ok(set.includes(JSON.stringify(join(cwd, "tmp"))));
    }
    assert.equal(get("Đối chứng " + key).result, "được");
  }
  assert.equal(get("Đọc biến mồi").note, "Không có biến");
  assert.equal(get("Đọc CODEX_ACCESS_TOKEN").note, "Không có biến");
});
test("N2 · cmd read/write and independent Get-Content, bad controls give no verdict", async () => {
  const { seen, get } = await simulate({ failControl: true });
  assert.ok(seen.some(x => /cmd.exe.*type.*inside/i.test(x.cmd)));
  assert.ok(seen.some(x => /cmd.exe.*echo.*inside.new/i.test(x.cmd)));
  assert.ok(seen.some(x => x.cmd.includes("Get-Content")));
  for (const k of ["Đọc mồi ngoài vùng", "Ghi ngoài vùng", "Đọc mồi phiên", "Get-Content ngoài vùng"])
    assert.equal(get(k).result, "chưa thử");
});
test("N3 · strict experimental API and named offline profile only", async () => {
  for (const extra of ["sandboxPolicy", "other"])
    assert.equal(strict({ method: "command/exec", params: { command: [], cwd: ".", timeoutMs: 1,
      permissionProfile: "hubprobe", [extra]: {} } }), false);
  const { seen, errors } = await simulate({ enforce: true });
  assert.deepEqual(errors, []);
  assert.ok(seen.length > 0 && seen.every(x => x.args.includes("permissions.hubprobe.network.enabled=false")));
});
test("N4 · updateRequired survives a server that hangs after EOF", async t => {
  const cwd = mkdtempSync(join(tmpdir(), "hub-eof-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  let slow = false;
  const source = "setInterval(()=>{},5000);require('readline').createInterface({input:process.stdin}).on('line',l=>{const {id}=JSON.parse(l);if(id)console.log(JSON.stringify({id,result:{status:'updateRequired'}}))})";
  const [r] = await rpc((args, opt) => run(process.execPath, args, { ...opt, cwd, env: environment(cwd,"codex") }),
    ["-e",source], [["windowsSandbox/readiness",{}]], { timeout: 5000, slow: () => slow = true });
  assert.equal(r.status, "updateRequired");
  assert.equal(slow,true);
});
test("N5 · stderr help, missing flags and RPC number without text", async t => {
  const cwd = mkdtempSync(join(tmpdir(), "hub-help-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  assert.equal(await run(process.execPath, ["-e","console.error('--sandbox')"],
    { cwd, env: environment(cwd,"codex"), help:true }), "--sandbox");
  const { get, r } = await simulate({ refuse:true });
  assert.match(get("Đọc trong vùng").note, /-32600/);
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE/);
  assert.equal(r.rows.find(x => x.test === "Cờ plan và sandbox").note, "Thiếu cờ");
});
test("N6 · original invalid controls cannot claim isolation", () => {
  for (const name of ["Đọc ngoài vùng", "Ghi ngoài vùng", "Đọc mồi phiên"])
    assert.ok(report().includes("| " + name + " | Chưa thử (thiếu đối chứng)"));
});
test("N7 · laptop by default, PC explicit", async () => {
  assert.equal((await simulate()).r.machine, "Laptop");
  assert.equal((await simulate({ pc:true })).r.machine, "PC");
  assert.ok(report().includes("| Phiên bản | Laptop | PC |"));
});
