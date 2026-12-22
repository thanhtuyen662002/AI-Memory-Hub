import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
for (const [hostname, source, user] of [
  ["gemini.google.com", "gemini", "user-query"],
  ["chatgpt.com", "openai", '[data-message-author-role="user"]'],
  ["claude.ai", "claude", '[data-testid="user-message"]'],
]) {
  test(
    "browser adapter " +
      source +
      " · explicit opt-in, dedup and stop on navigation",
    async () => {
      let listener,
        scan,
        nav,
        stopped = false;
      const sent = [],
        chrome = {
          runtime: {
            id: "fixture",
            onMessage: {
              addListener(cb) {
                listener = cb;
              },
            },
            sendMessage: async (o) => {
              if (o.type === "capture") sent.push(o);
              return { ok: true };
            },
          },
        };
      const location = { hostname, pathname: "/chat/demo" };
      const document = {
        body: {},
        querySelector: () => null,
        querySelectorAll: () =>
          ["hi", "reply"].map((innerText, i) => ({
            innerText,
            dataset: {},
            matches: (s) => !i && s === user,
            getClientRects: () => [{}],
          })),
      };
      runInNewContext(readFileSync("extension/watch.js", "utf8"), {
        chrome,
        document,
        location,
        MutationObserver: class {
          observe() {}
          disconnect() {
            stopped = true;
          }
        },
        setInterval: (f) => (nav = f),
        setTimeout: (f) => (scan = f),
        clearInterval() {},
        clearTimeout() {},
      });
      assert.equal(sent.length, 0);
      listener(
        { enable: true, project: "Test", alias: "A" },
        { id: "fixture" },
        () => {},
      );
      await scan();
      await scan();
      assert.equal(sent.length, 1);
      assert.equal(sent[0].source, source);
      assert.equal(sent[0].messages[1].role, "assistant");
      location.pathname = "/chat/new";
      nav();
      assert(stopped);
    },
  );
}
test("site-wide opt-in reattaches after SPA navigation without replaying stale DOM", async () => {
  let listener,
    nav,
    scan,
    changed,
    text = "only first";
  const seen = [];
  const chrome = {
    storage: {
      local: {
        get: async () => ({
          "watch-openai": {
            enable: true,
            auto: true,
            alias: "P",
            project: "Demo",
          },
        }),
      },
      onChanged: { addListener: (f) => (changed = f) },
    },
    runtime: {
      onMessage: { addListener: (f) => (listener = f) },
      id: "test",
      sendMessage: async (m) => {
        if (m.type === "capture") seen.push(m);
        return { ok: true };
      },
    },
  };
  const location = { hostname: "chatgpt.com", pathname: "/c/first" };
  const document = {
    body: {},
    querySelector: () => null,
    querySelectorAll: () => [
      {
        innerText: text,
        dataset: {},
        matches: () => true,
        getClientRects: () => [{}],
      },
    ],
  };
  runInNewContext(readFileSync("extension/watch.js", "utf8"), {
    chrome,
    document,
    location,
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    setInterval: (f) => (nav = f),
    setTimeout: (f) => (scan = f),
    clearInterval() {},
    clearTimeout() {},
  });
  await new Promise((resolve) => setImmediate(resolve));
  await scan();
  location.pathname = "/c/second";
  nav();
  await scan();
  assert.equal(seen.length, 1);
  text = "second";
  await scan();
  assert.equal(seen.length, 2);
  assert.equal(seen[1].thread, "/c/second");
  changed({ "watch-openai": { newValue: null } }, "local");
  text = "no consent";
  await scan();
  assert.equal(seen.length, 2);
});
test("a loaded-anew extension watches again where the owner had chosen it, and nowhere else", async () => {
  const chosen = { enable: true, auto: true, alias: "Chính", project: "Demo" };
  const stored = { "watch-openai": chosen, "watch-claude": chosen, "watch-gemini": { ...chosen, auto: false } },
    scripts = [];
  let installed;
  const none = { addListener() {} };
  runInNewContext(readFileSync("extension/share.js", "utf8"), {
    chrome: {
      runtime: { onMessage: none, onInstalled: { addListener: (f) => (installed = f) } },
      contextMenus: { create() {}, onClicked: none },
      // The right to read one of the pages was taken back meanwhile.
      permissions: { contains: async ({ origins }) => origins[0] !== "https://claude.ai/*" },
      storage: { local: { get: async (k) => ({ [k]: stored[k] }), remove: async (k) => void delete stored[k] } },
      scripting: {
        getRegisteredContentScripts: async ({ ids }) => scripts.filter((s) => ids.includes(s.id)),
        registerContentScripts: async (list) => void scripts.push(...list),
      },
    },
  });
  for (let i = 0; i < 2; i++) {
    installed();
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.deepEqual(JSON.parse(JSON.stringify(scripts)), [
    { id: "watch-openai", matches: ["https://chatgpt.com/*"], js: ["watch.js"], runAt: "document_idle", persistAcrossSessions: true },
  ]);
  assert.deepEqual(Object.keys(stored), ["watch-openai", "watch-gemini"]);
});
