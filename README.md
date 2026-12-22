# AI Memory Hub

**Tiếp tục trên PC** · Xem [prompt bàn giao, kết quả kiểm thử và việc cần xác minh](docs/CODEX-HANDOFF.vi.md).

**Finora trên web** · Tại [memory.finora.io.vn](https://memory.finora.io.vn), nhân viên kích hoạt qua liên kết mời riêng, rồi dùng email và mật khẩu. Sau đăng nhập là Phòng làm việc đa Agent của Hub 2.0. Trong Trung tâm Hybrid, kết nối tài khoản AI rồi chọn hồ sơ theo dự án. Hồ sơ Windows cá nhân trước đây vẫn riêng biệt. Xem [hướng dẫn sử dụng và vận hành](docs/FINORA-WEB.vi.md).

Dùng lối tắt **AI Memory Hub** trên Desktop hoặc [Open-Hub.vbs](Open-Hub.vbs) trên máy Windows đã cấu hình để mở [Phòng làm việc](http://127.0.0.1:47830/#work). Nếu thấy màn hình khóa, mở lại bằng tệp này trong trình duyệt mặc định.

**Thử ngay** · Ở dự án **Cá nhân**, chọn **Codex → Antigravity**. Nhập yêu cầu, mở **Ngữ cảnh sẽ gửi** bằng nút Bộ nhớ dưới ô soạn, rồi gửi. Mở **Hoạt động** để xem từng bước và **Bộ nhớ** để kiểm tra nguồn của các bài học. Dự án **Xác minh quy trình** có ví dụ giao việc kèm tệp và kiểm thử thật.

**Bắt đầu đồng bộ** · Chọn dự án đích, mở [Nguồn & đồng bộ](http://127.0.0.1:47830/#sources) và bật từng nguồn mong muốn. [Cây kiến thức](http://127.0.0.1:47830/#tree) cho phép tạo nhánh, truy lại nguồn, duyệt và chia sẻ có chọn lọc. Mục **Máy & sao lưu** có tùy chọn tự chạy cùng Windows và tạo gói ghép máy.

## Bản 2.0 · Hybrid

**Làm việc trước khi có PC** · Chọn **Tạo kho riêng cho laptop** trong lần ghép đầu tiên. Khi đã mở được kho chính trên laptop, vào **Tài khoản và thành viên → Hợp nhất kho laptop**. Hub cho xem trước và sao lưu trước khi chuyển dữ liệu. Đọc [cách hợp nhất và kiểm tra đồng bộ](docs/HUONG-DAN.vi.md#hợp-nhất-kho-laptop-vào-kho-chính).

**Dùng chung kho chính trên PC và laptop** · Trên PC đang mở được kho, vào **Tài khoản và thành viên → Khôi phục kho chính → Bật khôi phục**. Sau khi lưu bản khóa mã hóa, laptop có khóa SSH quản trị có thể chọn **Trực tiếp với VPS → Kiểm tra VPS → Khôi phục kho chính** ngay cả khi PC đã tắt. Xem [hướng dẫn khôi phục](docs/HUONG-DAN.vi.md#khôi-phục-kho-chính-bằng-mật-khẩu).

Mở [Trung tâm Hybrid](http://127.0.0.1:47830/#hybrid) hoặc bấm tên máy trên thanh chat. Mỗi dự án chọn chạy trên máy hiện tại, một máy Windows đã cấp quyền hoặc Oracle. Làm theo [hướng dẫn cho Windows](docs/HUONG-DAN.vi.md) để thêm hồ sơ AI riêng, ghép máy, duyệt tệp và thiết lập API dự phòng.

Kết nối đi qua SSH riêng. Dịch vụ điều phối và dịch vụ chạy AI trên Oracle chỉ nghe trên loopback. Mã hóa nhật ký và đồng bộ tệp làm việc có phạm vi khác nhau. Khi chọn chạy trên VPS, máy chủ phải đọc được yêu cầu, ngữ cảnh, tệp đã chọn và phiên AI để thực hiện công việc.

## Bản 1.1 trên Windows

- **Tài khoản và thành viên** ở góc trên bên phải cho phép chủ máy đăng ký quản trị viên, mời người dùng, khóa và mở khóa. Gửi bản Windows và tệp mời `.aimember` riêng cho từng người. Giữ riêng gói ghép máy `.aimh`, khóa SSH quản trị và hồ sơ cá nhân.
- **Hạn mức** bên phải chat hiển thị dung lượng còn lại theo tài khoản CLI. Mở **Quản lý CLI** để cài, cập nhật hoặc đăng nhập. Nhấn số token dưới câu trả lời để xem chi tiết.
- Gõ `@Claude chia việc thiết kế màn hình nhập liệu, nhờ Codex thực hiện và Antigravity phản biện` hoặc chỉ định từng bước bằng nhiều tên @. Trước khi thực hiện, kiểm tra các nhà cung cấp được phép nhận ngữ cảnh.
- **Cây kiến thức → Tìm theo nghĩa** dùng E5 trên máy. Trong **Nguồn & đồng bộ**, chọn từng nguồn để bật nhận nhật ký, bản xuất hoặc đọc cửa sổ tương thích.

## Bản đang chạy

| Thành phần | Vai trò |
|---|---|
| Windows | React, Node.js 24, SQLite, các CLI, dịch vụ MCP, nhập bản xuất, nhận hội thoại theo quyền từng dự án |
| Oracle ARM | Node.js 24 và SQLite dưới systemd, điều phối quyền chạy từng việc, lưu sự kiện mã hóa và bản sao hằng ngày |
| Kết nối | Giao diện chỉ mở tại máy Windows. SSH nối hai đầu qua địa chỉ loopback. Các máy ghép cặp dùng chung khóa giải mã và có mã thiết bị riêng |
| Kiến thức | Lịch sử, tiến độ, quyết định, bài học, điều cần tránh, quy tắc, nguồn và phản hồi theo dự án. Gợi ý từ AI cần được duyệt |

Chỉ các lượt chạy qua Hub tự ghi trọn luồng mà Hub nhận được. Với ứng dụng riêng, dùng bộ đọc nhật ký tự động, hook tương thích, tiện ích trình duyệt hoặc thư mục nhận bản xuất. Phiên đăng nhập của từng hãng vẫn quản lý riêng. Bộ nhớ Hub hỗ trợ truy xuất ngữ cảnh cho lượt tiếp theo.

- [Hướng dẫn sử dụng, cài đặt máy mới và sao lưu](docs/HUONG-DAN.vi.md)
- [Kết quả kiểm tra và giới hạn đã biết](docs/NGHIEM-THU.vi.md)
- [Đặc tả thiết kế ban đầu](docs/ARCHITECTURE.vi.md) · [Bản HTML](docs/AI-Memory-Hub.vi.html) · [Ghi chép mốc M0](docs/M0.vi.md)

## Phát triển

Từ thư mục repo trên Windows có Node 24, Git, OpenSSH và PowerShell 7, chạy các lệnh sau.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run build
npm.cmd test
npm.cmd run e2e:local
```

Để kiểm tra trên máy chưa ghép, dùng `e2e:local` với Edge khi cổng 47830 còn trống. Bộ thử tạo hồ sơ tạm, dùng dữ liệu mẫu và không mở SSH. Sau khi ghép máy, mở `Open-Hub.vbs`. Chỉ dùng `npm.cmd run e2e` khi được phép thử với Hub và VPS đã kết nối vì bộ này có tạo, nhập và xóa hội thoại thử trong hồ sơ đang dùng.

`ops/Deploy.ps1` xây dựng giao diện và cập nhật dịch vụ Oracle. Chỉ chạy từ hồ sơ quản trị đã cấu hình vì lệnh này cài lại khóa dịch vụ trên VPS. Agent Windows nạp mã mới khi khởi động lại tiến trình. Giữ riêng hồ sơ Windows, khóa SSH, cấu hình ứng dụng, bản sao và gói ghép máy ngoài Git.
