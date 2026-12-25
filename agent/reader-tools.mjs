// How Codex reads a project on a PC. It would use commands for that, and
// commands stay locked on Windows. So the Hub reads for it: only in the copy of
// the project that was made for this session, never a link, never outside.
import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { join, resolve, relative, sep } from "node:path";
import { clean } from "./log.mjs";

const PAGE = 16000, HITS = 60, MOST = 100000;
const text = { type: "string" }, number = { type: "integer" };
const tool = (name, description, properties) => ({
  type: "function", name, description,
  inputSchema: { type: "object", additionalProperties: false, required: Object.keys(properties), properties },
});
const specs = [{ type: "namespace", name: "hub", description: "Read the files of this project", tools: [
  tool("hub_list", "List files. folder: \"\" for all of them. offset: 0 first, then as told.", { folder: text, offset: number }),
  tool("hub_find", "Find words in the files, any case. folder: \"\" for all of them, or one folder or file.", { query: text, folder: text }),
  tool("hub_read", "Read a file with line numbers. line: 1 first, then as told.", { path: text, line: number }),
] }];
export const readerHint = "Shell commands are locked on this PC. To look at the project use the tools hub_list, hub_find and hub_read. Read before you say that something is missing.";

export function readerTools(root) {
  const plain = (path) => path.replaceAll("\\", "/").replace(/^\.?\/+|\/+$/g, "").normalize("NFC");
  async function place(path) {
    const top = await realpath(root), within = (p) => p === top || p.startsWith(top + sep);
    // Some give the whole path, and Windows can have two spellings of it.
    const given = resolve(root, plain(path) || "."), own = resolve(root), at = given === own || given.startsWith(own + sep) ? join(top, relative(own, given)) : given;
    if (!within(at)) throw Error("Chỉ đọc được trong dự án.");
    const name = relative(top, at).replaceAll("\\", "/"), real = await realpath(at).catch(() => { throw Error("Không có " + JSON.stringify(name) + " trong dự án. Dùng hub_list để xem tên."); });
    if (!within(real)) throw Error("Chỉ đọc được trong dự án.");
    return { name, real };
  }
  async function walk(folder) {
    const { name, real } = await place(folder), list = [];
    if ((await stat(real)).isFile()) return [name];
    const queue = [name];
    for (const dir of queue) {
      for (const e of (await readdir(join(root, dir), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const path = dir ? dir + "/" + e.name : e.name;
        if (e.isDirectory()) queue.push(path);
        else if (e.isFile() && list.push(path) >= MOST) return list;
      }
    }
    return list;
  }
  const read = async (path) => {
    const { real } = await place(path);
    if (!(await stat(real)).isFile()) throw Error("Đây là thư mục. Dùng hub_list.");
    return clean(await readFile(real, "utf8"));
  };
  const calls = {
    async hub_list({ folder, offset }) {
      const all = await walk(folder), page = [];
      let size = 0, n = Math.max(0, offset);
      while (n < all.length && (size += all[n].length + 1) < PAGE) page.push(all[n++]);
      return all.length + " tệp.\n" + page.join("\n") + (n < all.length ? "\nCòn nữa: offset " + n : "");
    },
    async hub_find({ query, folder }) {
      const words = query.normalize("NFC").toLowerCase().trim(), hits = [];
      if (!words) throw Error("Cần từ khóa.");
      for (const path of await walk(folder)) {
        const lines = (await read(path)).split("\n");
        for (let i = 0; i < lines.length && hits.length < HITS; i++) {
          const at = lines[i].normalize("NFC").toLowerCase().indexOf(words);
          if (at >= 0) hits.push(path + ":" + (i + 1) + ": " + lines[i].slice(Math.max(0, at - 80), at + 200).trim());
        }
        if (hits.length >= HITS) break;
      }
      return hits.length ? hits.join("\n") + (hits.length >= HITS ? "\nChỉ có " + HITS + " chỗ đầu. Tìm hẹp hơn." : "") : "Không thấy. Thử từ khác.";
    },
    async hub_read({ path, line }) {
      const lines = (await read(path)).split("\n"), first = Math.max(1, line), out = [];
      let n = first - 1, size = 0;
      for (; n < lines.length; n++) {
        const row = n + 1 + "\t" + (lines[n].length > PAGE / 2 ? lines[n].slice(0, PAGE / 2) + " […]" : lines[n]);
        if (out.length && size + row.length > PAGE) break;
        size += row.length + 1;
        out.push(row);
      }
      return plain(path) + ", " + lines.length + " dòng\n" + out.join("\n") + (n < lines.length ? "\nCòn nữa: line " + (n + 1) : "");
    },
  };
  const shape = (name) => specs[0].tools.find((t) => t.name === name)?.inputSchema.properties;
  return {
    specs,
    // What the owner sees while it works.
    label: (name, args) => ({ hub_list: "Xem danh sách tệp", hub_find: "Tìm trong dự án" }[name] || "Đọc " + String(args?.path ?? "").slice(0, 90)),
    async call(name, args) {
      try {
        const keys = Object.hasOwn(calls, name) && shape(name);
        if (!keys || !args || typeof args !== "object" || !Object.entries(keys).every(([k, v]) => (v === number ? Number.isSafeInteger(args[k]) : typeof args[k] === "string" && args[k].length < 2000)))
          throw Error("Công cụ hoặc tham số không đúng.");
        return { success: true, text: await calls[name](args) };
      } catch (e) {
        return { success: false, text: e.code ? "Chưa đọc được. Thử lại." : e.message };
      }
    },
  };
}
