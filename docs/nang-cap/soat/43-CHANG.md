# CHANG · Antigravity · 13:29:24 24/12/2026 UTC+7

agy 1.6.3 · gemini-4-neon-xhigh · xhigh · mã thoát 0 · SUCCESS

**Lỗi cũ (nhóm 3/10):** R24–R25, R27–R34, R36, R40–R42 đã hết từ trước. **Đã hết lượt này:** **R35** ([brief.mjs](file:///[ẩn]/server/brief.mjs#L13)), **R43** ([document-worker.mjs](file:///[ẩn]/agent/document-worker.mjs#L164-L166)), **R75** ([project-reader.mjs](file:///[ẩn]/agent/project-reader.mjs#L32-L65)), **R76** ([project-reader.mjs](file:///[ẩn]/agent/project-reader.mjs#L81-L101)). **Chưa hết:** **R37** (Nặng), **R38–R39** (Vừa), **R70–R72** (Nặng), **R73–R74** (Vừa). **Mới:** **R114** (Vừa).

**1. Đối chiếu yêu cầu**
| Yêu cầu | Tệp:dòng | Đạt / Chưa |
| --- | --- | --- |
| B2 Danh mục 20.000 tệp/500 MB, tệp ẩn, đồng bộ | [catalog.mjs](file:///[ẩn]/agent/catalog.mjs#L37-L137), [files.mjs](file:///[ẩn]/server/files.mjs#L23-L33), [file-rules.ts](file:///[ẩn]/src/file-rules.ts#L7-L15) | Chưa (R114); PC/Word/C1 **Chờ thử thật** |
| B3 Ảnh, PDF, Office, CSV ≤20 MB | [document.mjs](file:///[ẩn]/agent/document.mjs#L8-L45), [document-worker.mjs](file:///[ẩn]/agent/document-worker.mjs#L155-L208) | Chưa (R37–R39); AI thật **Chờ thử thật** |
| B1 Đọc/tìm theo phần, MCP stdio, `git log`, nút bật | [project-reader.mjs](file:///[ẩn]/agent/project-reader.mjs#L9-L102), [catalog-job.mjs](file:///[ẩn]/agent/catalog-job.mjs#L41-L42), [settings-files.tsx](file:///[ẩn]/src/settings-files.tsx#L35-L46) | Chưa (R70–R74); lệnh thật **Chờ thử thật** |
| A2 UI quyền & đổi đích | [settings-files.tsx](file:///[ẩn]/src/settings-files.tsx#L35-L49), [:217](file:///[ẩn]/src/settings-files.tsx#L217) | Đạt phần đổi đích; còn R73 (B1) |

**2. Đường hỏng:** Dừng giữa chừng, tắt máy, hai lượt cùng lúc, phục hồi SQLite, tiếng Việt NFD (R75) và PDF có ảnh JPEG (R43) đã ổn. Còn sập khi tệp đổi lúc `find()` đọc (R71) và hỏng với PDF `/ObjStm`/`/ToUnicode` thực tế (R37).

**3. An toàn S1–S10:** Windows khóa lệnh (**Chờ thử thật**); S9 đạt. Đường vượt còn mở: **(S4/bộ lọc)** tạo `Dockerfile.dev/run.bat` vượt `readable` vào đồng bộ (R114); **(S2/N1, S3, S4)** nhánh `cli` trên VPS vẫn dùng `inherit="core"`, chưa tắt tìm web/nạp quy tắc dự án (R72); **(S8)** chưa `clean(a.prompt)` trước `selectedExcerpts` (R71) và chưa lọc metadata JPG/WebP/GIF (R38).

**4. Kiểm thử:** Không xóa, bỏ qua hay làm yếu bài cũ. Các hồi quy R35, R43, R75, R76 bắt đúng lỗi; còn thiếu phủ ở R39, R74 và ca R114.

**5. Đối chiếu kết quả:** **Tôi không tự chạy lệnh nào.** Nhật ký gửi kèm đạt `project-reader.test.mjs` (6/6), `tsc`, Vite, `enterprise`; đối chiếu [TRANG-THAI.vi.md](file:///[ẩn]/docs/nang-cap/TRANG-THAI.vi.md#L305-L320) xác nhận 679/679 bài đơn vị (1 bỏ qua E5 cũ), `local.mjs`, `web-layout.mjs` 16/16, `document-ui.mjs`, `catalog-size.mjs` (14,15s/0,49s) và gói 1,09 MB (mục 9 khai báo đủ `yauzl`/`pend`). Thử AI/PC/Word thật vẫn **Chờ thử thật**.

**6. Giao diện:** [settings-sync.tsx](file:///[ẩn]/src/settings-sync.tsx#L97-L115) và [:383](file:///[ẩn]/src/settings-sync.tsx#L383) ít bước, chữ dễ hiểu. [settings-files.tsx](file:///[ẩn]/src/settings-files.tsx#L40-L41) vẫn lặp ý `hint` và đặt nút mờ cố định gây khó hiểu (R73).

**Lỗi còn mở và lỗi mới**
- **R37 · Nặng (chưa hết) ·** [document-worker.mjs](file:///[ẩn]/agent/document-worker.mjs#L159-L200). *Tái hiện:* Mở PDF có `/ObjStm` hoặc font `/ToUnicode` không BOM `FEFF`. *Hậu quả:* Không đọc được đa số PDF tiếng Việt thật. *Sửa:* Hỗ trợ `/ObjStm` và `/ToUnicode` (hoặc bộ giải mã dưới trần H38, khai báo mục 9).
- **R38 · Vừa (chưa hết) ·** [document.mjs](file:///[ẩn]/agent/document.mjs#L33-L45), [catalog-job.mjs](file:///[ẩn]/agent/catalog-job.mjs#L69). *Tái hiện:* Gọi `visual()` với JPG/WebP/GIF hoặc hãng không nhận ảnh. *Hậu quả:* Thiếu lọc metadata 3 định dạng ảnh và chưa gợi ý AI khác theo hãng. *Sửa:* Lọc metadata JPG/WebP/GIF và nối kiểm tra theo hãng (giữ khóa thật tới khi A1 đạt).
- **R39 · Vừa (chưa hết) ·** [document.test.mjs](file:///[ẩn]/tests/document.test.mjs#L41-L50), [:132](file:///[ẩn]/tests/document.test.mjs#L132). *Tái hiện:* Thiếu kiểm lý do từng ca, PPTX macro dùng khung DOCX, dòng 132 gộp regex lý do; thiếu bài hết giờ, tràn RAM, tệp khóa trong `localContext`, ô trống XLSX, JPEG `0xFF 0xFF`. *Hậu quả:* Bỏ lọt lỗi tài nguyên/lý do. *Sửa:* Tách kiểm lý do chặt và bổ sung đủ ca đường hỏng.
- **R70 · Nặng (chưa hết) ·** [project-reader.mjs](file:///[ẩn]/agent/project-reader.mjs#L9-L102). *Tái hiện:* Chạy phòng thật; `projectReader`/`readStatus`/`readerRequest` không có caller ngoài bài thử. *Hậu quả:* Chưa có vận chuyển MCP stdio cho đường đọc không lệnh và `git log` cách ly sạch. *Sửa:* Nối vận chuyển MCP stdio và `readStatus` vào luồng chạy; giữ khóa `git log` tới khi S2 đạt.
- **R71 · Nặng (chưa hết) ·** [room.mjs](file:///[ẩn]/server/room.mjs#L134), [project-reader.mjs](file:///[ẩn]/agent/project-reader.mjs#L32), [catalog-job.mjs](file:///[ẩn]/agent/catalog-job.mjs#L42). *Tái hiện:* Tin nhắn chứa chuỗi nghi khóa; tệp đổi giữa `find()`; `exact + related >= 23000`. *Hậu quả:* Tắt sạch `selectedExcerpts`, sập `find()`, vứt toàn bộ `related`. *Sửa:* `clean(a.prompt)` trước khi tìm, bọc `try/catch` trong `find()`, cắt `related` theo chỗ trống còn lại.
- **R72 · Nặng (chưa hết · liên đới nhóm 2) ·** [sandbox.mjs](file:///[ẩn]/server/sandbox.mjs#L67-L81), [desk-box.mjs](file:///[ẩn]/agent/desk-box.mjs#L52), [codex-live.mjs](file:///[ẩn]/server/codex-live.mjs#L128-L132). *Tái hiện:* Chạy Codex/Antigravity đường `cli` trên VPS. *Hậu quả:* Còn `inherit="core"` (vi phạm N1), chưa tắt tìm web (S3) và nạp quy tắc dự án (S4). *Sửa:* Đặt `inherit="none"` + biến tối thiểu, tắt web và chặn nạp quy tắc/kỹ năng dự án.
- **R73 · Vừa (chưa hết) ·** [settings-files.tsx](file:///[ẩn]/src/settings-files.tsx#L35-L46). *Tái hiện:* Mở Cài đặt → Dự án & tệp. *Hậu quả:* `<p>` lặp ý `hint`, nút **Bật chạy lệnh an toàn** luôn `disabled`, chưa nối trạng thái cách ly/nhánh từ chối. *Sửa:* Nối `readStatus`, bỏ câu lặp, chỉ hiện nút khi thiết lập được với giải thích 2 câu.
- **R74 · Vừa (chưa hết) ·** [project-reader.test.mjs](file:///[ẩn]/tests/project-reader.test.mjs#L1-L66). *Tái hiện:* Thiếu bài đường nối `catalog-job`/`room`, R72 và UI R73. *Hậu quả:* Hồi quy đường nối B1 chưa được bảo vệ. *Sửa:* Bổ sung bài tích hợp cho `catalog-job`, R72 và giao diện R73.
- **R114 · Vừa (mới) ·** [files.mjs](file:///[ẩn]/server/files.mjs#L33), [file-rules.ts](file:///[ẩn]/src/file-rules.ts#L15). *Tái hiện:* Đặt tệp thực thi văn bản trong thư mục `Dockerfile.dev/run.bat` (hoặc `.cmd`/`.vbs`) rồi gọi `pathIssue()`. *Hậu quả:* `Dockerfile(?:\..+)?` khớp qua dấu `/` nên mọi tệp nằm dưới thư mục `Dockerfile.*` vượt bộ lọc cả server lẫn giao diện và đồng bộ lên VPS/máy khác. *Sửa:* Đổi thành `Dockerfile(?:\.[^/]+)?` (kiểm trên tên tệp cuối) ở cả hai tệp và thêm bài hồi quy.

Cần sửa

