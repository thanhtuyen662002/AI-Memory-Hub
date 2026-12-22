# AI Memory Hub

Phòng làm việc chung với nhiều AI: Codex, Antigravity, Claude Code và Gemini. Các AI dùng chung cuộc trò chuyện, ghi nhớ và tệp dự án, và chỉ sửa tệp khi người dùng duyệt.

- [Dùng trang web và vận hành máy chủ](docs/FINORA-WEB.vi.md)
- [Hướng dẫn cho người dùng, gồm Hub Windows và Hub cá nhân](docs/HUONG-DAN.vi.md)
- [Kiến trúc](docs/ARCHITECTURE.vi.md) · [Bàn giao cho người phát triển](docs/CODEX-HANDOFF.vi.md) · [Kết quả kiểm tra](docs/NGHIEM-THU.vi.md)

## Ba cách dùng

| Cách | Mở bằng | Dữ liệu ở đâu |
|---|---|---|
| Trang web | [memory.finora.io.vn](https://memory.finora.io.vn) | VPS |
| Hub Windows | `Finora-Windows.cmd`, sau đó là Hub Windows trong menu Start | VPS, cùng một thư mục trên từng máy |
| Hub cá nhân, có trước trang web | `Open-Hub.vbs` | Máy Windows, bản mã hóa trên VPS |

## Các phần của mã

| Thư mục | Vai trò |
|---|---|
| `src/` | Giao diện React, dùng chung cho cả ba cách |
| `enterprise/` | Dịch vụ web: đăng nhập, thành viên, phòng làm việc của từng người |
| `server/` | Engine chạy AI và kiểm thử, dữ liệu mã hóa, dịch vụ điều phối của Hub cá nhân |
| `agent/` | Chương trình trên Windows: đồng bộ, đọc hội thoại, chạy AI trên máy |
| `extension/` | Tiện ích trình duyệt để lưu cuộc trò chuyện, dùng với Hub cá nhân |
| `windows/` | Tiện ích đăng nhập Codex `Finora-Codex.exe` |
| `ops/` | Đóng gói, cài và cập nhật máy chủ |
| `tests/` | Kiểm thử, chỉ dùng dữ liệu tự tạo |

## Một tin nhắn đi thế nào

1. Trình duyệt gửi tin tới dịch vụ web. Dịch vụ lưu tin đã mã hóa, rồi giao việc cho engine.
2. Engine chọn AI phụ trách, gửi kèm phần trò chuyện, ghi nhớ và tệp liên quan. AI đó có thể gọi thêm AI khác.
3. Muốn sửa tệp, Hub hỏi người dùng. Các AI chỉ đọc, Hub ghi bản nháp, chạy `node --test` không có mạng và nhờ AI khác soát lại.
4. Kiểm thử đạt và người soát đồng ý thì Hub lưu. Hub Windows nhận tệp mới trong khoảng 10 giây.

## Giới hạn và bảo vệ

- Dự án có tối đa 600 tệp và 3 MB, mỗi tệp 400 KB, chỉ mã nguồn và văn bản. Mỗi lần duyệt sửa tối đa 20 tệp.
- Mỗi tin dùng tối đa 10, 12 hoặc 16 lượt AI, tùy số AI được chọn. Mỗi người chạy 3 việc cùng lúc, cả VPS chạy 4.
- Mật khẩu không rời trình duyệt. Dữ liệu trên VPS được mã hóa theo từng người, nhưng máy chủ đọc được khi làm việc, nên đây không phải mã hóa đầu cuối.
- AI và kiểm thử chạy trong vùng cách ly, dự án chỉ được đọc. Chưa có đơn vị độc lập nào kiểm tra bảo mật.

## Phát triển

Cần Windows, Node.js 24, Git, PowerShell 7 và Edge.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run build
npm.cmd test
npm.cmd run test:web
npm.cmd run e2e
```

Cách triển khai và quay lại bản trước nằm ở phần [Vận hành](docs/FINORA-WEB.vi.md#vận-hành). Không đưa khóa, liên kết mời hay hồ sơ Windows vào Git.
