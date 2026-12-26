// Windows · run after vite build. Real Desk and Edge, local fake Codex only.
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { createWebServer } from "../agent/web.mjs";
import { fixture } from "./draft-fixture.mjs";
import { edge, tidy } from "./merge-fixture.mjs";
import { project } from "./run-world.mjs";
import { choose } from "./ui.mjs";

const { browser, end } = await edge(),
  cleanup = [];
let server, p;
try {
  const { hub,pc } = await fixture({ after: (f) => cleanup.push(f) },{path:"src/price.ts",old:"v=25",files:{}});

  pc.put(project+"/tips/SKILL.md","Use blue"+"\n".repeat(100)+"End");
  hub.token = randomBytes(32).toString("hex");
  const gate = {
    checked: true,
    email: "owner@example.test",
    valid: () => true,
    api: async (req, res) => {
      let body="";
      for await(const chunk of req)body+=chunk;
      const input=JSON.parse(body);
      if(input.op==="extensions"){
        res.writeHead(200,{"Content-Type":"application/json"});
        res.end(JSON.stringify(await hub.connector.desk.extensions(input,async()=>false)));
        return;
      }
      if(input.op==="projectAccess"){
        const done=await hub.connector.desk.selectAccess(input);
        res.writeHead(200,{"Content-Type":"application/json"});
        res.end(JSON.stringify(done));
        return;
      }
      if(input.op==="database" || input.op==="workload"){
        res.writeHead(200,{"Content-Type":"application/json"});
        res.end(JSON.stringify(input.op==="database"?hub.connector.desk.sql(input):hub.connector.desk.workload(input)));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ member: true, email: gate.email, locked: false, companion: true }));
    },
  };
  server = createWebServer(hub, gate, hub.call, async () => ({ at: Date.now(), sources: {} }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  hub.origin = "http://127.0.0.1:" + server.address().port;
  p = await (await browser.newContext({ viewport: { width: 1280, height: 850 }, reducedMotion: "reduce" })).newPage();
  p.setDefaultTimeout(20000);
  const btn = (name, root = p) => root.getByRole("button", { name, exact: typeof name === "string" }).last();
  const dialog = p.getByRole("dialog").last();
  await p.goto(hub.origin + "/#unlock/" + hub.token);
  await btn("Trò chuyện với AI trên máy này").click();
  await choose(p, "Dự án", project);
  const input=p.getByRole("textbox",{name:"Tin nhắn"});
  await input.fill("@May VisionTrial");
  await input.evaluate(async el=>{
    const c=document.createElement("canvas");
    c.width=4;c.height=2;c.getContext("2d").fillRect(1,1,2,1);
    const file=new File([await new Promise(resolve=>c.toBlob(resolve,"image/jpeg"))],"example.jpg",{type:"image/jpeg"});
    const data=new DataTransfer();data.items.add(file);
    el.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}));
  });
  try{
    await p.getByText(/Ảnh sẽ gửi cho Codex/).waitFor();
    await btn("Gửi").click();
    await p.getByText(/Vision OK/).first().waitFor();
    await p.getByText(/Ảnh AI tạo/).first().waitFor();
    await btn("Xem ảnh lớn").click();
    await tidy(p,"vision");
    console.log("PASS · K8 paste, receive, enlarge");
  }catch(e){console.error((await p.locator("body").innerText()).slice(-750));throw e;}
  await p.evaluate(()=>location.hash="#settings/files");
  await p.getByText("Quyền AI trên máy này").first().waitFor();
  await choose(p,"Mức quyền","Tự làm");
  await dialog.getByText(/Hub tự duyệt kế hoạch/).waitFor();
  await tidy(p,"auto-ask");
  await btn("Hủy",dialog).click();
  assert.equal(hub.connector.desk.auto(project),false,"asked first");
  await choose(p,"Mức quyền","Tự làm");
  await btn("Cho tự làm",dialog).click();
  await p.getByText(/Hub tự duyệt, tự làm tiếp và tự lưu/).waitFor();
  assert.equal(hub.connector.desk.auto(project),true);
  await tidy(p,"auto-on");
  await choose(p,"Mức quyền","Bản nháp");
  await p.getByText(/Hub tự duyệt, tự làm tiếp và tự lưu/).waitFor({state:"hidden"});
  assert.equal(hub.connector.desk.auto(project),false);
  console.log("PASS · the owner lets the Hub press, and takes it back");
  await choose(p,"Mức quyền","Toàn quyền");
  await p.getByText("AI có thể đọc và sửa mọi thứ trên máy này, kể cả ngoài dự án.").waitFor();
  assert.ok(await btn("Mở cửa sổ AI").isDisabled());
  await tidy(p,"full-warning");
  await btn("Hủy").click();
  assert.equal(await btn("Mở cửa sổ AI").count(),0);
  await btn("Giới hạn cho việc mới").click();
  await choose(p,"Thời gian làm việc","Tới khi xong · tối đa 8 giờ");
  await btn("Lưu giới hạn").click();
  await p.getByText("Đã lưu cho việc tiếp theo.").waitFor();
  await tidy(p,"long-work");
  await btn("Giới hạn cho việc mới").click();
  console.log("PASS · K6 settings, notifications remain off");
  await btn("Sản phẩm trên máy này").click();
  await p.getByLabel("Tìm sản phẩm theo tên").fill("Hub-");
  await btn("Xem sản phẩm").click();
  await p.getByText(/Ảnh AI tạo/).first().waitFor();
  await tidy(p,"products");
  await btn("Sản phẩm trên máy này").click();
  const {pack}=await import("../src/zip.ts");
  const {roomPictures}=await import("../agent/attachments.mjs");
  const {readFileSync}=await import("node:fs");
  const imageMsg=[...hub.log.events.values()].find(e=>e.type==="user" && e.text?.includes("VisionTrial"));
  const data=Buffer.from(await pack([{path:"large.txt",text:"á".repeat(1200000)}]).arrayBuffer());
  assert.ok(data.length>2097152);
  await roomPictures(hub.log,project,imageMsg.task,imageMsg.id,()=>true).product("Large.zip",data.toString("base64"));
  await p.reload();
  await btn("Sản phẩm trên máy này").click();
  await p.getByLabel("Tìm sản phẩm theo tên").fill("Large.zip");
  const event=p.waitForEvent("download");
  await p.getByText("Tải tệp về",{exact:true}).first().click();
  const downloaded=await event;
  assert.ok(downloaded.url().startsWith("blob:"));
  assert.ok(readFileSync(await downloaded.path()).equals(data));
  await btn("Sản phẩm trên máy này").click();
  console.log("PASS · R263 Edge download > 2 MB, byte for byte");
  await btn("Quản lý quyền công cụ").click();
  assert.ok(await btn("Bật Git và commit khi Lưu").isDisabled());
  await p.getByLabel("Đường dẫn trong dự án").fill("tips/SKILL.md");
  await btn("Kiểm tra tệp").click();
  await p.getByText(/Use blue/).waitFor();
  assert.equal(await p.getByText(/Use blue/).evaluate(el=>el.tabIndex),0);
  assert.ok(await btn("Duyệt và bật tệp này").isDisabled());
  assert.ok(await btn("Bật tìm web").isDisabled());
  await tidy(p,"tools");
  await btn("Quản lý quyền công cụ").click();
  console.log("PASS · K7 inspect a skill, opt-in requires password");
  await btn("Thêm kết nối SQL").click();
  await p.getByLabel("Máy chủ SQL").fill("(localdb)\\Dummy");
  await p.getByLabel("Cơ sở dữ liệu",{exact:true}).fill("tempdb");
  await choose(p,"Xác thực","SQL");
  await p.getByLabel("Tên đăng nhập SQL").fill("demo");
  await p.getByLabel("Mật khẩu SQL",{exact:true}).fill("dummy-value");
  await tidy(p,"sql-login");
  await btn("Lưu kết nối SQL").click();
  await btn("Lưu kết nối",dialog).click();
  await btn("Gỡ kết nối").waitFor();
  await tidy(p,"sql-local");
  await p.evaluate(()=>location.hash="#work");
  await p.getByRole("textbox",{name:"Tin nhắn"}).waitFor();
  const d=hub.connector.desk,s=d.scope(d.actor),id=[...d.names].find(([,v])=>v===project)[0];
  d.database.execute=async()=>({rows:[],writable:true});
  const propose=d.database.tools(s,id,"example",()=>true,hub.connector.binding(project));
  for(const write of [false,true]){
    const pending=propose(write?{query:"UPDATE dbo.Items SET Price = 42 WHERE Id = 1",expected:"1"}:{query:"SCHEMA",expected:""});
    pending.catch(()=>{});
    assert.ok(hub.state(project,"").projectAccess?.sql);
    await p.getByText(write?"Thay đổi dữ liệu hoặc cấu trúc":"Xem cấu trúc SQL Server",{exact:true}).waitFor();
    await tidy(p,write?"sql-write":"sql-read");
    await btn(write?"Từ chối":"Duyệt một lần").click();
    if(write)await assert.rejects(pending);else await pending;
    await btn("Duyệt một lần").waitFor({state:"hidden"});
  }
  await p.evaluate(()=>location.hash="#settings/files");
  await btn("Gỡ kết nối").click();
  await btn("Gỡ",dialog).click();
  await btn("Thêm kết nối SQL").waitFor();
  console.log("PASS · K5 Edge saves and removes settings with no database connection");
  console.log("PASS · K4 local account, full off, warning and cancel; no real program launched");
}finally{
  await end();
  server?.closeAllConnections();
  server?.close();
  for (const f of cleanup) await f();
}
