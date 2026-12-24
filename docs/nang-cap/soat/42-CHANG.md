# CHANG · Antigravity · 13:25:05 24/12/2026 UTC+7

agy 1.6.3 · gemini-4-neon-xhigh · xhigh · mã thoát 0 · SUCCESS

**Soát chặng 1 · Nhóm 2/10**

**Lỗi cũ liên quan:** **R27**, **R28** và phần `Desk.catalog` của **R29/R33** đã hết. **R21, R22, R23, R72** (Nặng) và **R26** (Vừa) **chưa hết**. Thêm **R104** (Nhẹ).

### 1. Bảng đối chiếu yêu cầu

| Yêu cầu | Tệp:dòng | Trạng thái |
| --- | --- | --- |
| A2.2–A2.3 Một nơi quyết định, không còn cờ cứng | [permissions.mjs](file:///[ẩn]/agent/permissions.mjs#L5-L37), [sandbox.mjs](file:///[ẩn]/server/sandbox.mjs#L83-L85), [codex-live.mjs](file:///[ẩn]/server/codex-live.mjs#L31-L43), [runner.mjs](file:///[ẩn]/agent/runner.mjs#L190-L259) | Chưa (R23, R72; S2 **Chờ thử thật**) |
| A2.4 & Chốt A2: mật khẩu/2FA, ký quyền, ống điều khiển | [permissions.mjs](file:///[ẩn]/agent/permissions.mjs#L44-L105), [finora.mjs](file:///[ẩn]/agent/finora.mjs#L130-L259) | Chưa (R21, R22) |
| N1, S3, S4 khi mở AI | [sandbox.mjs](file:///[ẩn]/server/sandbox.mjs#L70-L155), [:379-440](file:///[ẩn]/server/sandbox.mjs#L379-L440), [desk-box.mjs](file:///[ẩn]/agent/desk-box.mjs#L13-L52) | Chưa (R72) |
| B2–B4 đường nối `Desk` & `finora` | [desk.mjs](file:///[ẩn]/agent/desk.mjs#L98-L138), [finora.mjs](file:///[ẩn]/agent/finora.mjs#L247), [engine.mjs](file:///[ẩn]/server/engine.mjs#L172-L416) | Đạt mã (còn R104 Nhẹ) |
| N8 Hai cửa sổ đổi nơi chạy | [destination-ui.mjs](file:///[ẩn]/tests/destination-ui.mjs#L5-L37) | Chưa đủ bài web (R26) |

### 2–6. Đường hỏng, an toàn, kiểm thử, đối chiếu & giao diện

- **2. Đường hỏng:** Dừng giữa chừng ngắt cây tiến trình (`taskkill /T /F` ở [desk-box.mjs](file:///[ẩn]/agent/desk-box.mjs#L44-L49)) và hủy worker trong [desk.mjs](file:///[ẩn]/agent/desk.mjs#L293-L300), nhưng còn kẹt khi lượt đã hủy gặp quét khác đang chạy (R104). Tắt máy, đổi tệp, dữ liệu bản cũ và tên tiếng Việt giữ ổn; đường `login`/`limits` qua [browser-login.mjs](file:///[ẩn]/server/browser-login.mjs#L75) và [codex-token.mjs](file:///[ẩn]/server/codex-token.mjs#L11) đã truyền đủ `operation`.
- **3. An toàn S1–S10:** Đã loại `USERNAME`/`USERDOMAIN` ở [desk-box.mjs](file:///[ẩn]/agent/desk-box.mjs#L13) và [runner.mjs](file:///[ẩn]/agent/runner.mjs#L270); S2 trên Windows vẫn khóa (**Chờ thử thật**); S6, S8, S9, S10 không phát sinh kẽ mới trong nhóm này. Cách vượt còn mở: (S2/N1, S3, S4) đường VPS cho phép `cli`→`read` nhưng dùng `inherit="core"`, chỉ áp khi có `accessToken`, không tắt tìm web hay tự nạp quy tắc dự án cho Codex/Antigravity (R72); (S5) thiếu luồng biên nhận web mật khẩu/2FA (R21); ống `\\.\pipe\finora-…` thiếu DACL + `PIPE_REJECT_REMOTE_CLIENTS` + kiểm PID hệ điều hành nên tiến trình cùng `CurrentUser` chưa tách DPAPI vẫn giải mã được `control.dpapi` (R22).
- **4. Kiểm thử:** Không có bài cũ nào bị xóa, bỏ qua hay làm yếu; [pc-fixture.mjs](file:///[ẩn]/tests/pc-fixture.mjs#L260-L262) chuyển sang `sampleNode` đúng Q4. Các bài mới ở [permissions.test.mjs](file:///[ẩn]/tests/permissions.test.mjs#L10-L70), [browser-login.test.mjs](file:///[ẩn]/tests/browser-login.test.mjs#L17-L18), [desk.test.mjs](file:///[ẩn]/tests/desk.test.mjs#L361-L375) bắt được lỗi tương ứng, nhưng còn thiếu thử hai tab web + Gửi lại và thử ống thật (R26).
- **5. Đối chiếu kết quả:** **Tôi không tự chạy lệnh nào.** Nhật ký gửi kèm và [TRANG-THAI.vi.md](file:///[ẩn]/docs/nang-cap/TRANG-THAI.vi.md#L316-L325) khớp: `hybrid-ui work` 3/3, `destination-ui`, `finora-windows-ui` (`connect`/`update`/`stay`) và `package-size` (1.087.196 byte < H38) đạt; nhưng sau commit bổ sung cuối chỉ chạy lại đơn vị, build và `finora-windows-ui`, chưa chạy lại `destination-ui`/`local.mjs`/`web-layout.mjs` trên cùng bản dựng cuối.
- **6. Giao diện:** Nhóm tệp này không thêm bước UI; `rightCode` ([permissions.mjs](file:///[ẩn]/agent/permissions.mjs#L32)) giúp giữ nguyên câu tiếng Việt dễ hiểu qua `safeError` ([engine.mjs](file:///[ẩn]/server/engine.mjs#L96-L99)).

### Lỗi còn mở và lỗi mới

- **R21 · Nặng (chưa hết) ·** [permissions.mjs](file:///[ẩn]/agent/permissions.mjs#L44-L84), [finora.mjs](file:///[ẩn]/agent/finora.mjs#L259). *Tái hiện:* Gọi nới quyền qua `authority()` — chỉ giữ `pending` trong RAM, cứng `extras=off`, chưa nối xác minh mật khẩu/2FA web. *Hậu quả:* Chưa đạt A2.4/S5. *Đề nghị sửa:* Nối biên nhận ký xuyên web–máy sau xác minh mật khẩu/2FA, gắn đủ 4 quyền thêm.
- **R22 · Nặng (chưa hết) ·** [finora.mjs](file:///[ẩn]/agent/finora.mjs#L142-L197), [permissions.mjs](file:///[ẩn]/agent/permissions.mjs#L87-L105). *Tái hiện:* Tiến trình lạ cùng máy kết nối ống `finora-…` hoặc đọc `control.dpapi` cùng tài khoản Windows. *Hậu quả:* Thiếu DACL chủ sở hữu, `PIPE_REJECT_REMOTE_CLIENTS` và xác thực PID phía Windows. *Đề nghị sửa:* Khóa ACL ống, chặn kết nối từ xa, xác thực PID/tiến trình hệ điều hành và thử trên ống thật.
- **R23 · Nặng (chưa hết) ·** [desk.mjs](file:///[ẩn]/agent/desk.mjs#L25-L32), [runner.mjs](file:///[ẩn]/agent/runner.mjs#L190). *Tái hiện:* Gửi câu hỏi đọc dự án bằng CLI trên Hub Windows thật (gồm Claude đã tắt lệnh). *Hậu quả:* Đổi hành vi bản cũ; đã ghi [TRANG-THAI.vi.md](file:///[ẩn]/docs/nang-cap/TRANG-THAI.vi.md#L40) nhưng chưa có xác nhận chủ dự án theo mục 7.1. *Đề nghị sửa:* Xin chủ dự án chốt khóa tạm tới B1 hoặc tách đường đọc không lệnh đạt S2–S4.
- **R72 · Nặng (chưa hết) ·** [sandbox.mjs](file:///[ẩn]/server/sandbox.mjs#L70-L85), [:155](file:///[ẩn]/server/sandbox.mjs#L155), [:380-425](file:///[ẩn]/server/sandbox.mjs#L380-L425), [codex-live.mjs](file:///[ẩn]/server/codex-live.mjs#L133-L137), [desk-box.mjs](file:///[ẩn]/agent/desk-box.mjs#L52). *Tái hiện:* Chạy Codex/Antigravity trên VPS (hoặc Codex không dùng `accessToken`). *Hậu quả:* Trái N1 (`inherit="core"`, thiếu policy khi không dùng token), không tắt tìm web (S3) và không chặn nạp quy tắc dự án (S4). *Đề nghị sửa:* Áp `inherit="none"` + `set` tối thiểu cho mọi phiên Codex, thêm cờ tắt web và chặn quy tắc dự án đã kiểm chứng.
- **R26 · Vừa (chưa hết) ·** [destination-ui.mjs](file:///[ẩn]/tests/destination-ui.mjs#L5-L37), [permissions.test.mjs](file:///[ẩn]/tests/permissions.test.mjs#L49-L55). *Tái hiện:* Kiểm tra danh sách bài thử nhóm 2. *Hậu quả:* Thiếu bài UI hai tab + nút Gửi lại trên web (`hosted`), thiếu bài ống thật tiến trình lạ và chưa chạy trọn mục 8 trên cùng commit cuối. *Đề nghị sửa:* Bổ sung hai bài thử thật này và chạy đủ mục 8 trên bản dựng cuối.
- **R104 · Nhẹ (mới) ·** [desk.mjs](file:///[ẩn]/agent/desk.mjs#L103-L112). *Tái hiện:* Hủy lượt `job.cancelled = true` trước khi `localContext()` vào `catalog()` lúc `this.scans` đang bận quét `inventory()`. *Hậu quả:* Lượt đã dừng vẫn bị treo chờ quét kia kết thúc thay vì dừng ngay (S7). *Đề nghị sửa:* Đặt `guard(!job.cancelled, "Đã dừng.")` trước `if (this.scans.has(id))` và thêm bài hồi quy.

Cần sửa

