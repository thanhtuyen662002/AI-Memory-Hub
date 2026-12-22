import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { request } from "node:http";
import { Engine } from "../server/engine.mjs";
import { authorization,deliver } from "../server/browser-login.mjs";
import { bridge } from "../agent/browser-login.mjs";
import { mockLogin } from "./browser-fixture.mjs";
import { createPortal,digest } from "../enterprise/service.mjs";

test("Codex callback is single-use, private and bound to one actor, session and pending CLI", async t=>{
  const dir = mkdtempSync(join(tmpdir(),"test-login-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const e = new Engine(dir,"a".repeat(64));
  const {code,state,url} = mockLogin(e);
  for (const bad of [url+"&state=x",url.replace("S256","plain"),url.replace("1455","9999"),url.replace(".com/",".com.evil/")])
    assert.throws(()=>authorization(bad));
  const actor=randomUUID(), sid=randomUUID();
  const send=(action,args={},as=actor)=>e.handle(as,{op:"codexBrowser",sid,action,...args});
  await assert.rejects(send("begin",{name:"Business"},"owner"));
  const {id,url:link} = await send("begin",{name:"Business"});
  assert.equal(url,link);
  await assert.rejects(send("begin",{name:"Other"},randomUUID()));
  await assert.rejects(send("commit",{id}));
  await assert.rejects(send("finish",{id,state,code},randomUUID()));
  await assert.rejects(send("finish",{id,state,code,sid:randomUUID()}));
  await assert.rejects(send("finish",{id,state:"bad",code}));
  const status = ()=>e.handle(actor,{op:"info"});
  assert.equal(JSON.stringify(await status()).includes(state),false);
  await send("finish",{id,state,code});
  assert.equal((await status()).profiles.length,0);
  await assert.rejects(send("finish",{id,state,code}));
  await send("commit",{id});
  assert.ok(existsSync(join(e.scope(actor).root,id,".codex","auth.json")));
  await assert.rejects(send("commit",{id}));
  assert.deepEqual((await status()).profiles.map(x=>[x.name,x.method,x.state]),[["Business","browser","ready"]]);
  await assert.rejects(send("begin",{name:"Business"}));
  const next = await send("begin",{name:"Cancel"});
  await send("cancel",{id:next.id});
  await assert.rejects(send("finish",{id:next.id,state,code}));
  const exp = await send("begin",{name:"Expired"});
  e.browser.current.until = 0;
  await assert.rejects(send("finish",{id:exp.id,state,code}));
  e.browser.end(e.browser.current);
});
test("revocation between code exchange and commit prevents a saved profile",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"test-session-"));
  const email="demo@example.test", ticket=randomBytes(32).toString("hex");
  let entered, complete, db;
  const calls=[];
  const finishing=new Promise(ok=>{entered=ok});
  const mock={
    async browser(account,sid,{action}) {
      calls.push({account,sid,action});
      if(action==="finish") {
        entered();
        await new Promise(ok=>{complete=ok});
      }
      return {ok:true};
    },
    close(){},
  };
  const portal=createPortal(dir,randomBytes(32),(_d,_key,handle)=>{db=handle;return mock});
  t.after(()=>{portal.close();rmSync(dir,{force:true,recursive:true})});
  const ctx={ip:"127.0.0.1",setCookie(cookie){this.cookie=cookie}};
  portal.bootstrap(email,digest(ticket));
  const {sid}=await portal.act({op:"activate",email,ticket,proof:randomBytes(32).toString("hex"),
    wrapped:randomBytes(100).toString("base64"),pub:randomBytes(65).toString("base64")},ctx);
  ctx.sid=sid;
  const call=action=>portal.act({op:"hub",data:{op:"codexBrowser",action,sid:randomUUID(),email:"other@example.test"}},ctx);
  await assert.rejects(call("commit"),{status:400});
  db.prepare("UPDATE sessions SET created=? WHERE id=?").run(Date.now()-901000,sid);
  await assert.rejects(call("begin"),{status:403});
  db.prepare("UPDATE sessions SET created=? WHERE id=?").run(Date.now(),sid);
  await call("begin");
  const pending=call("finish");
  await finishing;
  await portal.act({op:"logout"},ctx);
  complete();
  await assert.rejects(pending,{status:401});
  assert.deepEqual(calls,["begin","finish"].map(action=>({account:email,sid,action})));
});
test("never relay redirect secrets or send a callback off loopback", async ()=>{
  const seen=[];
  const send = async (u,{redirect})=>{
    assert.equal(redirect,"manual");
    seen.push(u.href);
    return seen.length===1 ? Response.redirect("http://127.0.0.1:1455/success?token=test") : new Response("ok");
  };
  await deliver("s","c",send);
  assert.deepEqual(seen,["http://127.0.0.1:1455/auth/callback?state=s&code=c","http://127.0.0.1:1455/success"]);
  await assert.rejects(deliver("s","c",async()=>Response.redirect("https://example.test/")));
});
for (const denied of [false,true]) test("one-use local callback, denied="+denied,async t=>{
  const server=bridge();
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>{if(server.listening)server.close()});
  const url="http://127.0.0.1:"+server.address().port;
  const origin="https://memory.finora.io.vn";
  const random=()=>randomBytes(32).toString("hex");
  const channel=random(), state=random(), code=random();
  const expected=createHash("sha256").update(state).digest("hex");
  const post=(path,body={channel},headers={})=>fetch(url+path,{method:"POST",headers:{origin,"X-Finora":"1","content-type":"application/json",...headers},body:JSON.stringify(body)});
  const req=request(url+"/check",{headers:{host:"evil.test",origin}});
  req.end();
  const [reply]=await once(req,"response");
  assert.equal(reply.statusCode,403);
  reply.resume();
  assert.equal((await post("/check",{}, {origin:"https://evil.test"})).status,403);
  assert.equal((await post("/check",{}, {cookie:"unexpected"})).status,403);
  assert.equal((await post("/check")).headers.get("access-control-allow-origin"),origin);
  assert.equal((await post("/bind",{channel,expected})).status,200);
  assert.equal((await post("/bind",{channel,expected})).status,409);
  const callback=url+"/auth/callback?state="+state+(denied?"&error=access_denied":"&code="+code);
  assert.equal((await fetch(callback+"&state=bad")).status,400);
  assert.equal((await fetch(callback.replace(state,"wrong"))).status,400);
  assert.ok((await (await post("/read")).json()).pending);
  // The page follows the theme chosen in the Hub, with only its own style.
  const response=await fetch(callback,{headers:{cookie:"hub-theme=dark"}});
  assert.equal(response.status,200);
  const page=await response.text();
  const [nonce]=/(?<=style-src 'nonce-)[0-9a-f]{32}(?='$)/.exec(response.headers.get("content-security-policy"));
  assert.ok(!page.includes(code));
  assert.ok(page.includes('<html data-theme="dark"')&&page.includes('<style nonce="'+nonce+'">')&&!page.includes("style="));
  assert.equal((await fetch(callback)).status,400);
  assert.equal((await post("/read",{channel:random()})).status,403);
  assert.deepEqual(await (await post("/read")).json(),denied?{denied:true}:{state,code});
  assert.ok(!server.listening);
});
