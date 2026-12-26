import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mobileQA } from "../agent/mobile-qa.mjs";
for (const platform of ["Android", "iOS"])
  test(
    "Appium protocol fixture " +
      platform +
      " routes touch only to requested session",
    async (t) => {
      const out = mkdtempSync(join(tmpdir(), "appium-"));
      t.after(() => rmSync(out, { recursive: true, force: true }));
      const cfg = {
        platform,
        device: "emulator-5554",
        url: "http://localhost:8765/",
        steps: [
          ["tap", 25, 100],
          ["swipe", 20, 30, 40, 50],
        ],
      };
      const calls = [];
      const request = async (url, { body, method }) => {
        const args = body ? JSON.parse(body) : null;
        const op = url.replace("http://127.0.0.1:4723/session", "");
        calls.push([op, method, args]);
        let value = op === "" ? { sessionId: "s1" } : null;
        if (op.endsWith("/screenshot"))
          value =
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
        return { ok: true, json: async () => ({ value }) };
      };
      await mobileQA(cfg, out, request);
      assert.equal(
        calls[0][2].capabilities.alwaysMatch["appium:udid"],
        cfg.device,
      );
      assert.deepEqual(calls[3][2].actions[0].actions[2], {
        type: "pointerMove",
        duration: 350,
        x: 40,
        y: 50,
      });
      assert.equal(calls.at(-1)[1], "DELETE");
      await assert.rejects(
        mobileQA({ ...cfg, steps: [["swipe", -1, 2, 3, 4]] }, out, request),
      );
      assert.equal(calls.at(-1)[1], "DELETE");
      await assert.rejects(
        mobileQA({ ...cfg, url: "file:///etc" }, out, request),
      );
    },
  );
