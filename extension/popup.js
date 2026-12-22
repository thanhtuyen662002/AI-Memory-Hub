const $ = (id) => document.getElementById(id);
const sites = {
  "gemini.google.com": ["gemini", "Gemini"],
  "claude.ai": ["claude", "Claude"],
  "chatgpt.com": ["openai", "ChatGPT"],
};
let tab, name, origin, key, config;
// The form to begin, the button to stop, or only a sentence.
function show(view, text) {
  $("form").hidden = view !== "form";
  $("on").hidden = view !== "on";
  $("error").hidden = true;
  $("info").textContent = text;
}
const ready = () => show("form", "Lưu " + name + " vào dự án " + config.project + ".");
const running = ({ auto, alias }) =>
  show(
    "on",
    (auto ? "Đang tự lưu " + name : "Đang lưu cuộc trò chuyện này") + " vào dự án " + config.project + ", tên " + alias + ".",
  );
const run = (job) => () =>
  job().catch((e) => {
    $("error").textContent = e.message;
    $("error").hidden = false;
  });
async function init() {
  [tab] = await chrome.tabs.query({ currentWindow: true, active: true });
  const url = new URL(tab?.url || "about:blank"),
    site = url.protocol === "https:" && sites[url.hostname];
  if (!site) return show("", "Mở ChatGPT, Claude hoặc Gemini rồi bấm lại vào đây để lưu cuộc trò chuyện vào Hub.");
  const [source] = site;
  name = site[1];
  origin = "https://" + url.hostname + "/*";
  key = "watch-" + source;
  config = await chrome.runtime
    .sendNativeMessage("vn.memoryhub.capture", { type: "state", source })
    .catch(() => null);
  if (!config?.ok) return show("", "Chưa nối được với Memory Hub trên máy này. Hãy mở Hub rồi bấm lại vào đây.");
  if (!config.enabled)
    return show("", name + " đang tắt trong Hub. Vào Cài đặt, mục Hội thoại trên máy này, rồi bật " + name + ".");
  let saved = (await chrome.storage.local.get(key))[key];
  // The Hub takes nothing for another project than the one chosen there.
  if (saved?.enable && saved.project !== config.project) {
    saved = { ...saved, project: config.project };
    await chrome.storage.local.set({ [key]: saved });
  }
  let now = saved || (await chrome.tabs.sendMessage(tab.id, { type: "state" }).catch(() => null));
  if (now?.enable && now.project !== config.project) {
    now = { ...now, project: config.project };
    await chrome.tabs.sendMessage(tab.id, now).catch(() => null);
  }
  $("alias").value = now?.alias || config.alias || "Chính";
  if (now?.enable) running(now);
  else ready();
}
async function toggle(enable, auto) {
  const alias = $("alias").value.trim();
  if (enable && !alias) throw Error("Hãy nhập tên tài khoản.");
  // Asked first: the browser only shows its question right after a click.
  if (auto && !(await chrome.permissions.request({ origins: [origin] })))
    throw Error("Trình duyệt chưa cho phép đọc trang này. Bấm lại và chọn Cho phép.");
  const settings = { enable, auto, alias, project: config.project };
  const [old] = await chrome.scripting.getRegisteredContentScripts({ ids: [key] });
  if (old) await chrome.scripting.unregisterContentScripts({ ids: [key] });
  await chrome.storage.local.remove(key);
  if (auto) {
    await chrome.scripting.registerContentScripts([
      { id: key, matches: [origin], js: ["watch.js"], runAt: "document_idle", persistAcrossSessions: true },
    ]);
    await chrome.storage.local.set({ [key]: settings });
  }
  if (!enable) {
    await chrome.tabs.sendMessage(tab.id, settings).catch(() => {});
    await chrome.permissions.remove({ origins: [origin] });
    return ready();
  }
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["watch.js"] });
  const refused = await chrome.tabs.sendMessage(tab.id, settings);
  if (refused) throw Error(refused);
  running(settings);
}
$("form").onsubmit = (e) => {
  e.preventDefault();
  run(() => toggle(true, true))();
};
$("start").onclick = run(() => toggle(true, false));
$("stop").onclick = run(() => toggle(false, false));
$("again").onclick = ready;
run(init)();
