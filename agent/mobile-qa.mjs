// Run explicitly from a trusted operator terminal. Never available to a draft.
// The owner supplies a dedicated Appium device and the address of the test build.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { guard } from "../server/files.mjs";

export async function mobileQA(config, output, request = fetch) {
  const { platform, device, url, steps = [] } = config;
  const android = platform === "Android";
  guard(
    (android || platform === "iOS") &&
      typeof device === "string" &&
      /^[a-zA-Z0-9_.:-]{2,120}$/.test(device),
    "Chọn thiết bị Android hoặc iOS đã nối Appium.",
  );
  const target = new URL(url);
  guard(
    ["http:", "https:"].includes(target.protocol) &&
      !target.password &&
      !target.username,
    "Cần địa chỉ bản thử.",
  );
  guard(Array.isArray(steps) && steps.length <= 50, "Tối đa 50 bước.");
  const endpoint = "http://127.0.0.1:4723/session";
  async function send(path, body, method = "POST") {
    const res = await request(endpoint + path, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(90000),
      redirect: "error",
    });
    const { value } = await res.json();
    guard(
      res.ok && !value?.error,
      "Appium không hoàn thành " +
        path.split("/").at(-1) +
        ". " +
        String(value?.error || res.status),
    );
    return value;
  }
  const session = await send("", {
    capabilities: {
      alwaysMatch: {
        platformName: platform,
        browserName: android ? "Chrome" : "Safari",
        "appium:automationName": android ? "UiAutomator2" : "XCUITest",
        "appium:udid": device,
        "appium:noReset": true,
        "appium:fullReset": false,
      },
    },
  });
  guard(/^[a-zA-Z0-9-]+$/.test(session?.sessionId), "Thiếu mã phiên Appium.");
  const path = "/" + session.sessionId;
  const results = [];
  try {
    mkdirSync(output, { recursive: true });
    await send(path + "/url", { url: target.href });
    for (const [step, x, y, a, b] of [...steps, ["shot"]]) {
      if (step === "wait") {
        await delay(Math.min(5000, Math.max(0, Number(x) || 0)));
        continue;
      }
      if (step === "shot") {
        const data = Buffer.from(
          await send(path + "/screenshot", undefined, "GET"),
          "base64",
        );
        guard(
          data.length <= 12e6 &&
            data.length >= 24 &&
            data.readUInt32BE() === 0x89504e47,
          "Ảnh không hợp lệ.",
        );
        const name = platform + "-" + (results.length + 1) + ".png";
        writeFileSync(join(output, name), data, { flag: "wx" });
        results.push({
          name,
          width: data.readUInt32BE(16),
          height: data.readUInt32BE(20),
        });
        continue;
      }
      guard(
        ["tap", "swipe"].includes(step) &&
          (step === "tap" ? [x, y] : [x, y, a, b]).every(
            (n) => Number.isSafeInteger(n) && n >= 0 && n <= 10000,
          ),
        "Cần tap, swipe, wait hoặc shot.",
      );
      const actions = [
        { type: "pointerMove", duration: 0, x, y },
        { type: "pointerDown", button: 0 },
        ...(step === "swipe"
          ? [{ type: "pointerMove", duration: 350, x: a, y: b }]
          : []),
        { type: "pointerUp", button: 0 },
      ];
      await send(path + "/actions", {
        actions: [
          {
            type: "pointer",
            id: "finger",
            parameters: { pointerType: "touch" },
            actions,
          },
        ],
      });
    }
    const sample = await send(path + "/execute/async", {
      args: [],
      script:
        "const done=arguments[0],start=performance.now();let frames=0;function frame(t){frames++;if(t-start<1000)requestAnimationFrame(frame);else done({fps:Math.round(frames*1000/(t-start)),width:innerWidth,height:innerHeight,canvas:document.querySelectorAll('canvas').length,loadMs:performance.getEntriesByType('navigation')[0]?.duration});}requestAnimationFrame(frame);",
    });
    writeFileSync(
      join(output, "mobile.json"),
      JSON.stringify({ platform, results, sample }, null, 2),
      { flag: "wx" },
    );
    return { platform, results, sample };
  } finally {
    await send(path, undefined, "DELETE");
  }
}
if (import.meta.main) {
  const [file, out] = process.argv.slice(2);
  guard(file && out, "node agent/mobile-qa.mjs config.json output");
  console.log(
    await mobileQA(JSON.parse(readFileSync(file, "utf8")), resolve(out)),
  );
}
