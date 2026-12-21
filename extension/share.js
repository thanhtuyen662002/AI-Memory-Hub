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
chrome.runtime.onInstalled.addListener(() =>
  chrome.contextMenus.create({
    id: "share",
    title: "Chuyển đoạn đã chọn sang Memory Hub",
    contexts: ["selection"],
    documentUrlPatterns: [
      "https://gemini.google.com/*",
      "https://chatgpt.com/*",
      "https://claude.ai/*",
    ],
  }),
);
chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === "share" && info.selectionText)
    chrome.tabs.create({
      url:
        "http://127.0.0.1:47830/#draft/" +
        encodeURIComponent(info.selectionText.slice(0, 22000)),
    });
});
