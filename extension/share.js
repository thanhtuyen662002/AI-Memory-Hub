chrome.runtime.onMessage.addListener((o, s, reply) => {
  if (
    !s.tab ||
    s.id !== chrome.runtime.id ||
    !/^https:\/\/(gemini\.google\.com|chatgpt\.com|claude\.ai)\//.test(s.url)
  )
    return;
  const badge = (text) => chrome.action.setBadgeText({ tabId: s.tab.id, text });
  if (o.type === "badge") {
    badge(o.label);
    reply({ ok: true });
    return;
  }
  if (o.type !== "capture") return;
  chrome.runtime
    .sendNativeMessage("vn.memoryhub.capture", o)
    .then((v) => {
      badge(v.ok ? "✓" : "!");
      reply(v);
    })
    .catch(() => {
      badge("!");
      reply({ ok: false });
    });
  return true;
});
// The browser forgets the page scripts when the extension is loaded anew, and
// keeps the choice they were made for.
async function resume() {
  const sites = { gemini: "gemini.google.com", openai: "chatgpt.com", claude: "claude.ai" };
  for (const [source, host] of Object.entries(sites)) {
    const id = "watch-" + source,
      matches = ["https://" + host + "/*"],
      saved = (await chrome.storage.local.get(id))[id];
    if (!saved?.enable || !saved.auto) continue;
    if (!(await chrome.permissions.contains({ origins: matches }))) {
      await chrome.storage.local.remove(id);
      continue;
    }
    if (!(await chrome.scripting.getRegisteredContentScripts({ ids: [id] })).length)
      await chrome.scripting.registerContentScripts([
        { id, matches, js: ["watch.js"], runAt: "document_idle", persistAcrossSessions: true },
      ]);
  }
}
chrome.runtime.onInstalled.addListener(() => {
  void resume();
  chrome.contextMenus.create({
    id: "share",
    title: "Chuyển đoạn đã chọn sang Memory Hub",
    contexts: ["selection"],
    documentUrlPatterns: [
      "https://gemini.google.com/*",
      "https://chatgpt.com/*",
      "https://claude.ai/*",
    ],
  });
});
chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === "share" && info.selectionText)
    chrome.tabs.create({
      url:
        "http://127.0.0.1:47830/#draft/" +
        encodeURIComponent(info.selectionText.slice(0, 22000)),
    });
});
