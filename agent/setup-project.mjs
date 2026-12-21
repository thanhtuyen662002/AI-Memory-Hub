import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { dir } from "./client.mjs";
const project = process.argv[2];
const v = Object.values(
  JSON.parse(readFileSync(join(dir, "bindings.json"), "utf8")),
).find((v) => v.project === project);
if (!v?.folder) throw Error("Gắn thư mục dự án trong Hub trước.");
const file = (name) => fileURLToPath(new URL("./" + name, import.meta.url));
const mcp = { command: process.execPath, args: [file("mcp.mjs"), project] };
const hook = (id) => ({
  type: "command",
  command: '"' + process.execPath + '" "' + file("hook.mjs") + '" ' + id,
});
function patch(name, update) {
  const path = join(v.folder, name);
  const data = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
  const before = JSON.stringify(data);
  update(data);
  if (before === JSON.stringify(data)) return;
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(path))
    writeFileSync(path + ".hub-backup-" + Date.now(), before, { flag: "wx" });
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
}
patch(".mcp.json", (d) => {
  d.mcpServers ??= {};
  d.mcpServers["memory-hub"] = mcp;
});
if (v.capture) {
  for (const [name, id] of [
    [".claude/settings.local.json", "claudecode"],
    [".codex/hooks.json", "codex"],
    [".agents/hooks.json", "antigravity"],
  ]) {
    patch(name, (d) => {
      if (id === "antigravity") {
        d["memory-hub"] = { Stop: [hook(id)] };
        return;
      }
      d.hooks ??= {};
      d.hooks.Stop ??= [];
      const entry = hook(id);
      if (
        !d.hooks.Stop.some((s) =>
          s.hooks?.some((t) => t.command === entry.command),
        )
      )
        d.hooks.Stop.push({ hooks: [entry] });
    });
  }
}
console.log(
  "Đã tạo cấu hình theo dự án. Duyệt trong từng ứng dụng nếu được hỏi.",
);
