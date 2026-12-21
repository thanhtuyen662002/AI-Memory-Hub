import cases from "./fixtures.json" with { type: "json" };
import type { Id } from "./catalog";

// M0 fixtures use the Hub vocabulary, not provider-specific wire formats.
const operations: Record<Id, [string, string, string]> = {
  claude: [
    "Đọc bản xuất Claude",
    "Đã nhận 2 nhánh hội thoại mẫu",
    "import.claude",
  ],
  claudecode: [
    "Nhận sự kiện từ hook Claude Code",
    "Đã khớp mã phiên và vị trí đọc",
    "hook.claude",
  ],
  openai: [
    "Nhập lịch sử ChatGPT",
    "Đã khớp 3 tin nhắn, bỏ qua 1 bản trùng",
    "import.chatgpt",
  ],
  codex: [
    "Đọc sự kiện JSONL từ Codex",
    "Đã xác nhận tệp đầu ra của lượt chạy",
    "codex.exec",
  ],
  gemini: [
    "Đọc dữ liệu Google Takeout",
    "Đã nhận cuộc trò chuyện Gemini mẫu",
    "import.gemini",
  ],
  antigravity: [
    "Nhận báo cáo kiểm thử Antigravity",
    "Báo cáo đúng phiên bản, 5/5 ca đạt",
    "agy.test",
  ],
};
export function scenarioFor(id: Id, mode: keyof typeof cases) {
  const [operation, result, channel] = operations[id];
  const sample = cases[mode];
  const events = [operation, ...sample.events.slice(1)];
  if (mode === "success") events[2] = result;
  if (mode === "denied" && id === "antigravity")
    events[1] = "Mã thoát 0 nhưng lệnh kiểm thử bị từ chối";
  return events.map((text, index) => ({
    source: id,
    mode: "simulated",
    channel,
    seq: index + 1,
    text,
    state: index === 2 ? sample.state : index ? "running" : "queued",
  }));
}
