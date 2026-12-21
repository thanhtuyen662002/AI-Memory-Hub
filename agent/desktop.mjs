import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { clean, stable } from "./log.mjs";
import { parseExport, commit } from "./memory.mjs";
const exec = promisify(execFile);
export const desktopSources = ["openai", "claude"];
const script = fileURLToPath(new URL("../ops/Read-Chat.ps1", import.meta.url));
export function transcript(parts) {
  const messages = [];
  let role,
    body = [];
  const flush = () => {
    const text = body.join("\n").trim();
    if (!role || !text || text.length > 400000) return false;
    messages.push({ id: String(messages.length), role, text: clean(text) });
    body = [];
    return true;
  };
  for (const p of parts) {
    if (typeof p !== "string") return [];
    const s = p.trim();
    if (!s) continue;
    const u =
      /^(?:you said|you|bạn đã nói|bạn|human|your message|your prompt|you wrote)\s*[:：]?$/iu.test(
        s,
      );
    const a =
      /^(?:chatgpt(?: said)?|assistant|claude(?: responded| said)?|chatgpt đã nói|claude đã trả lời|assistant message)\s*[:：]?$/iu.test(
        s,
      );
    if (u || a) {
      if (role && (!flush() || role === (u ? "user" : "assistant"))) return [];
      if (!role && !u) continue;
      role = u ? "user" : "assistant";
      continue;
    }
    if (
      /^(?:ChatGPT can make mistakes|ChatGPT có thể mắc lỗi|Claude is AI|Claude can make mistakes|Reply to Claude|Message Claude|Ask anything|Hỏi bất cứ điều gì)/i.test(
        s,
      )
    )
      break;
    if (role) body.push(s);
  }
  if (role !== "assistant" || !flush()) return [];
  return messages;
}
export class Desktop {
  constructor(inbox) {
    this.inbox = inbox;
    this.last = {};
    this.status = {};
    this.busy = false;
  }
  async tick() {
    if (this.busy) return;
    const enabled = desktopSources.filter(
      (id) =>
        this.inbox.settings[id]?.enabled && this.inbox.settings[id].desktop,
    );
    if (!enabled.length) return;
    this.busy = true;
    const gates = enabled.map((id) => this.inbox.settings[id]);
    try {
      const { stdout } = await exec(
        join(
          process.env.SystemRoot,
          "System32",
          "WindowsPowerShell",
          "v1.0",
          "powershell.exe",
        ),
        [
          "-NoProfile",
          "-NonInteractive",
          "-STA",
          "-File",
          script,
          "-Sources",
          enabled.join(","),
        ],
        {
          encoding: "utf8",
          timeout: 10000,
          maxBuffer: 6000000,
          windowsHide: true,
        },
      );
      const data = JSON.parse(stdout.replace(/^\uFEFF/, ""));
      for (const [i, id] of enabled.entries()) {
        if (gates[i] !== this.inbox.settings[id]) continue;
        this.sample(id, data.source === id ? data : null);
      }
    } catch {
      for (const id of enabled) {
        delete this.last[id];
        this.status[id] = "Không đọc được cửa sổ. Dùng bản xuất để đối soát.";
      }
    } finally {
      this.busy = false;
    }
  }
  sample(id, data) {
    const s = this.inbox.settings[id];
    if (!s?.enabled || !s.desktop || !desktopSources.includes(id)) {
      delete this.last[id];
      return;
    }
    if (!data || data.source !== id) {
      delete this.last[id];
      this.status[id] = "Chờ cửa sổ ứng dụng ở phía trước";
      return;
    }
    const messages = transcript(data.parts || []);
    if (!messages.length) {
      delete this.last[id];
      this.status[id] =
        "Chưa nhận diện được tin và vai trò. Có thể dùng bản xuất.";
      return;
    }
    const digest = stable(JSON.stringify(messages));
    if (this.last[id] !== digest) {
      this.last[id] = digest;
      this.status[id] = "Đợi nội dung ổn định";
      return;
    }
    const thread = stable(
      "uia:" + id + ":" + messages[0].text + ":" + data.window,
    );
    const parsed = parseExport(
      JSON.stringify({ id: thread, messages }),
      id,
      s.alias,
      s.project,
    );
    const result = commit(
      this.inbox.log,
      parsed.rows.map((e) => ({ ...e, via: "desktop" })),
    );
    if (result.count) {
      s.added += result.count;
      s.desktopAt = Date.now();
      this.inbox.save();
    }
    this.status[id] = result.blocked
      ? "Phiên này đã bị xóa"
      : "Đã đối chiếu " + messages.length + " tin trên màn hình";
  }
}
