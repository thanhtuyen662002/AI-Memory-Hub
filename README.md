# AI Memory Hub

Phòng làm việc chung với nhiều AI: Codex, Antigravity, Claude Code và Gemini. AI chạy trên máy Windows của bạn và chỉ sửa tệp khi người dùng duyệt. VPS chỉ giữ bộ nhớ chung: ghi nhớ và bản tóm tắt của từng cuộc trò chuyện.

- [Dùng trang web và vận hành máy chủ](docs/FINORA-WEB.vi.md)
- [Hướng dẫn cho người dùng, gồm Hub Windows và Hub cá nhân](docs/HUONG-DAN.vi.md)
- [Kiến trúc](docs/ARCHITECTURE.vi.md) · [Bàn giao cho người phát triển](docs/CODEX-HANDOFF.vi.md) · [Kết quả kiểm tra](docs/NGHIEM-THU.vi.md)

## Ba cách dùng

| Cách | Mở bằng | Dữ liệu ở đâu |
|---|---|---|
| Trang web: xem và sửa bộ nhớ chung | [memory.finora.io.vn](https://memory.finora.io.vn) | VPS |
| Hub Windows: trò chuyện với AI | `Cai-Hub-Windows.exe` tải từ trang web, sau đó là biểu tượng Hub Windows | Cuộc trò chuyện và mã nguồn trên máy, bộ nhớ chung trên VPS |
| Hub cá nhân, có trước trang web | `Open-Hub.vbs` | Máy Windows, bản mã hóa trên VPS |

## Các phần của mã

| Thư mục | Vai trò |
|---|---|
| `src/` | Giao diện React, dùng chung cho cả ba cách |
| `enterprise/` | Dịch vụ web: đăng nhập, thành viên, bộ nhớ chung của từng người |
| `server/` | Engine chạy AI và kiểm thử, dữ liệu mã hóa, dịch vụ điều phối của Hub cá nhân |
| `agent/` | Chương trình trên Windows: chạy AI, giữ cuộc trò chuyện, gửi bản tóm tắt |
| `extension/` | Tiện ích trình duyệt để lưu cuộc trò chuyện, dùng với Hub cá nhân |
| `windows/` | Tiện ích đăng nhập Codex `Finora-Codex.exe`, bộ cài `Cai-Hub-Windows.exe` và biểu tượng của Hub |
| `ops/` | Đóng gói, cài và cập nhật máy chủ |
| `tests/` | Kiểm thử, chỉ dùng dữ liệu tự tạo |

## Một tin nhắn đi thế nào

1. Hub Windows lưu tin đã mã hóa trên máy, rồi giao việc cho engine chạy ngay trên máy đó.
2. Engine chọn AI phụ trách, gửi kèm phần trò chuyện, ghi nhớ và tệp liên quan. AI đó có thể gọi thêm AI khác.
3. Muốn sửa tệp, Hub hỏi người dùng. Các AI chỉ đọc, Hub ghi bản nháp, chạy `node --test` không có mạng và nhờ AI khác soát lại.
4. Kiểm thử đạt và người soát đồng ý thì Hub lưu. Lượt xong, máy gửi một bản tóm tắt ngắn lên VPS cho các máy khác.

## Giới hạn và bảo vệ

- Mỗi thành viên có 2 GB trên VPS, người quản trị không giới hạn. VPS không nhận cuộc trò chuyện hay mã nguồn.
- Trên máy Windows không giới hạn số AI, số trợ lý và số lượt trong một tin. Hub giãn ra khi sắp hết bộ nhớ và dừng theo thời gian đã chọn. Người dùng đặt được số chỗ cho AI trong Cài đặt.
- Mật khẩu không rời trình duyệt. Dữ liệu trên VPS được mã hóa theo từng người, nhưng máy chủ đọc được khi làm việc, nên đây không phải mã hóa đầu cuối.
- AI làm trên một bản sao của dự án. Chương trình AI vẫn chạy bằng tài khoản Windows của người dùng. Chưa có đơn vị độc lập nào kiểm tra bảo mật.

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
