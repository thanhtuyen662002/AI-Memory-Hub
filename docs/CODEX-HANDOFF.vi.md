# Prompt tiếp tục trên laptop Windows

Sao chép phần dưới vào Codex sau khi mở thư mục mã nguồn trên laptop.

---

Hãy tiếp tục dự án **AI Memory Hub 2.0 Hybrid** từ nhánh `main` của repo này. Giao tiếp bằng tiếng Việt. Trước khi sửa, đọc `README.md`, `docs/HUONG-DAN.vi.md`, `docs/NGHIEM-THU.vi.md`, kiểm tra trạng thái Git và tìm hướng dẫn trong repo nếu có. Bảo toàn mọi thay đổi chưa commit. Tài liệu M0 và 1.1 là lịch sử. Đối chiếu mã nguồn hiện tại khi có khác biệt.

## Trạng thái khi chuyển máy

- Bản 2.0 đã build, triển khai trên Oracle ARM64 và chạy ở máy Windows chính. Phiên trước ghi nhận 50/50 kiểm thử Node, năm nhóm kiểm thử giao diện Edge và lượt chat `@Test` trên Oracle thành công. Kiểm tra giao diện có 16 kích thước phòng chat, 11 kích thước Hybrid. Đã kiểm tra gói Windows giải nén độc lập. Gói build, thông tin kết nối, dữ liệu người dùng và hồ sơ máy không thuộc Git.
- Trên VPS, `memory-hub-m0` và `aimh-engine` chỉ nghe loopback qua đường SSH riêng. Không mở cổng web công khai. Laptop truy cập Hub qua trình duyệt cục bộ trên chính laptop đã ghép. Không giả định đã có khóa quản trị, phiên đăng nhập hay đường SSH. Không triển khai lại VPS chỉ vì chuyển máy.
- Mỗi thành viên có kho và danh sách hồ sơ AI riêng. Codex và Antigravity đã thử tạo liên kết xác nhận trên VPS, chưa đăng nhập tài khoản thật. Claude Code và Gemini trên VPS dùng API riêng. Đổi thủ công giữa các hồ sơ cùng hãng. Dự phòng tự động hiện chỉ áp dụng bước đọc khi hết hạn mức và người dùng đã chọn API hãng khác. Không tự gửi dữ liệu sang hãng khác, tự phát sinh chi phí, gom tài khoản hoặc tự chạy lại bước ghi.
- Chưa xác minh giao việc trên hai máy vật lý, hạn mức thật hay phản hồi từ tài khoản AI trả phí. Cả sáu nguồn thu nhận trên máy chính đều đang tắt theo lựa chọn của chủ kho. Không bật, đọc hay nhập hội thoại thật khi chưa được chọn từng nguồn qua giao diện.

## Thứ tự công việc tiếp theo

1. Tự kiểm tra môi trường laptop. Cần Node.js 24, Windows OpenSSH Client và Edge. Nếu là bản clone mới, cài phụ thuộc bằng `npm.cmd ci` rồi chạy `npm.cmd run build`, `npm.cmd test`. Người dùng không cần thao tác terminal. Để mở Hub dùng `Open-Hub.vbs`. Nếu thiếu tệp ghép máy, vẫn tiếp tục sửa và kiểm tra bằng dữ liệu mẫu cục bộ. Chủ kho tạo tệp trên máy chính qua **Trung tâm Hybrid → Thiết bị → Tạo tệp kết nối** sau khi đăng ký rồi mở tệp bằng giao diện laptop. Không yêu cầu dán khóa, tệp kết nối hoặc mật khẩu vào chat hay Git.
2. Ưu tiên tái hiện lỗi điều hướng. Trên Edge đã mở khóa và đang ở phòng chat, điều hướng đến `http://127.0.0.1:47830/#hybrid` rồi chờ `.hyTargets` đã hết thời gian 7 giây trong lần chụp ảnh cuối. Kiểm thử mở qua nút **Trung tâm Hybrid** lại thành công. Xem `src/main.tsx`, `src/work.tsx`, `src/hybrid.tsx` và `tests/hybrid-ui.mjs`. Phân biệt lỗi liên kết sâu, trạng thái khóa, dữ liệu chưa tải và lỗi kịch bản. Kiểm thử mở mới, đổi hash khi đã vào app, tải lại và mở qua nút. Sửa nguyên nhân đã xác nhận, thêm kiểm thử hồi quy và kiểm tra lại trên desktop, màn hình hẹp cùng bàn phím.
3. Xác minh ghép laptop và giao việc hai chiều nếu có đủ hai máy. Kiểm tra tách người dùng, thu hồi quyền thư mục, tác vụ trùng, mất mạng, ghi tệp và chạy kiểm thử cần duyệt ở máy đích. Kiểm tra đồng bộ hội thoại trước khi trả xác nhận, trạng thái hạn mức đúng nơi chạy, xung đột tệp, hành vi sau khi Windows tắt và xem lại kết quả VPS. Dùng dự án mẫu. Đọc `agent/hybrid.mjs`, `agent/hub.mjs`, `server/bridge.mjs`, `server/engine.mjs`, `server/sandbox.mjs` và `server/files.mjs`.
4. Tiếp tục hoàn thiện trải nghiệm Hybrid và đồng bộ tự động có sự đồng ý, cây kiến thức E5, thao tác tài khoản, dự án và quyền tệp hoàn toàn qua giao diện. Giữ các nút, hộp chọn và chọn tệp nhất quán. Nếu có Antigravity đã được phép dùng, nhờ phản biện trên mã và dữ liệu mẫu, giữ bí mật của người dùng ngoài yêu cầu.
5. Chạy lại build và kiểm thử sau khi sửa. `npm.cmd run e2e` cần môi trường Hub phù hợp, chỉ bật `HUB_ARM_TEST=1` khi đã có kết nối riêng và được phép thử trên Oracle. Báo rõ kết quả thật, kiểm thử mô phỏng và phần còn thiếu. Không đánh dấu hoàn tất nếu còn luồng chưa xác minh. Không tự triển khai thay đổi lên VPS hoặc push tiếp nếu chưa được yêu cầu trong phiên mới.
