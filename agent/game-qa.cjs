// Runs only inside the disposable browser container. Stdout is a single JSON report.
const fs = require("node:fs"),
  http = require("node:http"),
  path = require("node:path");
const { chromium } = require("./playwright-core");
const assets = require("./assets.cjs");
const options = JSON.parse(process.argv[2]);
const root = path.resolve(options.dir || "dist");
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
    if (file.startsWith(root + path.sep) && fs.statSync(file).isFile()) {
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
  const executablePath =
    dir +
    "/" +
    fs.readdirSync(dir).find((n) => /^chromium-\d+$/.test(n)) +
    "/chrome-linux/chrome";
  const browser = await chromium.launch({
    executablePath: fs.existsSync(executablePath)
      ? executablePath
      : executablePath.replace("chrome-linux", "chrome-linux64"),
    args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
  });
  try {
    const width = options.width || 1280,
      height = options.height || 720;
    if (options.assets?.length) {
      const inspector = await browser.newPage();
      report.assets = await assets.inspect(inspector, options.assets);
      await inspector.close();
    }
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: !!options.mobile,
    });
    page.setDefaultTimeout(5000);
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
        const result = { w, h, blank: max - min < 2 };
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
