import { promisify } from "node:util";
import { parseExport, commit } from "./memory.mjs";
import { lstatSync } from "node:fs";
import { setImmediate as pause } from "node:timers/promises";
const limit = 128 * 1024 * 1024;
function supports(x, id) {
  if (!x || typeof x !== "object") return false;
  if (id === "openai") return x.mapping && typeof x.mapping === "object";
  if (id === "claude") return Array.isArray(x.chat_messages);
  if (id === "gemini")
    return !!(
      x.titleUrl?.includes?.("gemini.google.com") ||
      x.prompt ||
      x.header === "Gemini Apps"
    );
  return false;
}
export async function readArchive(file, id, s, log) {
  const zip = await import("yauzl");
  const dir = await promisify(zip.open)(file.path, {
    lazyEntries: true,
    autoClose: false,
    validateEntrySizes: true,
    strictFileNames: true,
  });
  const chosen = [];
  let size = 0;
  try {
    if (dir.entryCount > 75000) throw Error("Many entries");
    await new Promise((ok, bad) => {
      dir.once("error", bad);
      dir.once("end", ok);
      dir.on("entry", (e) => {
        if (
          /(^|\/)(conversations(?:[-_]\d+)?\.json|(?:Gemini Apps|Gemini)\/(?:MyActivity|Hoạt động của tôi)\.json)$/iu.test(
            e.fileName,
          )
        ) {
          size += e.uncompressedSize;
          if (
            e.isEncrypted() ||
            size > limit ||
            e.uncompressedSize > Math.max(1048576, e.compressedSize * 250) ||
            chosen.length >= 150
          )
            return bad(Error("Archive limit"));
          chosen.push(e);
        }
        dir.readEntry();
      });
      dir.readEntry();
    });
    let valid = 0,
      warn = false;
    for (const entry of chosen) {
      if (!s.enabled || (file.download && !s.downloads)) return false;
      const stream = await promisify(dir.openReadStream.bind(dir))(entry);
      const chunks = [];
      let bytes = 0;
      for await (const data of stream) {
        bytes += data.length;
        if (bytes > entry.uncompressedSize || bytes > limit)
          throw Error("Overflow");
        chunks.push(data);
      }
      const current = lstatSync(file.path);
      if (current.size !== file.size || current.mtimeMs !== file.mtime)
        throw Error("Changed");
      const json = JSON.parse(
        Buffer.concat(chunks)
          .toString("utf8")
          .replace(/^\uFEFF/, ""),
      );
      const list = Array.isArray(json) ? json : json?.conversations || [json];
      for (const thread of list) {
        if (!supports(thread, id)) continue;
        valid++;
        let parsed;
        try {
          parsed = parseExport(
            JSON.stringify([thread]),
            id,
            s.alias,
            s.project,
          );
        } catch {
          warn = true;
          continue;
        }
        if (parsed.report.missing) warn = true;
        for (let start = 0; start < parsed.rows.length; start += 48) {
          if (!s.enabled || (file.download && !s.downloads)) return false;
          s.added += commit(log, parsed.rows.slice(start, start + 48)).count;
          await pause();
        }
      }
    }
    if (!file.download && !valid) throw Error("No conversations");
    return warn;
  } finally {
    dir.close();
  }
}
