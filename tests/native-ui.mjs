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
  // Every level says what it does, without opening anything.
  const level=name=>p.getByRole("radio",{name:new RegExp("^"+name)});
  for(const [name,what] of [["Chỉ đọc",/không sửa gì/],["Bản nháp",/bấm Lưu/],["Tự làm",/không phải ngồi chờ/],["Toàn quyền",/thư mục thật/]])
    assert.match(await level(name).innerText(),what);
  // No small arrow hides a setting on this page.
  assert.equal(await p.locator(".settings .foldHead").count(),0);
  await tidy(p,"rights");
  await level("Tự làm").click();
  await dialog.getByText(/Hub tự duyệt kế hoạch/).waitFor();
  await tidy(p,"auto-ask");
  await btn("Hủy",dialog).click();
  assert.equal(hub.connector.desk.auto(project),false,"asked first");
  await level("Tự làm").click();
  await btn("Cho tự làm",dialog).click();
  await p.getByRole("radio",{name:/^Tự làm/,checked:true}).waitFor();
  assert.equal(hub.connector.desk.auto(project),true);
  await tidy(p,"auto-on");
  await level("Bản nháp").click();
  await p.getByRole("radio",{name:/^Bản nháp/,checked:true}).waitFor();
  assert.equal(hub.connector.desk.auto(project),false);
  console.log("PASS · the owner lets the Hub press, and takes it back");
  await level("Toàn quyền").click();
  await p.getByText("AI có thể đọc và sửa mọi thứ trên máy này, kể cả ngoài dự án.").waitFor();
  assert.ok(await btn("Mở cửa sổ AI").isDisabled());
  await tidy(p,"full-warning");
  await btn("Hủy",dialog).click();
  assert.equal(await btn("Mở cửa sổ AI").count(),0);
  // An AI is at work. What is chosen is stored at once all the same.
  const desk=hub.connector.desk,opts={project,folder:hub.connector.binding(project),device:hub.log.device,action:"status"};
  desk.jobs.set("held",{id:"held",actor:desk.actor,project:[...desk.names].find(([,v])=>v===project)[0],status:"running",at:Date.now(),steps:[]});
  assert.ok(desk.busy);
  await choose(p,"Thời gian làm việc","Tới khi xong · tối đa 8 giờ");
  await p.getByText(/^Đã lưu/).first().waitFor();
  assert.equal(desk.workload(opts).mode,"long");
  await choose(p,"Số AI chạy cùng lúc","3 AI");
  await p.getByRole("combobox",{name:/Số AI chạy cùng lúc/}).getByText("3 AI").waitFor();
  await btn("Đặt hạn mức cần chừa lại").click();
  await p.getByLabel("May · phần trăm cần chừa").fill("20");
  await tidy(p,"reserve");
  await btn("Lưu",dialog).click();
  await p.getByText("May 20%").waitFor();
  assert.deepEqual([desk.workload(opts).slots,Object.values(desk.workload(opts).leave)],[3,[20]]);
  await p.getByRole("switch",{name:/Duyệt kế hoạch từ trang web/}).click();
  await p.getByRole("switch",{name:/Duyệt kế hoạch từ trang web/,checked:true}).waitFor();
  assert.equal(desk.workload(opts).notify,false);
  desk.jobs.delete("held");
  await tidy(p,"long-work");
  console.log("PASS · K6 settings are stored while an AI works, notifications remain off");
  await btn("Xem sản phẩm AI đã tạo").click();
  await p.getByLabel("Tìm sản phẩm theo tên").fill("Hub-");
  await btn("Xem sản phẩm").click();
  await p.getByText(/Ảnh AI tạo/).first().waitFor();
  await tidy(p,"products");
  await btn("Đóng",dialog).click();
  const {pack}=await import("../src/zip.ts");
  const {roomPictures}=await import("../agent/attachments.mjs");
  const {readFileSync}=await import("node:fs");
  const imageMsg=[...hub.log.events.values()].find(e=>e.type==="user" && e.text?.includes("VisionTrial"));
  const data=Buffer.from(await pack([{path:"large.txt",text:"á".repeat(1200000)}]).arrayBuffer());
  assert.ok(data.length>2097152);
  await roomPictures(hub.log,project,imageMsg.task,imageMsg.id,()=>true).product("Large.zip",data.toString("base64"));
  await p.reload();
  await btn("Xem sản phẩm AI đã tạo").click();
  await p.getByLabel("Tìm sản phẩm theo tên").fill("Large.zip");
  const event=p.waitForEvent("download");
  await p.getByText("Tải tệp về",{exact:true}).first().click();
  const downloaded=await event;
  assert.ok(downloaded.url().startsWith("blob:"));
  assert.ok(readFileSync(await downloaded.path()).equals(data));
  await btn("Đóng",dialog).click();
  console.log("PASS · R263 Edge download > 2 MB, byte for byte");
  await btn("Bật Git").click();
  assert.ok(await btn("Bật",dialog).isDisabled());
  await tidy(p,"git");
  await btn("Hủy",dialog).click();
  await btn("Bật tìm web").click();
  assert.ok(await btn("Bật",dialog).isDisabled());
  await btn("Hủy",dialog).click();
  await btn("Thêm kỹ năng hoặc công cụ").click();
  await tidy(p,"tools-add");
  await p.getByLabel("Đường dẫn trong dự án").fill("tips/SKILL.md");
  await btn("Kiểm tra tệp").click();
  await p.getByText(/Use blue/).waitFor();
  assert.equal(await p.getByText(/Use blue/).evaluate(el=>el.tabIndex),0);
  assert.ok(await btn("Duyệt và bật").isDisabled());
  await tidy(p,"tools");
  await btn("Hủy",dialog).click();
  console.log("PASS · K7 inspect a skill, opt-in requires password");
  await btn("Xem cách tạo").click();
  await p.getByText(/db_denydatawriter/).waitFor();
  await tidy(p,"sql-reader");
  await btn("Đóng",dialog).click();
  await btn("Thêm kết nối").click();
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
  await btn("Thêm kết nối").waitFor();
  console.log("PASS · K5 Edge saves and removes settings with no database connection");
  console.log("PASS · K4 local account, full off, warning and cancel; no real program launched");
}finally{
  await end();
  server?.closeAllConnections();
  server?.close();
  for (const f of cleanup) await f();
}
