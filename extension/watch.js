(() => {
  if (globalThis.hubWatcher) return;
  globalThis.hubWatcher = true;
  const routes = {
    "gemini.google.com": [
      "gemini",
      "user-query",
      "model-response",
      /^\/(?:u\/\d+\/)?app\/[\w-]+\/?$/,
    ],
    "chatgpt.com": [
      "openai",
      '[data-message-author-role="user"]',
      '[data-message-author-role="assistant"]',
      /^\/(?:g\/[^/]+\/)?c\/[\w-]+\/?$/,
    ],
    "claude.ai": [
      "claude",
      '[data-testid="user-message"]',
      ".font-claude-response",
      /^\/chat\/[\w-]+\/?$/,
    ],
  };
  if (!Object.hasOwn(routes, location.hostname)) return;
  const [source, user, ai, allowed] = routes[location.hostname],
    key = "watch-" + source;
  let stop = () => {};
  function begin(o) {
    stop();
    if (!o?.enable) return;
    let thread = location.pathname,
      previous = "",
      done = false,
      timer,
      stale = "",
      sending = false,
      lastSeen = "";
    function badge(label) {
      chrome.runtime.sendMessage({ type: "badge", label }).catch(() => {});
    }
    function queue() {
      if (done) return;
      clearTimeout(timer);
      timer = setTimeout(scan, 1800);
    }
    const observer = new MutationObserver(queue);
    function navigate() {
      if (thread === location.pathname) return;
      if (!o.auto) return stop();
      thread = location.pathname;
      stale = lastSeen;
      previous = "";
      queue();
    }
    const interval = setInterval(navigate, 1000);
    stop = () => {
      done = true;
      clearInterval(interval);
      clearTimeout(timer);
      observer.disconnect();
      badge("");
    };
    async function scan() {
      if (done) return;
      if (thread !== location.pathname) return navigate();
      if (o.auto && !allowed.test(thread)) return;
      if (
        sending ||
        document.querySelector(
          '[data-testid="stop-button"],[aria-label="Stop response"],[aria-label="Stop generating"],[aria-label="Dừng tạo"]',
        )
      )
        return queue();
      const messages = [...document.querySelectorAll(user + "," + ai)]
        .filter((el) => el.getClientRects().length)
        .map((el, i) => ({
          id: el.dataset.messageId || String(i),
          role: el.matches(user) ? "user" : "assistant",
          text: el.innerText.trim(),
        }))
        .filter((m) => m.text);
      if (!messages.length) {
        stale = "";
        badge("?");
        return;
      }
      const raw = JSON.stringify(messages);
      if (raw === previous || raw === stale) return;
      stale = "";
      lastSeen = raw;
      const target = thread;
      sending = true;
      try {
        let batch = [],
          size = 0;
        async function send() {
          if (done || target !== location.pathname) throw Error();
          const result = await chrome.runtime.sendMessage({
            type: "capture",
            source,
            thread: target,
            messages: batch,
            project: o.project,
            alias: o.alias,
          });
          if (!result?.ok) throw Error();
          batch = [];
          size = 0;
        }
        for (const msg of messages) {
          const len = JSON.stringify(msg).length;
          if (len > 350000) throw Error();
          if (batch.length && (size + len > 350000 || batch.length >= 500))
            await send();
          batch.push(msg);
          size += len;
        }
        if (batch.length) await send();
        if (!done && target === thread) previous = raw;
      } catch {
        if (!done) {
          badge("!");
          clearTimeout(timer);
          timer = setTimeout(scan, 14000);
        }
      } finally {
        sending = false;
      }
    }
    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    queue();
  }
  chrome.runtime.onMessage.addListener((o, s, reply) => {
    if (s.id !== chrome.runtime.id) return;
    if (
      o.enable &&
      !allowed.test(location.pathname) &&
      !o.auto &&
      chrome.storage
    ) {
      reply("Mở một cuộc trò chuyện đã lưu trước.");
      return;
    }
    begin(o);
    reply(
      !o.enable
        ? "Đã dừng lưu."
        : o.auto
          ? "Đã bật tự lưu. Dấu ✓ báo Hub đã nhận, dấu ! báo cần kiểm tra kết nối."
          : "Đã bật cho cuộc trò chuyện này đến khi chuyển trang.",
    );
  });
  if (chrome.storage) {
    chrome.storage.local.get(key).then((v) => {
      if (v[key]?.enable) begin(v[key]);
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes[key]) begin(changes[key].newValue);
    });
  }
})();
