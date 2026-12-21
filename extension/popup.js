const $ = (id) => document.getElementById(id);
let tab, site, source, origin, key, config;
const status = (text) => ($("info").textContent = text);
const sources = {
  "gemini.google.com": "gemini",
  "claude.ai": "claude",
  "chatgpt.com": "openai",
};
const fail = (e) => status(e.message || "Kiểm tra kết nối Memory Hub.");
async function init() {
  [tab] = await chrome.tabs.query({ currentWindow: true, active: true });
  const url = new URL(tab.url);
  site = url.hostname;
  source = sources[site];
  if (url.protocol !== "https:" || !source)
    throw Error("Hãy mở ChatGPT, Claude hoặc Gemini trước.");
  origin = "https://" + site + "/*";
  key = "watch-" + source;
  const saved = (await chrome.storage.local.get(key))[key];
  $("project").textContent = "Đang kết nối với Hub";
  config = await chrome.runtime.sendNativeMessage("vn.memoryhub.capture", {
    type: "state",
    source,
  });
  if (!config?.enabled)
    throw Error("Bật nguồn này trong Nguồn & đồng bộ ở Hub trước.");
  $("project").textContent = "Dự án · " + config.project;
  $("alias").value = saved?.alias || config.alias;
  $("auto").disabled = $("start").disabled = false;
  if (saved?.enable)
    status(
      "Đang tự lưu trên " + site + ". Nếu đổi tài khoản, kiểm tra bí danh.",
    );
}
async function toggle(enable, auto) {
  if (!source) return;
  const alias = $("alias").value.trim();
  if (enable && !alias) throw Error("Nhập bí danh.");
  if (auto && !(await chrome.permissions.request({ origins: [origin] })))
    throw Error("Chưa cấp quyền truy cập trang này.");
  const settings = { enable, auto, alias, project: config?.project };
  const exists =
    (await chrome.scripting.getRegisteredContentScripts({ ids: [key] }))
      .length > 0;
  if (exists) await chrome.scripting.unregisterContentScripts({ ids: [key] });
  await chrome.storage.local.remove(key);
  if (auto) {
    await chrome.scripting.registerContentScripts([
      {
        id: key,
        matches: [origin],
        js: ["watch.js"],
        runAt: "document_idle",
        persistAcrossSessions: true,
      },
    ]);
    await chrome.storage.local.set({ [key]: settings });
  }
  if (!enable) {
    await chrome.tabs.sendMessage(tab.id, settings).catch(() => {});
    await chrome.permissions.remove({ origins: [origin] });
    status("Đã dừng tự lưu trên trang này.");
    return;
  }
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["watch.js"],
  });
  status(await chrome.tabs.sendMessage(tab.id, settings));
}
$("auto").onclick = () => toggle(true, true).catch(fail);
$("start").onclick = () => toggle(true, false).catch(fail);
$("stop").onclick = () => toggle(false, false).catch(fail);
init().catch((e) => {
  $("project").textContent = "Chưa kết nối";
  fail(e);
});
