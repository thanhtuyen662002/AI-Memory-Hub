export const catalog = [
  [
    "claude",
    "Claude Desktop",
    "Anthropic",
    "Ứng dụng",
    "Bản xuất",
    "Claude Desktop được kiểm tra qua gói ứng dụng Windows. Tab Chat và phiên Code có cơ chế lưu riêng. Bạn có thể nhập bản xuất JSON trong Phòng làm việc.",
  ],
  [
    "claudecode",
    "Claude Code",
    "Anthropic",
    "CLI",
    "Hooks và CLI",
    "Kiểm tra bản CLI độc lập. Tab Code tích hợp trong Desktop có thể hoạt động riêng. Kiểm tra phiên bản trong terminal bằng claude --version.",
  ],
  [
    "openai",
    "ChatGPT Desktop",
    "OpenAI",
    "Ứng dụng",
    "Bản xuất",
    "Tìm gói OpenAI.ChatGPT hoặc OpenAI.Codex trên Windows. Gói chung không xác nhận quyền truy cập hội thoại ChatGPT.",
  ],
  [
    "codex",
    "Codex",
    "OpenAI",
    "CLI",
    "JSONL",
    "Kiểm tra codex exec --help và trạng thái đăng nhập. Cần thử quyền thực thi và tạo ảnh riêng theo tài khoản.",
  ],
  [
    "gemini",
    "Gemini Web",
    "Google",
    "Trình duyệt",
    "Google Takeout",
    "Nhập Google Takeout trong Phòng làm việc. Phiên trình duyệt tách biệt với Gemini API.",
  ],
  [
    "antigravity",
    "Antigravity",
    "Google",
    "CLI",
    "Stream JSON",
    "Kiểm tra agy --help. Cần báo cáo kiểm thử để xác nhận kết quả thực tế, kể cả khi mã thoát là 0.",
  ],
] as const;
export type Id = (typeof catalog)[number][0];
export type Source = {
  found: boolean;
  version: string | null;
  login: string;
  stream: boolean;
  hook: boolean;
};
export type Data = {
  snapshot: { at: number; sources: Record<Id, Source> } | null;
  server: {
    os: string;
    at: number;
    arch: string;
    cpu: number;
    ram: number;
    available: number;
    disk: number;
    free: number;
    uptime: number;
  };
};
export const logos = import.meta.glob<string>(
  "../node_modules/@lobehub/icons-static-svg/icons/{claude-color,claudecode-color,codex-color,openai,gemini-color,antigravity-color}.svg",
  { eager: true, query: "?url", import: "default" },
);
export const logo = (id: Id) =>
  logos[
    "../node_modules/@lobehub/icons-static-svg/icons/" +
      id +
      (id === "openai" ? "" : "-color") +
      ".svg"
  ];
export const time = (at: number) =>
  new Date(at).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
export const size = (x: number) =>
  (x / 1073741824).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) +
  " GiB";
