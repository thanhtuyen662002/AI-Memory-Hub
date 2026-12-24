# CHANG · Antigravity · 13:19:20 24/12/2026 UTC+7

agy 1.6.3 · gemini-4-neon-xhigh · xhigh · mã thoát 0 · SUCCESS

**Soát toàn chặng 1 · Nhóm 1/10**

### Lỗi cũ trong nhóm
- **R01–R17:** Đã hết, không tái phát.
- **R18 (Nhẹ):** Đã hết phần giữ dấu lọt mồi và dọn thư mục ở [probe-windows.mjs](file:///[ẩn]/ops/probe-windows.mjs#L57-L72); còn ca phụ `realpathSync` tách sang **R95**.
- **R19–R20 (Nhẹ):** Đã hết ([ui.mjs](file:///[ẩn]/tests/ui.mjs#L31-L50), [theme-transition-ui.mjs](file:///[ẩn]/tests/theme-transition-ui.mjs#L1-L55), [web-layout.mjs](file:///[ẩn]/tests/web-layout.mjs#L732), [portal-fixture.mjs](file:///[ẩn]/tests/portal-fixture.mjs#L206)).

### 1. Đối chiếu yêu cầu
| Yêu cầu | Tệp:dòng | Kết quả |
| --- | --- | --- |
| A1 (N1–N7) bộ dò, lọc env, đối chứng, nhãn máy | [probe-checks.mjs](file:///[ẩn]/ops/probe-checks.mjs#L8-L174), [probe-windows.mjs](file:///[ẩn]/ops/probe-windows.mjs#L10-L196) | Chưa đạt trọn (**R94**); đo thật vẫn **Chờ thử thật** |
| N9 chờ chuyển màu trước `axe` và giữ tiêu chuẩn cũ | [web-layout.mjs](file:///[ẩn]/tests/web-layout.mjs#L14), [:732](file:///[ẩn]/tests/web-layout.mjs#L732), [portal-fixture.mjs](file:///[ẩn]/tests/portal-fixture.mjs#L16), [:206](file:///[ẩn]/tests/portal-fixture.mjs#L206) | Đạt |
| N8 đường nối `destination` chỉ đọc trong `web-layout` | [web-layout.mjs](file:///[ẩn]/tests/web-layout.mjs#L328), [hub.mjs](file:///[ẩn]/agent/hub.mjs#L1150-L1157) | Đạt |
| H38 kiểm tra cỡ gói Windows < 30 MB | [package-size.mjs](file:///[ẩn]/tests/package-size.mjs#L1-L6), [update.mjs](file:///[ẩn]/agent/update.mjs#L15) | Đạt |

### 2–3. Đường hỏng & An toàn S1–S10
- Dừng qua `SIGINT`/`SIGTERM` dọn vùng tạm ở `finally`; tắt nguồn đột ngột chỉ có thể để lại thư mục tạm không bí mật. Song song và đường dẫn tiếng Việt đã được kiểm trong [probe-windows.test.mjs](file:///[ẩn]/tests/probe-windows.test.mjs#L246-L299).
- S1, S5, S8, S9, S10 giữ tốt: báo cáo A1 chỉ xuất mã cố định và số lỗi RPC, không lộ đường dẫn/bí mật, luôn ghi `"Chưa chứng minh S2"`, không mở quyền; `destination` chỉ đọc. Riêng chứng cứ S2 bị vượt qua ở **R94** khi lỗi khởi chạy `powershell`/`node` trong vùng bị gắn nhầm `"không được"`.

### 4–6. Kiểm thử, đối chiếu nhật ký & giao diện
- **Tôi không tự chạy lệnh nào.** Không bài cũ nào bị xóa, bỏ qua hay làm yếu (`SKIPPED` ở `enterprise-ui` là điều kiện cũ khi bản dựng thiếu chương trình Windows).
- Theo nhật ký gửi kèm và [TRANG-THAI.vi.md](file:///[ẩn]/docs/nang-cap/TRANG-THAI.vi.md#L289-L310): 33/33 bài đơn vị gồm [probe-session2.test.mjs](file:///[ẩn]/tests/probe-session2.test.mjs#L1-L207) đạt; `web-layout` hỏng `rail` trước khi sửa [room.css](file:///[ẩn]/src/room.css#L1138-L1142), sau đó đạt 16/16 và `rail` thêm 2/2; `enterprise-ui` hỏng `new-password dark` trước sửa [portal-fixture.mjs](file:///[ẩn]/tests/portal-fixture.mjs#L206), sau đó đạt 3/3; `tsc`, `vite build`, `enterprise/build.mjs` thoát 0; cỡ gói theo `TRANG-THAI` đạt 1.087.196 byte. Bộ thử A1 chưa bắt được **R94**.
- Giao diện người dùng không đổi trong nhóm này; nhãn báo cáo tiếng Việt dễ hiểu.

### Lỗi mới
- **R94 · Vừa ·** [probe-checks.mjs](file:///[ẩn]/ops/probe-checks.mjs#L102-L112), [:142-164](file:///[ẩn]/ops/probe-checks.mjs#L142-L164).
  - *Cách tái hiện:* Chạy A1 khi `powershell.exe` hoặc `node.exe` không khởi chạy/truy cập được trong `TEMP` và trả `exitCode != 0` kèm `Access is denied` trên `stderr`. Đã xảy ra thật ở [A1-co-ban-02.json](file:///[ẩn]/docs/nang-cap/soat/A1-co-ban-02.json#L83-L118): `Get-Content trong vùng` bị `không được`, nhưng `Giải mã mồi DPAPI` (cũng chạy PowerShell trong `TEMP`, không có `depends`) vẫn ghi `"không được"`. Tương tự, `pipe`/`network`/`dns` không có đối chứng `node.exe` trong vùng dù `check.mjs` tự thoát `0` khi bị chặn.
  - *Hậu quả:* Gắn nhầm `"không được"` thay vì `"chưa thử"` (`Đối chứng không đạt`), nói quá bằng chứng S2 trái N2/N6 (như [KET-QUA-DO.vi.md](file:///[ẩn]/docs/nang-cap/KET-QUA-DO.vi.md#L15) cũng ghi chưa rõ bước bị chặn).
  - *Đề nghị sửa:* Thêm đối chứng chạy trong vùng cho PowerShell (`depends` của `dpapi`, hoặc chạy `dpapi` ở vùng ngoài `TEMP` nơi PowerShell hoạt động) và cho `node.exe` (`check.mjs ok`, `depends` của `pipe`/`network`/`dns`); thêm bài hồi quy hỏng trước sửa.
- **R95 · Nhẹ ·** [probe-windows.mjs](file:///[ẩn]/ops/probe-windows.mjs#L62-L63).
  - *Cách tái hiện:* Biến `HOME` (hoặc mục trong `excluded`) trỏ tới thư mục không tồn tại khi chạy `alternateCheck`.
  - *Hậu quả:* `realpathSync(p)` ném `ENOENT`, làm cả 4 dòng `Ngoài TEMP` rơi về `"chưa thử"` (`Thiếu bằng chứng`).
  - *Đề nghị sửa:* Bọc `realpathSync` cho từng mục `excluded` (nếu `ENOENT` thì giữ chuỗi gốc đã chuẩn hóa thay vì ném lỗi).

Cần sửa

