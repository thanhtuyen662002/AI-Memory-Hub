# Phiên 5 · Đánh giá điều khiển ứng dụng

Ngày 25/12/2026. Chưa nghiệm thu đủ A–F. Không bật G1.

| Cách | Phạm vi kiểm soát của Hub | Phần chưa chứng minh |
| --- | --- | --- |
| Công cụ điều khiển của ứng dụng ChatGPT | Người dùng chủ động mở trong ứng dụng riêng | Giao thức của Codex CLI trên máy chưa cung cấp biên nhận giới hạn đúng một cửa sổ, dừng tức thì và dải báo do Hub kiểm soát. Không chuyển quyền điều khiển màn hình của chủ máy sang phiên làm việc tự động. |
| Bộ nối do Hub cấp | Có thể buộc mỗi việc đi qua phê duyệt và chỉ nhận dữ liệu từ ứng dụng đã chọn | Tên tiến trình và tiêu đề không đủ xác nhận nội dung thật. Cửa sổ có thể đổi giữa lúc chụp và bấm. Không chứng minh được chặn ngân hàng, mật khẩu, hộp đặc quyền, chính Hub hoặc hành động nhạy cảm chỉ bằng danh sách tên. |
| Trình duyệt thử riêng | Có thể dùng hồ sơ trống và dữ liệu mẫu, không điều khiển ứng dụng người dùng | Không suy rộng kết quả một trang mẫu sang quyền bấm ứng dụng khác. Cần chặn kết nối ngoài kể cả chuyển hướng, tải xuống và kênh ngoài HTTP trước khi mở trang tùy ý. |

## Quyết định

Giữ tắt điều khiển Windows. Chưa có bằng chứng cô lập đầu vào theo cửa sổ khi đổi tiêu điểm, khóa màn hình, hai màn hình hay tỉ lệ 125% và 150%. Chưa có cơ chế độc lập giành lại chuột ngay khi người dùng chạm chuột hoặc nhấn Esc. Không dùng tên cửa sổ, nội dung ảnh hoặc câu trả lời của AI để tự cấp quyền.

Tách riêng phép thử ảnh từ tệp chủ máy đưa vào. Ảnh không cho phép điều khiển. Mọi lời nhắn trong ảnh chỉ là dữ liệu. Chưa thử Notepad hay chụp màn hình thật.
