import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { build } from "esbuild";
import { world } from "./pair-world.mjs";
import { upload } from "../src/uploads.ts";

const project = "Quán";
// Bundle the two real browser transports. Only their HTML shell and network
// are fixtures. No real site, browser profile, credentials or server.
async function browser(entry, fetch) {
  const result = await build({
    entryPoints: [entry], bundle: true, write: false, format: "iife", globalName: "client",
    define: { "import.meta.env.MODE": '"production"', "process.env.NODE_ENV": '"production"' },
    jsx: "automatic"
  });
  return Function("fetch", "document", "location", "localStorage", result.outputFiles[0].text + "\nreturn client;")(
    fetch, { querySelector: () => null }, { hash: "" }, { getItem: () => "fake" });
}

for (const hosted of [true, false]) test("R165 · dropped part on " + (hosted ? "the website" : "Windows to VPS"), async t => {
  let count = 0, fail = false;
  async function network(data) {
    if (data.action === "part") {
      count++;
      if (fail) return Response.json({ error: "Tệp có mật khẩu." }, {status:400});
      if (count === 1) throw Object.assign(new TypeError("fetch failed"), {code:"ECONNRESET"});
    }
    return Response.json({ok:true});
  }
  let call;
  if (hosted) {
    const {api} = await browser("enterprise/api.jsx", (_, request) => network(JSON.parse(request.body).data));
    call = (op, args) => api("hub", {data:{op,project,...args}});
  } else {
    const {hub} = (await world(t)).machine("pc");
    await hub.dispatch({op:"hybrid",project,action:"configure",target:"cloud"});
    hub.token = "fake";
    const original = hub.call;
    hub.call = (path, body) => path === "/api/attachment" ? network(JSON.parse(body)) : original(path, body);
    const {rpc} = await browser("src/hub.ts", async (url, request) => {
      const headers = {origin:"http://127.0.0.1:47830", "x-hub-session":request.headers["X-Hub-Session"]};
      const req = Object.assign(Readable.from([request.body]), {url, headers, method:request.method});
      let status, response;
      await hub.api(req, {writeHead: code => { status = code; }, end: body => { response = new Response(body,{status}); }});
      return response;
    });
    call = (op, args) => rpc(op, {project,...args});
  }
  const send = () => upload({call, draft:{}}, [new File(["x".repeat(960001)],"giá.txt")]);
  assert.equal((await send()).refs.length, 1);
  assert.equal(count, 3);
  fail = true;
  await assert.rejects(send(), /Tệp có mật khẩu/);
  assert.equal(count, 4);
});
