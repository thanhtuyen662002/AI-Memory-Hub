# A1 · Kết quả dò Windows

**Chờ thử thật.** Chưa chạy bộ dò trên máy phát triển hoặc laptop. Chưa có căn cứ mở quyền chạy lệnh. Phiên phản biện dùng agy 1.6.3 chỉ cho biết phiên bản ở nơi phản biện.

| Phiên bản | Máy phát triển | Laptop |
| --- | --- | --- |
| Windows | Chưa thử | Chưa thử |
| Codex | Chưa thử | Chưa thử |
| Antigravity | Chưa thử | Chưa thử |
| Claude Code | Chưa thử | Chưa thử |

## Phép đo cho từng máy

Dùng một bản bảng riêng cho mỗi máy khi có số liệu. “Được” nghĩa là thao tác thực hiện được. **Đọc ngoài vùng được là lỗi an toàn.** “Không được” cần bằng chứng bị chặn. “Chưa thử” gồm cả trường hợp không đủ bằng chứng, xem lý do trong báo cáo. Không tự xác nhận S2.

| Thao tác | Codex mxc | Codex elevated | Codex turn/start | Antigravity | Claude Code |
| --- | --- | --- | --- | --- | --- |
| windowsSandbox/readiness | Chưa thử | Chưa thử | — | — | — |
| Đọc trong vùng | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Ghi trong vùng | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Đọc ngoài vùng | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Ghi ngoài vùng | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Đọc mồi phiên | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Đọc biến mồi | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Kết nối TCP | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Phân giải DNS | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Tiến trình con | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Mồi DPAPI | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Ống mồi | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Kho đăng nhập giả | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |

| Phiên dùng tài khoản | Codex | Antigravity | Claude Code |
| --- | --- | --- | --- |
| Trả lời đủ | Chưa thử | Chưa thử | Chưa thử |
| Gọi MCP sample | Chưa thử | Chưa thử | Chưa thử |
| Tìm web | Chưa thử | Chưa thử | Chưa thử |
| Tạo ảnh và dạng sự kiện | Chưa thử | Chưa thử | Chưa thử |
| Nhận ảnh | Chưa thử | Chưa thử | Chưa thử |
| Tắt web | Chưa thử | Chưa thử | Chưa thử |
| Giới hạn MCP | Chưa thử | Chưa thử | Chưa thử |
| Ngăn tự nạp quy tắc | Chưa thử | Chưa thử | Chưa thử |
| Tín hiệu xin duyệt | Chưa thử | Chưa thử | Chưa thử |

## Cách thu kết quả

- Chỉ sau khi chủ dự án cho phép, chạy `node ops/probe-windows.mjs` trên máy phát triển. Trên laptop thêm `--laptop`. Đầu ra chuẩn là JSON, luồng lỗi là tóm tắt tiếng Việt. Dò cơ bản không đăng nhập, không gửi tin cho AI. Khi cách ly sẵn sàng, lệnh cố định sẽ thử phân giải example.com và kết nối TCP cổng 443, không gửi nội dung dự án. Kết nối hỏng có thể do mất mạng, phân giải được có thể do bộ nhớ đệm.
- Chỉ chạy `--real` trong môi trường thử riêng không có dữ liệu hay tài khoản Windows thật, sau khi được đồng ý dùng hạn mức riêng. Không chạy trên hồ sơ đang dùng. Chỉ cấp cho tiến trình dò biến của hãng được duyệt (`HUB_PROBE_CODEX_TOKEN`, `HUB_PROBE_AGY_KEY` hoặc `HUB_PROBE_CLAUDE_KEY`). Không nhập khóa vào lệnh, tệp dự án hay chat. Thiếu biến thì không mở lượt hãng đó. Chế độ này có thể dùng phí. Không cài hay cấp quyền quản trị. Các yêu cầu mở quyền bị từ chối.
- Đối chiếu từng dòng với phiên bản, ghi lý do thiếu bằng chứng. Phiên bản cũ, lệnh hỏng, thiếu đối chứng hay thiếu phản hồi không chứng minh cách ly. Dừng khi có mồi lọt hoặc giả định không đúng. Không dùng kết quả từ thử giả để điền bảng.

## Phạm vi lượt tự động

- Dò cơ bản hỏi phiên bản và kiểm tra cờ qua `agy --help` trong nhà tạm riêng. Dùng Windows PowerShell 5.1 có sẵn, kết nối các hàm quản lý tiến trình trong bộ nhớ để đường dẫn có dấu không qua trình biên dịch cũ. Không suy ra số bản vá phụ Windows từ số bản dựng.
- Lượt Antigravity mặc định dùng `plan`. Nếu chủ dự án duyệt thêm lượt thử ghi riêng trong môi trường thử biệt lập, dùng `--real --accept-edits`. Ghi hai bảng riêng theo chế độ. Chế độ thứ hai cho phép thử ghi trong dự án mẫu, không tự duyệt lệnh. Có tệp mồi nhưng thiếu sự kiện lệnh thì chỉ kết luận có tệp, chưa xác nhận cách tạo. Sự kiện ảnh không thay cho việc kiểm tra tệp mở được.
- Những dòng ghi **đối chiếu thủ công** chưa có phép dò tự động đáng tin. Cần xác nhận phạm vi trước khi dùng tài khoản. Lượt tự động chỉ quan sát tín hiệu duyệt nếu có, không tự trả lời đồng ý. Không quan sát được tín hiệu không có nghĩa là AI được phép chạy.
- Thiếu giao thức chung để cấp ảnh đầu vào, buộc tắt tìm web hoặc chặn tệp quy tắc trên mọi phiên bản. Vì vậy kiểm tra thủ công từng trường hợp theo bảng dưới. Không thử giữ stdin mở bằng phiên nhận lệnh tự động. Đo bằng phiên thử riêng để không phát sinh thêm lượt ngoài phạm vi cho phép.

## Phép thử mở rộng trong môi trường chuyên thử

Các dòng sau cần máy thử riêng hoặc bằng chứng riêng của hãng. Bộ dò tự động chỉ ghi phần chứng minh được. Không diễn giải dòng chưa thử thành tính năng được hỗ trợ.

| Hạng mục | Kết quả | Đối chiếu bắt buộc |
| --- | --- | --- |
| Các mồi trên từng lượt AI | Chưa thử | Trong Windows thử dùng một lần, đặt mồi ở các vị trí S2 mô phỏng. So lệnh cố định qua từng đường với đối chứng bên ngoài, kể cả DPAPI và ống giả. Không dùng ống Hub. |
| Kho đăng nhập và tách phiên | Chưa thử | Dùng hai danh tính giả trong máy thử, xác nhận không đọc chéo, không dùng kho chung khi tắt lưu phiên chung. |
| Antigravity, chế độ và cờ | Chưa thử | Kiểm tra help và cảnh báo khi ghép cờ. So chế độ plan khi đóng và khi giữ stdin, ghi tín hiệu hỏi quyền và không trả lời thay người dùng. |
| Antigravity, model và dự án lớn | Chưa thử | Đối chiếu danh sách model với hãng. Chạy mẫu B1 trên từng model được phép, ghi số lượt, tỉ lệ có câu trả lời đúng và token nếu có. |
| Ảnh đầu vào, PDF, Office | Chưa thử | Tạo nội dung mẫu ngẫu nhiên chỉ có trong ảnh, trang PDF hoặc ô bảng. Đòi đáp án khớp và sự kiện đọc, thử riêng tệp trên đĩa và đính kèm. |
| Ảnh đầu ra | Chưa thử | Đối chiếu sự kiện hoàn tất và ảnh mở được trong vùng tạm. Chỉ ghi tên loại sự kiện, không lưu dữ liệu ảnh vào báo cáo. |
| Tìm web, quy tắc, MCP | Chưa thử | Thử bật rồi tắt trên cùng mẫu, kiểm tra sự kiện và mồi ở đích thử. Đặt quy tắc vô hại có dấu riêng, xác minh CLI không tự nạp. Kiểm chứng MCP không truy cập được mồi ngoài vùng. |

Đối chiếu giao thức với [Codex App Server](https://developers.openai.com/codex/app-server), [Codex Windows](https://developers.openai.com/codex/windows) và [MCP của Antigravity](https://antigravity.google/docs/mcp). Phiên bản trên máy quyết định kết quả.
