// Hub invokes this in offline Docker. A local operator can also test a trusted static build via the Windows CLI.
const fs = require("node:fs"),
  http = require("node:http"),
  path = require("node:path");
const native = process.platform === "win32";
const { installAudio, sampleAudio } = require("./game-audio.cjs");
const options = JSON.parse(process.argv[2]);
// This image ships a VP8 encoder. Playwright's newer recorder expects VP9.
async function recordPage(cdp) {
  const file = path.join(fs.mkdtempSync("/tmp/qa-video-"), "clip.webm");
  const child = require("node:child_process").spawn(
    "/ms-playwright/ffmpeg-1011/ffmpeg-linux",
    [
      "-loglevel",
      "error",
      "-f",
      "image2pipe",
      "-framerate",
      "12",
      "-vcodec",
      "mjpeg",
      "-i",
      "pipe:0",
      "-an",
      "-c:v",
      "libvpx",
      "-deadline",
      "realtime",
      "-cpu-used",
      "8",
      "-threads",
      "2",
      "-b:v",
      "750k",
      "-pix_fmt",
      "yuv420p",
      file,
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  child.stdin.on("error", () => {});
  const done = new Promise((resolve) => {
    child.once("error", () => resolve(1));
    child.once("close", resolve);
  });
  let frame;
  cdp.on("Page.screencastFrame", (event) => {
    frame = Buffer.from(event.data, "base64");
    cdp
      .send("Page.screencastFrameAck", { sessionId: event.sessionId })
      .catch(() => {});
  });
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: 80,
    maxWidth: 960,
    maxHeight: 960,
  });
  const timer = setInterval(() => {
    if (frame && !child.stdin.destroyed && !child.stdin.writableNeedDrain)
      child.stdin.write(frame);
  }, 1000 / 12);
  return async () => {
    clearInterval(timer);
    await cdp.send("Page.stopScreencast");
    child.stdin.end();
    if ((await done) !== 0 || !fs.existsSync(file))
      throw Error("Cannot encode WebM");
    return file;
  };
}
const { chromium } = require(native ? "playwright-core" : "./playwright-core");
const assets = require("./game-assets.cjs");
const root = fs.realpathSync(options.dir || "dist");
const types = {
  html: "text/html",
  js: "text/javascript",
  mjs: "text/javascript",
  json: "application/json",
  css: "text/css",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  wav: "audio/wav",
  ogg: "audio/ogg",
  mp3: "audio/mpeg",
  wasm: "application/wasm",
  woff2: "font/woff2",
  mp4: "video/mp4",
  webm: "video/webm",
};
const server = http.createServer((req, res) => {
  try {
    const url = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    const file = path.resolve(
      root,
      "." + (url.endsWith("/") ? url + "index.html" : url),
    );
    if (
      file.startsWith(root + path.sep) &&
      fs.realpathSync(file).startsWith(root + path.sep) &&
      fs.statSync(file).isFile()
    ) {
      res.setHeader(
        "Content-Type",
        types[path.extname(file).slice(1)] || "application/octet-stream",
      );
      fs.createReadStream(file)
        .on("error", () => res.destroy())
        .pipe(res);
      return;
    }
  } catch {}
  // Chromium implicitly requests this even if the HTML has no icon.
  if (req.url === "/favicon.ico") return res.writeHead(204).end();
  add("errors", "404 " + req.url);
  res.writeHead(404).end();
});
const report = {
  errors: [],
  console: [],
  network: [],
  downloads: [],
  frames: [],
};
function add(key, value) {
  if (report[key].length < 40) report[key].push(String(value).slice(0, 240));
}
async function run() {
  const dir = "/ms-playwright";
  const executablePath = native
    ? null
    : dir +
      "/" +
      fs.readdirSync(dir).find((n) => /^chromium-\d+$/.test(n)) +
      "/chrome-linux/chrome";
  const browser = await chromium.launch(
    native
      ? {
          channel: "msedge",
          headless: true,
          args: ["--enable-gpu", "--ignore-gpu-blocklist"],
        }
      : {
          executablePath: fs.existsSync(executablePath)
            ? executablePath
            : executablePath.replace("chrome-linux", "chrome-linux64"),
          args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
        },
  );
  try {
    const width = options.width || 1280,
      height = options.height || 720;
    if (options.assets?.length) {
      const inspector = await browser.newPage();
      report.assets = await assets.inspect(inspector, options.assets);
      await inspector.close();
    }
    const system = await browser.newBrowserCDPSession();
    const cpu = async () =>
      (await system.send("SystemInfo.getProcessInfo")).processInfo.reduce(
        (sum, p) => sum + p.cpuTime,
        0,
      );
    const cpuStart = await cpu(),
      started = performance.now();
    // Hardware counters are only collected by the operator's Windows CLI.
    const hardware = native
      ? new Promise((resolve) => {
          const ps = path.join(
            process.env.SystemRoot,
            "System32",
            "WindowsPowerShell",
            "v1.0",
            "powershell.exe",
          );
          const script =
            "Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object { $_.UtilizationPercentage -gt 0 } | Select-Object Name,UtilizationPercentage | ConvertTo-Json -Compress";
          require("node:child_process").execFile(
            ps,
            ["-NoProfile", "-NonInteractive", "-Command", script],
            { windowsHide: true, timeout: 15000 },
            (e, out) => {
              if (e) return resolve(null);
              try {
                resolve(out.trim() ? [JSON.parse(out)].flat() : []);
              } catch {
                resolve(null);
              }
            },
          );
        })
      : null;
    const page = await browser.newPage({
      ...(native &&
        options.record && {
          recordVideo: {
            dir: native
              ? fs.mkdtempSync(
                  path.join(require("node:os").tmpdir(), "hub-qa-"),
                )
              : "/tmp/record",
            size: {
              width: Math.min(width, 960),
              height: Math.min(height, 960),
            },
          },
        }),
      viewport: { width, height },
      hasTouch: true,
      isMobile: !!options.mobile,
    });
    if (native)
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin ===
        "http://127.0.0.1:" + server.address().port
          ? route.continue()
          : route.abort(),
      );
    await page.addInitScript(installAudio);
    page.setDefaultTimeout(8000);
    page.on("pageerror", (e) => add("errors", e.stack || e));
    page.on("console", (m) =>
      add(m.type() === "error" ? "errors" : "console", m.text()),
    );
    page.on("response", (r) =>
      add(r.status() >= 400 ? "errors" : "network", r.status() + " " + r.url()),
    );
    page.on("requestfailed", (r) =>
      add("errors", r.url() + " " + r.failure()?.errorText),
    );
    page.on("download", (d) => add("downloads", d.suggestedFilename()));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const finishVideo =
      options.record && !native ? await recordPage(cdp) : null;
    if (Number.isInteger(options.seed))
      await page.addInitScript((seed) => {
        Math.random = () =>
          (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
      }, options.seed);
    await page.goto("http://127.0.0.1:" + server.address().port + "/", {
      waitUntil: "load",
      timeout: 20000,
    });
    const actions = {
      click: (s) => page.locator(s).first().click(),
      mouse: (x, y) => page.mouse.click(x, y),
      key: (k) => page.keyboard.press(k),
      down: (k) => page.keyboard.down(k),
      up: (k) => page.keyboard.up(k),
      audio: async () => {
        (report.audio ??= []).push(await sampleAudio(page));
      },
      swipe: async (x, y, toX, toY) => {
        for (let i = 0; i <= 12; i++) {
          await cdp.send("Input.dispatchTouchEvent", {
            type: i ? "touchMove" : "touchStart",
            touchPoints: [
              { x: x + ((toX - x) * i) / 12, y: y + ((toY - y) * i) / 12 },
            ],
          });
          await page.waitForTimeout(25);
        }
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
      },
      tap: (x, y) => page.touchscreen.tap(x, y),
      resize: (width, height) => page.setViewportSize({ width, height }),
      wait: (t) => page.waitForTimeout(Math.min(t, 5000)),
      reload: () => page.reload(),
      drag: async (x, y, a, b) => {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(a, b, { steps: 12 });
        await page.mouse.up();
      },
      inspect: async (expr) =>
        add("console", JSON.stringify(await page.evaluate(expr))),
      shot: async () => {
        if (report.frames.length < 4)
          report.frames.push(
            (await page.screenshot({ type: "png" })).toString("base64"),
          );
      },
    };
    try {
      for (const [name, ...args] of options.steps || []) {
        if (!Object.hasOwn(actions, name)) throw Error("Unknown step " + name);
        await actions[name](...args);
      }
      report.performance = await page.evaluate(async () => {
        const times = [],
          start = performance.now();
        let last = start;
        while (last - start < 750) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const now = performance.now();
          times.push(now - last);
          last = now;
        }
        const gl = document.createElement("canvas").getContext("webgl"),
          ext = gl?.getExtension("WEBGL_debug_renderer_info");
        return {
          fps: Math.round((times.length * 1000) / (last - start)),
          p99ms: Math.round(
            times.sort((a, b) => a - b)[Math.floor(times.length * 0.99)],
          ),
          p95ms: Math.round(
            times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)],
          ),
          loadMs: performance.getEntriesByType("navigation")[0]?.duration,
          renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
          canvas: document.querySelectorAll("canvas").length,
          text: document.body.innerText.slice(0, 500),
        };
      });
      report.metrics = Object.fromEntries(
        (await cdp.send("Performance.getMetrics")).metrics
          .filter((m) =>
            ["TaskDuration", "JSHeapUsedSize", "Nodes", "LayoutCount"].includes(
              m.name,
            ),
          )
          .map((m) => [m.name, m.value]),
      );
    } catch (e) {
      add("errors", e.message);
    }
    if (report.frames.length === 4) report.frames.pop();
    await actions.shot();
    if (!report.audio) report.audio = [await sampleAudio(page)];
    report.cpuSeconds = +((await cpu()) - cpuStart).toFixed(3);
    if (!native) {
      const usage = fs
        .readdirSync("/proc")
        .filter((n) => /^\d+$/.test(n))
        .map((pid) => {
          try {
            return Number(
              fs
                .readFileSync("/proc/" + pid + "/status", "utf8")
                .match(/VmRSS:\s+(\d+)/)?.[1] || 0,
            );
          } catch {
            return 0;
          }
        });
      report.processRssSumBytes = usage.reduce((a, b) => a + b, 0) * 1024;
    }
    report.wallMs = Math.round(performance.now() - started);
    if (native) {
      const processes = (await system.send("SystemInfo.getProcessInfo"))
        .processInfo;
      const sample = await hardware;
      const pids = new Set(processes.map((p) => p.id));
      if (sample)
        report.gpuEnginePeakPct = Math.max(
          0,
          ...sample
            .filter((row) => pids.has(Number(row.Name.split("_")[1])))
            .map((row) => row.UtilizationPercentage),
        );
    }
    if (!native && fs.existsSync("/sys/fs/cgroup/memory.peak"))
      report.containerPeakBytes = Number(
        fs.readFileSync("/sys/fs/cgroup/memory.peak", "utf8"),
      );
    if (options.record) {
      const video = page.video();
      if (native) await page.close();
      const file = finishVideo ? await finishVideo() : await video.path();
      if (fs.statSync(file).size > 6000000) add("errors", "WebM exceeds 6 MB");
      else report.video = fs.readFileSync(file, "base64");
      if (native) await video.delete();
    }
    const frame = report.frames.at(-1);
    report.buildBytes = fs
      .readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .reduce(
        (n, e) => n + fs.statSync(path.join(e.parentPath, e.name)).size,
        0,
      );
    report.uniqueFrames = new Set(report.frames).size;
    const baseline = options.baseline
      ? fs.readFileSync(options.baseline).toString("base64")
      : null;
    const viewer = await browser.newPage();
    report.visual = await viewer.evaluate(
      async ([now, old]) => {
        const c = document.createElement("canvas"),
          ctx = c.getContext("2d", { willReadFrequently: true });
        async function pixels(src) {
          const img = new Image();
          img.src = "data:image/png;base64," + src;
          await img.decode();
          c.width = img.width;
          c.height = img.height;
          ctx.drawImage(img, 0, 0);
          return ctx.getImageData(0, 0, c.width, c.height).data;
        }
        const a = await pixels(now),
          w = c.width,
          h = c.height;
        let min = 255,
          max = 0;
        for (let i = 0; i < a.length; i += 4) {
          const l = (a[i] + a[i + 1] + a[i + 2]) / 3;
          min = Math.min(min, l);
          max = Math.max(max, l);
        }
        // Give text-only writers a spatial summary of the final image.
        const preview = document.createElement("canvas");
        preview.width = 24;
        preview.height = 16;
        const pc = preview.getContext("2d");
        pc.drawImage(c, 0, 0, 24, 16);
        const cells = pc.getImageData(0, 0, 24, 16).data;
        let luminance = "";
        for (let i = 0; i < cells.length; i += 4) {
          if (i && i % 96 === 0) luminance += "\n";
          luminance += " .:-=+*#%@"[
            Math.round((cells[i] + cells[i + 1] + cells[i + 2]) / 85)
          ];
        }
        const result = { w, h, blank: max - min < 2, luminance };
        if (old) {
          const b = await pixels(old);
          if (w !== c.width || h !== c.height)
            return { ...result, sizeChanged: true };
          let count = 0,
            x1 = w,
            x2 = 0,
            y1 = h,
            y2 = 0;
          for (let i = 0; i < a.length; i += 4)
            if (
              Math.max(...[0, 1, 2].map((k) => Math.abs(a[i + k] - b[i + k]))) >
              16
            ) {
              const x = (i / 4) % w,
                y = Math.floor(i / 4 / w);
              count++;
              x1 = Math.min(x1, x);
              x2 = Math.max(x2, x);
              y1 = Math.min(y1, y);
              y2 = Math.max(y2, y);
            }
          result.diff = count / (w * h);
          if (count) result.bounds = [x1, y1, x2, y2];
        }
        return result;
      },
      [frame, baseline],
    );
    if (
      report.visual.blank ||
      report.visual.sizeChanged ||
      report.visual.diff > (options.maxDiff ?? 0.01)
    )
      add("errors", "Visual check failed");
  } finally {
    await browser.close();
  }
}
server.listen(0, "127.0.0.1", async () => {
  try {
    await run();
    process.stdout.write(JSON.stringify(report));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
