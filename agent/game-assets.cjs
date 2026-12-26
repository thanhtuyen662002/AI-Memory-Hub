// Runs in the offline QA container. Do not open project files on the host.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const unzip = String.raw`
import sys, zipfile, pathlib
with zipfile.ZipFile(sys.argv[1]) as z:
    files=z.infolist()
    if len(files)>1000 or sum(f.file_size for f in files)>180000000: raise ValueError("ZIP limit")
    for f in files:
        p=pathlib.PurePosixPath(f.filename)
        if p.is_absolute() or '..' in p.parts or '\\' in f.filename or ':' in f.filename: raise ValueError("ZIP path")
    z.extractall(sys.argv[2])
`;
exports.extract = (file, dest) => {
  if (fs.existsSync(dest)) throw Error("ZIP output exists");
  execFileSync("python3", ["-I", "-c", unzip, file, dest], { timeout: 15000 });
};
exports.inspect = async (page, files) => {
  const items = [];
  for (const file of files.slice(0, 16)) {
    const size = fs.statSync(file).size;
    if (size > 24000000) throw Error("Asset over 24 MB");
    const data = fs.readFileSync(file).toString("base64");
    const info = await page.evaluate(
      async ({ file, data }) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        if (/\.(wav|mp3|ogg)$/i.test(file)) {
          const ctx = new OfflineAudioContext(1, 1, 48000);
          const audio = await ctx.decodeAudioData(bytes.buffer);
          const channels = [];
          for (let i = 0; i < audio.numberOfChannels; i++) {
            const samples = audio.getChannelData(i);
            let peak = 0,
              sum = 0,
              clipped = 0;
            for (const s of samples) {
              peak = Math.max(peak, Math.abs(s));
              sum += s * s;
              if (Math.abs(s) >= 0.999) clipped++;
            }
            channels.push({
              peak,
              rms: Math.sqrt(sum / samples.length),
              clipped,
              silent: peak < 0.0001,
            });
          }
          return { seconds: audio.duration, channels };
        }
        if (/\.(woff2?|otf|ttf)$/i.test(file)) {
          await new FontFace("sample", bytes.buffer).load();
          return { font: true };
        }
        const url = URL.createObjectURL(new Blob([bytes]));
        try {
          if (/\.(mp4|webm)$/i.test(file)) {
            const el = document.createElement("video");
            el.src = url;
            await new Promise((ok, bad) => {
              el.onloadedmetadata = ok;
              el.onerror = () => bad(Error("Invalid video"));
            });
            return {
              seconds: el.duration,
              width: el.videoWidth,
              height: el.videoHeight,
            };
          }
          const img = new Image();
          img.src = url;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = 16;
          canvas.height = 12;
          const c = canvas.getContext("2d");
          c.drawImage(img, 0, 0, 16, 12);
          const pixels = c.getImageData(0, 0, 16, 12).data;
          let preview = "";
          for (let i = 0; i < pixels.length; i += 4) {
            if (i % 64 === 0) preview += "\n";
            preview +=
              pixels[i + 3] < 20
                ? " "
                : " .:-=+*#%@"[
                    Math.round((pixels[i] + pixels[i + 1] + pixels[i + 2]) / 85)
                  ];
          }
          return { width: img.width, height: img.height, preview };
        } finally {
          URL.revokeObjectURL(url);
        }
      },
      { file, data },
    );
    items.push({ file, size, ...info });
  }
  return items;
};
