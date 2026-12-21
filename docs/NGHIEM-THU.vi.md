# Kết quả kiểm tra bản Windows và Oracle

## Bản 2.0 · Hybrid

- 50 kiểm thử Node đạt, gồm phân tách hồ sơ và dự án, kiểm tra xung đột tệp, từ chối liên kết, ghép máy, giao việc qua hàng đợi mã hóa, dự phòng API cho bước đọc và chia sẻ ghi chú theo người nhận.
- Edge kiểm tra 11 kích thước màn hình cho Hybrid, 16 cho phòng chat, cùng kiểm tra tự động axe ở các màn hình chính. Kiểm tra tạo dự án, gắn thư mục mẫu, chọn tệp, đẩy, áp dụng về máy, gỡ bản trên VPS và chuyển nơi thực hiện.
- Oracle ARM64 chạy Node Test trong vùng cách ly, nhận tệp mẫu và trả kết quả về chat. Đã thử quy trình ba bước. Bộ kiểm tra tích hợp bật qua biến môi trường `HUB_ARM_TEST=1` khi chạy `npm run e2e`.
- Codex và Antigravity đã tạo được liên kết đăng nhập từ VPS. Dừng trước xác nhận của chủ tài khoản. Chưa kiểm chứng phiên thuê bao thật, tính phí API hoặc cạn hạn mức thật. Thử dự phòng bằng lỗi mô phỏng. Kiểm thử hai thiết bị dùng hai phiên thử nghiệm, chưa chạy trên hai máy vật lý.
- Sáu nguồn thu nhận hội thoại cần được bật riêng. Không lấy lịch sử cá nhân để chạy bộ kiểm thử.

## Bản 1.1

- 44 kiểm thử Node. Có kiểm tra hai người dùng trùng mã cuộc trò chuyện, tranh vé đăng ký, sai mật khẩu, hết hạn, khóa thiết bị, tách phiên, phân quyền, đếm token và E5 đa ngôn ngữ.
- Bốn bộ giao diện dùng Edge. Bổ sung kiểm tra 16 kích thước từ 320 đến 2560 px, thẻ hạn mức, số token, tệp, gợi ý @ và vòng đăng ký, đăng xuất, đăng nhập trên hồ sơ thử.
- Trên Oracle, khóa SSH thử chỉ chạy lệnh chuyển tiếp. Khi chưa xác thực, yêu cầu đọc trạng thái, dữ liệu và danh sách thành viên đều nhận 403. Khóa thử đã thu hồi. Chưa tạo hộ tài khoản quản trị hoặc mời người thật. Chưa thử trọn quy trình nhiều máy vật lý của công ty.
- Đã thử cài và xác nhận phiên bản Codex, Claude Code, Antigravity trong thư mục tạm. Đã đọc hạn mức Codex và Antigravity thật. Claude Code chưa đăng nhập. Đã chạy quy trình do Codex lập với Antigravity phản biện. Đã kiểm tra ZIP và bộ đọc desktop bằng dữ liệu mẫu, chưa kiểm tra giao diện desktop có phiên đăng nhập thật.
- Tham khảo [OWASP về lưu mật khẩu](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [quản lý phiên](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) và [giới hạn quyền khóa OpenSSH](https://man.openbsd.org/sshd.8). Cần lưu cả dữ liệu tài khoản trên VPS và cấu hình SSH nếu lập kế hoạch phục hồi toàn công ty. Bản sao hội thoại riêng lẻ không đủ để phục hồi danh sách người dùng.

## Cập nhật về đồng bộ tự động và cây kiến thức

- Sáu nguồn được để tắt để chủ tài khoản bật riêng. Hook dự án Hub đã tạm dừng. Đếm tệp phiên giúp ước lượng nguồn tương thích trước khi bật.
- Bộ thử tự động sử dụng nhật ký mẫu của ba CLI cùng thư mục bản xuất giả lập. Đã thử dòng ghi dở, tệp lớn, khởi động lại, đổi vị trí tệp, nhập trùng, tạm dừng và tiếp tục. Bộ thử tiện ích mô phỏng chuyển trang và thu hồi quyền theo trang. Chưa dùng phiên đăng nhập thật của người dùng để thử thu tự động.
- Hồ sơ thử biệt lập đã ghép qua giao diện, kiểm tra khóa kho và thử theo dõi nguồn, phân nhánh, duyệt, chia sẻ, thu hồi, xem nguồn, bàn phím và bố cục. Máy vật lý thứ hai vẫn cần xác minh.
- Antigravity góp ý về nhập trùng, mất vị trí đọc, chia sẻ nhầm giữa dự án và nguy cơ làm mất nhánh thủ công. Bản cập nhật yêu cầu xác nhận chia sẻ, có bộ lọc mục dùng chung và giữ nhánh thủ công khi nạp thêm tin.
- Tham khảo [đăng ký tập lệnh trình duyệt](https://developer.chrome.com/docs/extensions/reference/api/scripting), [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) và [khóa định danh tiện ích](https://developer.chrome.com/docs/extensions/reference/manifest/key). Kiểm thử mô phỏng chưa xác nhận cấu trúc trang thật hiện tại của từng nhà cung cấp.

## Phạm vi đã chạy

| Hạng mục | Kết quả quan sát |
|---|---|
| Dịch vụ thật | Oracle ARM chạy `memory-hub-m0`, systemd báo active và enabled. Dịch vụ nghe tại `127.0.0.1:47831`. Đã đối chiếu mã băm giao diện và mô-đun đồng bộ với repo Windows |
| Mở ứng dụng | Đường dẫn từ `start.html` vào phòng làm việc trong Edge trả HTTP 200, kết nối luồng sự kiện và API thành công. Trình duyệt thiếu khóa bị chặn ở phòng làm việc |
| Hai AI | Codex trả lời, Antigravity nhận bước tiếp để phản biện. Có lịch sử tại **Cá nhân**. Một lượt Antigravity từng lỗi ở bước cuối, sau điều chỉnh nội dung giao việc và cách kết thúc tiến trình đã chạy lại thành công |
| Bàn giao tệp | Dùng MCP tạo yêu cầu, duyệt trên Hub, Codex tạo tệp trong repo thử, Node Test kiểm nội dung, Antigravity phản biện. Đọc lại tệp qua `get_artifact` và xác minh đúng 6 byte `HUB_OK`. Xem việc mới nhất ở **Xác minh quy trình** |
| Đồng bộ | Hai hồ sơ thiết bị riêng trên cùng máy Windows trao đổi dữ liệu qua Oracle thật, gồm ghi chú, phản hồi và xóa. Đã kiểm tra lại hai hàng chờ trống sau đồng bộ |
| Nhập, sao lưu | Đã dùng dữ liệu mẫu trên các bộ đọc, thử khóa sai, nhập lặp, mất phản hồi và khôi phục vào nơi riêng. Có bản sao SQLite trên cả Windows và VPS. Chưa thay thế cơ sở dữ liệu đang phục vụ |
| Giao diện | Cả hai bộ thử Edge đạt ở 9 chiều rộng. Đã kiểm tra bàn phím, chuyển màn hình, hộp thoại, nút quy trình, nhập, tìm hiểu ngữ cảnh, lưu ghi chú, tiến độ, từ chối yêu cầu MCP, xóa, bảng bên trên màn hình nhỏ, mô phỏng mất kết nối và các tiêu chí axe có trong bộ thử |

## Cách kiểm tra lại

Chạy từ thư mục repo, dùng hồ sơ đã ghép và mở Hub trước bộ thử Edge.

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run e2e
npm.cmd audit --omit=dev
```

- Bộ 33 kiểm thử Node trước bản 1.1 đã đạt. Các trường hợp gồm 100 sự kiện qua sự cố mất phản hồi sau 37 mục, xung đột tiến độ, tranh quyền chạy, dấu xóa, 3 bộ đọc trình duyệt trên dữ liệu mô phỏng, vòng lặp hàng chờ và lọc nhãn **Cần tránh**.
- 18 lượt ở màn **Mô phỏng** thuộc 6 nguồn và 3 trạng thái. Các kịch bản giao diện nằm ở `tests/browser.mjs`, `tests/studio.mjs`, `tests/library.mjs` và `tests/responsive.mjs`.
- Tìm kiếm trả tài liệu mong đợi trong 5 kết quả đầu cho cả 20 truy vấn mẫu tiếng Việt. Cả hai chế độ so sánh đều đạt 20/20. Cần thêm dữ liệu thực tế để kết luận về lợi ích của cách xếp hạng mới.
- Vite có cảnh báo chỉ thị cấp mô-đun của thư viện biểu tượng. Bản dựng và kiểm thử trình duyệt đều hoàn tất.

## Những phần cần xác nhận trong môi trường của chủ tài khoản

| Phần | Cách xác nhận |
|---|---|
| Claude | Claude Code cài trong repo, chưa đăng nhập khi bàn giao. Dùng **Nguồn & đồng bộ → Kết nối AI → Đăng nhập Claude**, duyệt MCP, gọi `get_context` rồi `delegate_task` từ chính phiên Code trên Desktop. Đối chiếu mã việc trong Hub |
| Gemini | Chưa gọi API thật. Chọn API với khóa của người dùng hoặc kiểm tra tiện ích trên Gemini Web đã đăng nhập |
| Hook CLI | Cấu hình dự án đã ghi. Thử bằng JSONL mẫu qua chương trình nhận. Cần xác nhận mỗi ứng dụng thực sự phát Stop và cung cấp transcript đúng định dạng. Kiểm tra trước khi dùng với hội thoại quan trọng |
| Trình duyệt | Đã thử bộ đọc mô phỏng và giao tiếp với chương trình Windows bằng dữ liệu mẫu. Cần chủ tài khoản nạp tiện ích, đăng ký trình duyệt từ giao diện và xác nhận trên các trang đang đăng nhập |
| Máy khác | Cần ghép một máy Windows vật lý khác và kiểm tra đồng bộ hai chiều bằng tài khoản AI khác. Mã nguồn dự án phải đồng bộ riêng |
| Tạo ảnh | Đã kiểm chứng luồng tệp văn bản. Chưa xác nhận Codex có thể tạo ảnh thật trong môi trường này |
| Quy mô | Chưa đo tải nhiều năm lịch sử và chi phí API. Kho cá nhân dùng SQLite ở hai đầu, nội dung mã hóa trên Windows, máy chủ thấy mã sự kiện, máy, việc và thông tin đồng bộ. Tìm kiếm thực hiện trong bộ nhớ máy Windows |

## Quyết định sau phản biện

Antigravity đã phản biện quy trình, cách báo trạng thái và giao diện hẹp. Phần triển khai tách dữ liệu mô phỏng, ưu tiên không gian đọc, hiển thị tiến độ và nguồn bài học, đồng thời yêu cầu đối soát khi việc bị gián đoạn. Kết quả kiểm thử Node được kiểm tra bằng số bài đạt và phiên bản mã. Giữ bước phê duyệt của người dùng với yêu cầu MCP và việc chạy mã dự án.

Đặc tả ban đầu đặt mục tiêu Docker Compose, PostgreSQL và pgvector. Bản cá nhân hiện dùng Node.js, SQLite, SSH và systemd để tận dụng VPS hiện có. Kiến thức phân nhóm theo dự án, loại và nguồn, truy xuất bằng từ khóa và vectơ từ cục bộ. Chưa có đồ thị quan hệ ngữ nghĩa nhiều tầng, huấn luyện lại mô hình, hoặc sao chép tự động mọi phiên riêng của nhà cung cấp. Không suy ra đã đạt mọi tiêu chí M2–M5 từ các ca mô phỏng.

Xem [hướng dẫn sử dụng](HUONG-DAN.vi.md) để ghép máy và kiểm tra bản sao.

