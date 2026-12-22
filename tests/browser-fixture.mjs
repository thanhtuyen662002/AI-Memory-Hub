import { PassThrough } from "node:stream";
import { EventEmitter } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { BrowserLogin } from "../server/browser-login.mjs";
export function mockLogin(engine) {
  const random = () => randomBytes(32).toString("base64url");
  const code = random(), state = random();
  const url = "https://auth.openai.com/oauth/authorize?" + new URLSearchParams({
    client_id:"test", response_type:"code", code_challenge_method:"S256",
    state, code_challenge:random(), redirect_uri:"http://127.0.0.1:1455/auth/callback",
  });
  let dir, child;
  function start({home,params}) {
    assert.deepEqual(params,["login"]);
    dir = join(home,".codex");
    child = Object.assign(new EventEmitter(), {
      stdin:new PassThrough(), stdout:new PassThrough(), stderr:new PassThrough(),
      exitCode:null, kill(){ this.emit("close",null); },
    });
    const stream = child.stderr;
    queueMicrotask(()=>{
      stream.write("Open the URL\n" + url.slice(0,55));
      stream.write(url.slice(55) + "\n");
    });
    return child;
  }
  async function forward(s,c) {
    assert.equal(state,s);
    assert.equal(code,c);
    mkdirSync(dir,{recursive:true});
    writeFileSync(join(dir,"auth.json"),"{}");
    child.exitCode = 0;
    child.emit("close",0);
  }
  engine.browser = new BrowserLogin(start,forward,async()=>{});
  return {state,code,url};
}
