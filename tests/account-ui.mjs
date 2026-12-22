// The AI accounts on the website: connecting each kind, the name, the place in a
// project, who leads and who steps in, the model, and signing in again or out.
// Programs, providers and accounts are invented. The Hub and its engine are real.
import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { PassThrough } from "node:stream";
import { TokenLogin } from "../server/codex-token.mjs";
import { mockLogin } from "./browser-fixture.mjs";
import { SHOP, account, paid, provider, stories, until } from "./room-fixture.mjs";
import { choose, fits, themes } from "./ui.mjs";

const answer = async (c) => ({ text: "Đã xem: " + c.last });
const failure = (kind) => Object.assign(Error(kind === "quota" ? "QUOTA" : "Phiên không hợp lệ. Đăng nhập lại AI."), { kind });
// The sign-in programs of the VPS. Each start waits until the test ends it.
function programs(w) {
  const started = [];
  w.engine.launch = ({ id, params }) => {
    const child = Object.assign(new EventEmitter(), {
      id, params, stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), read: "",
      kill() { child.end(null); },
      end(code) { if (!child.over) { child.over = true; child.emit("close", code); } },
    });
    child.stdin.on("data", (x) => (child.read += x));
    started.push(child);
    if (id === "codex" && params.includes("--device-auth"))
      child.stdout.write("Open https://auth.openai.com/codex/device\nand enter KX4P-9TQZ" + started.length + "\n");
    if (id === "antigravity") child.stdout.write("Visit https://accounts.google.com/o/oauth2/auth?client_id=test\n");
    return child;
  };
  return started;
}
const card = (t, name) => t.p.getByRole("list", { name: "Tài khoản AI" }).getByRole("listitem").filter({ hasText: name });
const settings = async (t) => {
  await t.p.evaluate(() => (location.hash = "#settings/accounts"));
  await t.dialog.getByRole("heading", { name: "Tài khoản AI" }).waitFor();
};
const back = async (t) => {
  await t.p.keyboard.press("Escape");
  await t.dialog.waitFor({ state: "detached" });
};
const pick = (t, name) => t.dialog.last().getByRole("button", { name }).click();
const names = (w) => w.scope.load("profiles", []).map((p) => p.name);

// ---- The first account of all, with a code for ChatGPT.
async function code({ world, enter }) {
  const w = await world({ profiles: [], answer }), started = programs(w), t = await enter(w), { p, button, label, box, feed } = t;
  await button("Kết nối tài khoản AI").click();
  await themes(p, async (v) => {
    await t.axe("first " + v);
    await t.shot("first-" + v);
  });
  await pick(t, /^Codex/);
  await p.getByText("KX4P-9TQZ1").waitFor();
  await t.shot("code");
  // Given up before the page was opened: nothing stays behind.
  await p.keyboard.press("Escape");
  await p.getByText("KX4P-9TQZ1").waitFor({ state: "detached" });
  await until(() => !names(w).length, "the unfinished account is gone");
  assert.equal(started[0].over, true);

  await pick(t, /^Codex/);
  await p.getByText("KX4P-9TQZ2").waitFor();
  // The code runs out. A new one belongs to the same account.
  const [first] = w.scope.load("profiles", []);
  started[1].end(1);
  await p.getByText("Chưa đăng nhập được. Mã có thể đã hết hạn.").waitFor();
  await button("Lấy mã mới").click();
  await p.getByText("KX4P-9TQZ3").waitFor();
  await button("Sao chép mã và mở trang").click();
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), "KX4P-9TQZ3");
  assert.deepEqual(await p.evaluate(() => window.opened), ["https://auth.openai.com/codex/device"]);
  await p.getByText(/Cửa sổ này tự hoàn tất/).waitFor();
  started[2].end(0);
  await p.getByText("Đã kết nối Codex").waitFor();
  assert.equal(w.scope.load("profiles", [])[0].id, first.id);
  await label("Tên gọi").fill("Nắng ☀️");
  await t.shot("named");
  await button("Xong").click();
  await card(t, "Nắng").getByText("Codex · Gói ChatGPT").waitFor();
  await back(t);
  // It works at once, under the name it got.
  await box.pressSequentially("@Nắ");
  await p.getByRole("option", { name: /@Nắng/ }).click();
  await box.pressSequentially("chào bạn");
  await box.press("Enter");
  await feed(/^Đã xem: .*chào bạn/).waitFor();
  assert.equal(w.calls[0].who, "Nắng ☀️");
}

// ---- Google gives a code that comes back here. The page may close in between.
async function google({ world, enter }) {
  const w = await world({ profiles: [account("Mây ☁️")], answer }), started = programs(w), t = await enter(w), { p, button, label } = t;
  await settings(t);
  await button("Kết nối tài khoản").click();
  await pick(t, /^Antigravity/);
  await button("Mở trang Google").click();
  assert.match((await p.evaluate(() => window.opened))[0], /^https:\/\/accounts\.google\.com\//);
  await p.keyboard.press("Escape");
  await card(t, "Antigravity").getByText("Đang chờ bạn đăng nhập").waitFor();
  await card(t, "Antigravity").getByRole("button", { name: "Tiếp tục" }).click();
  await button("Hoàn tất đăng nhập").click();
  await p.getByText("Dán mã Google đưa cho bạn vào đây.").waitFor();
  await label("Mã từ Google").fill("4/invented");
  await t.shot("google");
  await t.size(320, 568);
  await fits(p, "google 320");
  await t.shot("google-320");
  await t.size(1440, 900);
  await button("Hoàn tất đăng nhập").click();
  await button("Đang xác nhận với Google…").waitFor();
  assert.equal(started.length, 1);
  while (!started[0].read) await once(started[0].stdin, "data");
  assert.equal(started[0].read, "4/invented\n");
  started[0].end(0);
  await card(t, "Antigravity").getByText("Antigravity · Tài khoản Google").waitFor();
  assert.equal(await button("Tiếp tục").count(), 0);
}

// ---- Keys and tokens. A secret goes to the VPS once and never comes back.
async function secrets({ world, enter }) {
  const w = await world({ profiles: [account("Mây ☁️")], answer });
  programs(w);
  const good = "at-" + "Invented0".repeat(4), other = "at-" + "Another00".repeat(4), key = "sk-ant-invented-" + "0".repeat(20);
  w.engine.tokenLogin = new TokenLogin(async (_bin, token) => [good, other].includes(token));
  const t = await enter(w), { p, button, label } = t, replies = [];
  p.on("response", async (r) => r.url().endsWith("/v1") && replies.push(await r.text().catch(() => "")));
  await settings(t);
  await button("Kết nối tài khoản").click();
  await pick(t, /^Claude Code/);
  await p.getByRole("link", { name: "Tạo khóa ở trang của Anthropic" }).waitFor();
  assert.equal(await label("Khóa API").getAttribute("type"), "password");
  // Refused by the provider: the reason shows and what was typed stays.
  provider.ok = false;
  await label("Khóa API").fill(key);
  await button("Kết nối").click();
  await p.getByText(/^Anthropic không nhận khóa này\./).waitFor();
  assert.equal(await label("Khóa API").inputValue(), key);
  assert.equal(names(w).length, 1);
  await t.shot("key-refused");
  provider.ok = true;
  await button("Kết nối").click();
  await p.getByText("Đã kết nối Claude Code").waitFor();
  await p.getByText(/^Tài khoản này tính phí theo lượt\./).waitFor();
  await label("Tên gọi").fill("Quế");
  await button("Xong").click();
  await card(t, "Quế").getByText("Khóa API, tính phí theo lượt").waitFor();
  assert.deepEqual([...new Set(provider.asked)], ["api.anthropic.com"]);

  // A token of a workspace, after a yes to keeping it there.
  await button("Kết nối tài khoản").click();
  await pick(t, /^Codex/);
  await p.getByText(/^KX4P-9TQZ/).waitFor();
  await button("Cách khác").click();
  await pick(t, /^Access Token/);
  await label("Access Token").fill(good);
  await button("Kết nối").click();
  await p.getByText("Đánh dấu ô đồng ý để tiếp tục.").waitFor();
  await p.getByRole("checkbox", { name: /^Tôi được phép lưu token này/ }).click();
  await t.shot("token");
  await button("Kết nối").click();
  await p.getByText("Đã kết nối Codex").waitFor();
  await label("Tên gọi").fill("Lan");
  await button("Xong").click();
  await card(t, "Lan").getByText("Codex · Access Token").waitFor();
  // The device sign-in that was begun on the way is gone.
  assert.deepEqual(names(w), ["Mây ☁️", "Quế", "Lan"]);

  // A new token takes the place of the old one. A wrong one changes nothing.
  const token = () => w.scope.load("profiles", []).find((x) => x.name === "Lan").token;
  await t.menu("Tùy chọn cho Lan", "Thay token");
  await label("Token mới").fill("at-" + "WrongOne0".repeat(4));
  await p.getByRole("checkbox", { name: /^Tôi được phép lưu token này/ }).click();
  await button("Thay token").click();
  await p.getByText(/^OpenAI chưa xác nhận token\./).waitFor();
  assert.equal(token(), good);
  await label("Token mới").fill(other);
  await button("Thay token").click();
  await p.getByText("Đã thay token. Hãy thu hồi token cũ trên ChatGPT.").waitFor();
  assert.equal(token(), other);
  await p.reload();
  await card(t, "Lan").waitFor();
  const seen = [await p.content(), await p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])), ...replies].join("\n");
  for (const secret of [good, other, key]) assert(!seen.includes(secret), "a secret came back to the page");
}

// ---- Through the small program on this PC, which only passes the answer on.
async function helper({ world, enter }) {
  const w = await world({ profiles: [account("Mây ☁️")], answer });
  programs(w);
  const fake = mockLogin(w.engine), t = await enter(w), { p, button } = t, calls = [];
  let up = false, reply = { pending: true }, bound;
  await t.context.route("http://127.0.0.1:1455/**", async (route) => {
    if (!up) return route.abort();
    const at = new URL(route.request().url()).pathname.slice(1);
    calls.push(at);
    if (at === "bind") bound = route.request().postDataJSON();
    const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Private-Network": "true" };
    await route.fulfill({ status: 200, headers, json: { check: { finora: 1, version: 2 }, bind: { ok: true }, read: reply, close: { ok: true } }[at] || {} });
  });
  await settings(t);
  await button("Kết nối tài khoản").click();
  await pick(t, /^Codex/);
  await button("Cách khác").click();
  const way = p.getByRole("button", { name: /^Đăng nhập qua máy Windows này/ });
  // The program is part of the release and may be missing in a build for tests.
  if (!(await way.count())) return console.log("SKIP helper · this build has no Finora-Codex.exe");
  await way.click();
  await p.getByRole("checkbox", { name: /^Tôi được phép kết nối/ }).click();
  await button("Bắt đầu").click();
  await p.getByText(/^Chưa thấy tiện ích\./).waitFor();
  up = true;
  await button("Bắt đầu").click();
  // The same code on both sides, and only a hash of the secret of this sign-in.
  assert.equal(await t.label("Mã đối chiếu").textContent(), await p.waitForFunction(() => document.querySelector("output.loginCode")?.textContent).then((h) => h.jsonValue()));
  assert.equal(await t.label("Mã đối chiếu").textContent(), bound.channel.slice(0, 6).toUpperCase());
  assert(!JSON.stringify(bound).includes(fake.state));
  await t.shot("helper");
  await button("Đăng nhập trên trang OpenAI").click();
  assert.deepEqual(await p.evaluate(() => window.opened), [fake.url]);
  reply = { state: fake.state, code: fake.code };
  await p.getByText("Đã kết nối Codex").waitFor();
  await button("Xong").click();
  await card(t, "Codex 1").waitFor();
  assert.equal(calls.filter((c) => c === "check").length, 1);
}

// ---- Name, place in the project, who leads, who steps in, model, and out.
async function manage({ world, enter }) {
  const broken = new Set();
  const w = await world({
    profiles: [account("Đầu tàu"), account("Lan"), account("Mochi", "antigravity"), paid("Quế", "claudecode")],
    answer: async (c) => {
      if (broken.has(c.who)) throw failure("quota");
      return answer(c);
    },
  });
  programs(w);
  const t = await enter(w), { p, button, label, box, feed, say } = t;
  const asked = async (text) => {
    await t.fresh();
    const n = w.calls.length;
    await say(text);
    await p.locator(".turn .answer").waitFor();
    await p.locator(".live").waitFor({ state: "detached" });
    assert.equal(w.calls.length > n, true);
    return w.calls.at(-1);
  };
  await settings(t);
  await themes(p, async (v) => {
    await t.axe("accounts " + v);
    await t.shot("accounts-" + v);
  });
  for (const width of [768, 390, 320]) {
    await t.size(width, 800);
    await fits(p, "accounts " + width);
    await t.shot("accounts-" + width);
  }
  await t.size(1440, 900);
  assert.equal((await asked2(t, asked, "Ai trả lời đầu tiên?")).who, "Đầu tàu");

  // A name that is taken is refused, and what was typed stays.
  await settings(t);
  await t.menu("Tùy chọn cho Đầu tàu", "Đổi tên");
  await label("Tên gọi").fill("Lan");
  await button("Lưu tên").click();
  await p.locator(".fieldError").waitFor();
  assert.equal(await label("Tên gọi").inputValue(), "Lan");
  await t.shot("name-taken");
  await label("Tên gọi").fill("Trưởng nhóm");
  await button("Lưu tên").click();
  await card(t, "Trưởng nhóm").getByText("Tài khoản chính").waitFor();

  // Another one leads from now on.
  await button("Tùy chọn cho Lan").click();
  await p.getByRole("menuitem", { name: /^Đặt làm tài khoản chính/ }).click();
  await card(t, "Lan").getByText("Tài khoản chính").waitFor();
  assert.equal(await p.getByText("Tài khoản chính").count(), 1);
  assert.equal((await asked2(t, asked, "Ai trả lời bây giờ?")).who, "Lan");

  // A model of its own wins over the one of the project.
  await settings(t);
  await choose(card(t, "Lan"), "Model của Lan", "gpt-6.2-sol");
  assert.equal((await asked2(t, asked, "Model nào đây?")).tuning.model, "gpt-6.2-sol");

  // Off in this project only. It cannot be called here, and there it can.
  await settings(t);
  const project = async (name) => {
    await choose(p, "Dự án", name);
    await button("Dự án: " + name).waitFor();
  };
  const on = (name) => card(t, name).getByRole("switch", { name: "Dùng trong dự án này" });
  await on("Lan").click();
  await card(t, "Trưởng nhóm").getByText("Tài khoản chính").waitFor();
  assert.equal(await on("Lan").getAttribute("aria-checked"), "false");
  const without = await asked2(t, asked, "Ai làm thay Lan?");
  assert.equal(without.who, "Trưởng nhóm");
  assert(!without.prompt.includes('"tag":"@Lan"'), "nobody is told about an account that is off");
  await box.fill("");
  await box.pressSequentially("@");
  await p.getByRole("option").first().waitFor();
  await p.getByRole("option", { name: /@Lan/ }).waitFor({ state: "detached" });
  await p.getByRole("option", { name: /@Trưởng_nhóm|@Trưởng nhóm/ }).click();
  await box.pressSequentially("và @Lan cùng xem");
  await t.shot("off");
  await box.fill("");
  await project("Cá nhân");
  await box.pressSequentially("@");
  await p.getByRole("option", { name: /@Lan/ }).waitFor();
  await box.fill("");
  await project(SHOP);

  // Everybody has run out. The one who costs money helps only after the owner chose it.
  await settings(t);
  await on("Lan").click();
  await card(t, "Lan").getByText("còn 60%").waitFor();
  await choose(p, "Tài khoản dự phòng", "Quế");
  await p.getByRole("combobox", { name: "Tài khoản dự phòng" }).filter({ hasText: "Quế" }).waitFor();
  await t.shot("reserve");
  for (const name of ["Trưởng nhóm", "Lan", "Mochi"]) broken.add(name);
  await back(t);
  await t.fresh();
  await say("Còn ai giúp được không?");
  await feed(/nên tài khoản dự phòng Quế trả lời/).waitFor();
  assert.equal(w.calls.at(-1).who, "Quế");
  await p.locator(".live").waitFor({ state: "detached" });
  broken.clear();

  // Out, after one question. Conversations stay.
  await settings(t);
  await t.menu("Tùy chọn cho Mochi", "Gỡ khỏi VPS");
  await p.getByText("Gỡ Mochi khỏi VPS?").waitFor();
  await t.shot("remove");
  await p.keyboard.press("Escape");
  await p.getByText("Gỡ Mochi khỏi VPS?").waitFor({ state: "detached" });
  assert.equal(names(w).length, 4);
  await t.menu("Tùy chọn cho Mochi", "Gỡ khỏi VPS");
  await button("Gỡ tài khoản").click();
  await card(t, "Mochi").waitFor({ state: "detached" });
  assert.deepEqual(names(w).sort(), ["Lan", "Quế", "Trưởng nhóm"]);
  await back(t);
  await p.getByRole("navigation", { name: "Các cuộc trò chuyện" }).getByRole("button", { name: "Ai trả lời đầu tiên?", exact: true }).waitFor();
}
// The settings close first, then a new conversation.
async function asked2(t, asked, text) {
  if (await t.dialog.count()) await back(t);
  return asked(text);
}

// ---- What went wrong with an account, and signing in again on its own card.
async function again({ world, enter }) {
  const now = Date.now();
  const w = await world({ profiles: [
    account("Mây ☁️", "codex", { state: "login", issue: "Phiên không hợp lệ." }),
    account("Lan", "codex", { method: "token", token: "at-" + "Invented0".repeat(4), version: "v1", state: "login", issue: "Token bị từ chối." }),
    account("Mochi", "antigravity", { blocked: now + 3 * 3600000, limits: [{ name: "Gemini · 5 giờ", remaining: 0, reset: now + 3 * 3600000 }, { name: "Claude · 7 ngày", remaining: 11, reset: now + 90 * 3600000 }] }),
    paid("Quế", "claudecode"),
  ], answer });
  const started = programs(w), t = await enter(w), { p, button } = t;
  await settings(t);
  await card(t, "Mây").getByText("Codex · Cần đăng nhập lại").waitFor();
  await card(t, "Lan").getByText("Codex · Token không còn dùng được").waitFor();
  await card(t, "Lan").getByRole("button", { name: "Thay token" }).waitFor();
  await card(t, "Mochi").getByText(/Antigravity · Hết hạn mức đến \d\d:\d\d/).waitFor();
  await card(t, "Mochi").getByText(/^đã hết, đặt lại/).waitFor();
  await card(t, "Mochi").getByText(/^còn 11%, đặt lại ngày/).waitFor();
  await themes(p, (v) => t.shot("states-" + v));
  await card(t, "Mây").getByRole("button", { name: "Đăng nhập lại" }).click();
  await p.getByText("KX4P-9TQZ1").waitFor();
  started[0].end(0);
  await p.getByText("Đã đăng nhập Mây ☁️.").waitFor();
  await card(t, "Mây").getByText("Codex · Gói ChatGPT").waitFor();
  assert.equal(names(w).length, 4, "no second card");
  await back(t);
  await t.say("Bạn về rồi à?");
  await t.feed("Đã xem: Bạn về rồi à?").waitFor();
  assert.equal(w.calls[0].who, "Mây ☁️");
  assert.equal(await button("Dừng").count(), 0);
}

// ---- Model, thinking and speed of the project, at the message box.
async function models({ world, enter }) {
  const w = await world({ profiles: [account("Mây ☁️"), account("Mochi", "antigravity")], answer }), t = await enter(w), { p, button, say, feed } = t;
  let kept = 0;
  p.on("requestfinished", (r) => r.postData()?.includes('"op":"models"') && kept++);
  const open = async () => {
    await p.getByRole("button", { name: /^Model: / }).click();
    return p.getByRole("dialog", { name: "Model và mức suy luận" });
  };
  const ask = async (text) => {
    await t.fresh();
    await say(text);
    await feed("Đã xem: " + text).waitFor();
    await p.locator(".live").waitFor({ state: "detached" });
    return w.calls.at(-1);
  };
  const guide = /model nhanh|gpt-6-luna/;
  assert.match((await ask("một")).prompt, guide, "the lead is told how to choose");
  let box = await open();
  await themes(p, async (v) => {
    await t.axe("models " + v);
    await t.shot("models-" + v);
  });
  await choose(box, "Model khi Codex phụ trách", "gpt-6.3-astra");
  await choose(box, "Suy luận", "Cao");
  await choose(box, "Tốc độ", "Nhanh");
  const auto = box.getByRole("switch", { name: "Người phụ trách tự chọn model" });
  assert.equal(await auto.getAttribute("aria-checked"), "true");
  await auto.click();
  await box.getByRole("combobox", { name: /^Model của Codex/ }).waitFor();
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: "Model: gpt-6.3-astra · Suy luận Cao" }).waitFor();
  await until(() => kept === 4, "every choice is kept");
  const c = await ask("hai");
  assert.deepEqual(c.tuning, { model: "gpt-6.3-astra", effort: "high", speed: "fast" });
  assert.doesNotMatch(c.prompt, guide);
  assert.match(c.prompt, /Model do người dùng cố định/);
  // It stays, also after a reload, and only in this project.
  await p.reload();
  await p.getByRole("button", { name: "Model: gpt-6.3-astra · Suy luận Cao" }).waitFor();
  await choose(p, "Dự án", "Cá nhân");
  await p.getByRole("button", { name: "Model: tự động" }).waitFor();
  await choose(p, "Dự án", SHOP);
  // The Hub refuses: the old choice comes back with the reason.
  await p.route("**/v1", (r) => (r.request().postData()?.includes('"op":"models"') ? r.fulfill({ status: 400, json: { error: "Hub đang bận. Thử lại sau." } }) : r.fallback()));
  box = await open();
  await choose(box, "Suy luận", "Thấp");
  await box.getByText("Hub đang bận. Thử lại sau.").waitFor();
  await box.getByRole("combobox", { name: /^Suy luận/ }).filter({ hasText: "Cao" }).waitFor();
  await t.size(320, 568);
  await fits(p, "models 320");
  await t.shot("models-320");
  assert.equal(await button("Gửi").count(), 1);
}

// ---- The part that runs the AIs is away for a moment, or the owner is.
async function gaps({ world, enter }) {
  const w = await world({ profiles: [account("Mây ☁️")], answer }), handle = w.engine.handle.bind(w.engine), key = "sk-ant-invented-" + "0".repeat(20);
  programs(w);
  let away = 0, asked = 0;
  w.engine.handle = async (actor, a) => {
    if (a.op !== "info" || a.rosterOnly || !away) return handle(actor, a);
    asked++;
    away--;
    throw Error("Máy chủ AI chưa trả lời.");
  };
  const t = await enter(w), { p, button, label } = t;
  await settings(t);
  // One missed answer takes neither the code nor the dialog away.
  await button("Kết nối tài khoản").click();
  await pick(t, /^Codex/);
  await p.getByText("KX4P-9TQZ1").waitFor();
  away = 1;
  await until(() => asked, "the page asks while somebody signs in");
  await p.getByText("Mất kết nối VPS. Hub đang thử lại.").waitFor({ state: "attached" });
  assert.equal(await p.getByText("KX4P-9TQZ1").count(), 1);
  await p.getByText("Mất kết nối VPS. Hub đang thử lại.").waitFor({ state: "detached" });
  assert.equal(await p.getByText("KX4P-9TQZ1").count(), 1);
  await p.keyboard.press("Escape");
  await until(() => names(w).length === 1, "the unfinished account is gone");

  // Closed while the key is still being checked: no account that costs money stays.
  const check = Promise.withResolvers();
  let checks = 0;
  w.engine.checkKey = async () => (checks++, check.promise);
  await button("Kết nối tài khoản").click();
  await pick(t, /^Claude Code/);
  await label("Khóa API").fill(key);
  await button("Kết nối").click();
  await until(() => checks, "the key is being checked");
  await t.dialog.last().getByRole("button", { name: "Đóng" }).click();
  await label("Khóa API").waitFor({ state: "detached" });
  check.resolve();
  await until(() => t.sent.some((x) => x.action === "drop" && x.op === "hybrid" && t.sent.findLastIndex((y) => y.action === "add") < t.sent.indexOf(x)), "it is taken away again");
  await until(() => names(w).length === 1, "nothing is left of it");

  // A folder that does not open keeps nothing else back.
  await p.evaluate(() => (location.hash = "#settings/files"));
  const box = p.locator(".fileBox");
  await box.waitFor();
  await box.evaluate((el) => {
    const refuse = (_ok, bad) => bad(new DOMException("no", "NotReadableError"));
    const dir = (name, kids) => ({ isDirectory: true, name, createReader: () => ({ readEntries: kids ? (ok) => ok(kids.splice(0)) : refuse }) });
    const file = (name, open) => ({ isFile: true, name, file: open ? (ok) => ok(new File(["x"], name)) : refuse });
    const e = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(e, "dataTransfer", { value: { types: ["Files"], files: [], items: [{ webkitGetAsEntry: () => dir("shop", [file("a.md", true), file("b.md"), dir("rieng")]) }] } });
    el.dispatchEvent(e);
  });
  const list = t.dialog.last();
  for (const text of ["a.md", "Máy không mở được tệp này", "Máy không mở được thư mục này"]) await list.getByText(text, { exact: true }).first().waitFor();
  await p.keyboard.press("Escape");

  // Away from the start: the page of the server says which part is missing.
  away = Infinity;
  await p.evaluate(() => (location.hash = "#settings/server"));
  await p.reload();
  await p.getByText("Phần chạy AI chưa trả lời. Hub tự thử lại sau vài giây.").waitFor();
  away = 0;
  await p.getByText("Phần chạy AI chưa trả lời. Hub tự thử lại sau vài giây.").waitFor({ state: "detached", timeout: 15000 });
}

await stories({ code, google, secrets, helper, manage, again, models, gaps });
