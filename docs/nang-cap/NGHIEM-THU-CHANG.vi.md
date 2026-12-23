# Nghiệm thu chặng 1 · Phiên 1

23/12/2026 · Claude Code · nhánh `nang-cap`, `6029c87..d066aab`

## Kết luận: chưa đạt, làm tiếp phiên 2

- Xong 0 trên 12 việc. A1 có mã nhưng cần sửa. A2, B1 tới B4 và C1 tới C6 chưa bắt đầu.
- Chưa có tính năng mới nào cho chủ dự án, nên không gộp vào `main`, không triển khai và không cài bản mới.
- Dừng khi thấy mồi lọt là đúng quy tắc. Nhưng nguyên nhân là một mặc định của Codex mà Hub tắt được, không phải lỗ thủng của MXC. **Không cần dừng cả chặng vì nó.** Xem N1.
- Phần làm tốt, giữ nguyên: sáu hạn chế bổ sung H34–H39 và phần làm rõ kế hoạch, bản soát nguyên văn, dừng cả cây tiến trình, báo cáo không lộ thông tin riêng, không tự nhận là đạt.

## Đã kiểm tra

| Phép thử trên bản sao sạch ở `d066aab` | Kết quả |
| --- | --- |
| `npx tsc --noEmit`, `npx vite build`, `node enterprise/build.mjs` | Đạt |
| `node --test tests/*.test.mjs` | 546 đạt, 0 lỗi, 1 bỏ qua (E5, như cũ) |
| Khác biệt ở `src`, `agent`, `server`, `enterprise` so với bản đang phát hành | Không có |
| Các bộ thử giao diện | Chạy song song: 16 trên 20 lượt đạt. Bốn lượt hỏng là `account`, `panes`, `crew` và nhóm `files` của `web-layout`, đều ở phép đo tương phản. Xem N9 |
| Tìm email, tên máy, đường dẫn riêng trong phần mới | Không có |
| Dựng lại lỗi của bộ dò bằng chương trình giả | N1 tới N6 ở dưới |

Không chạy Codex, Antigravity hay Claude Code thật, không chạy lại bộ dò trên máy. Phần nói về cách Codex hoạt động lấy từ mã nguồn công khai của `openai/codex`, nhánh chính, đọc ngày 23/12/2026. Bản cài trên máy có thể khác nên vẫn phải đo lại.

## Lỗi phải sửa

### N1 · Nặng · Kết luận sai về biến môi trường, làm dừng cả chặng

- Trong mã nguồn Codex, `command/exec` dựng môi trường của lệnh từ `shell_environment_policy`. Mặc định là `inherit = "all"` và `ignore_default_excludes = true`, tức truyền **mọi** biến của tiến trình cha, kể cả tên có KEY, SECRET, TOKEN (`codex-rs/protocol/src/config_types.rs`, `shell_environment.rs`). Danh sách biến Codex luôn chặn không có `CODEX_ACCESS_TOKEN`.
- MXC cách ly tệp, tiến trình và mạng. Nó không lọc biến môi trường. Mồi đi qua là đúng như mã viết.
- `command/exec` có trường `env`, đặt một tên thành `null` thì biến đó bị gỡ (`codex-rs/app-server-protocol/src/protocol/v2/command_exec.rs`).

**Sửa.** Khởi động app-server với `shell_environment_policy.inherit = "none"` và `set` chỉ gồm các biến tối thiểu (`SystemRoot`, `PATH`, `PATHEXT`, `TEMP`, `TMP` trong vùng). Dò hai lượt: không lọc làm đối chứng, có lọc phải không thấy mồi. Đặt mồi ở cả một tên thường và `CODEX_ACCESS_TOKEN` giả. Ghi quy tắc này vào A2, B1 và C2: **mọi lần Hub mở Codex có quyền chạy lệnh đều phải đặt chính sách này**, và phải đo cả đường `turn/start`, không suy từ `command/exec`.

### N2 · Nặng · Lệnh dò không đo được gì trong MXC

`ops/probe-checks.mjs:8-20,43-44` dùng PowerShell gọi hàm .NET như `[IO.File]::ReadAllText`. Trong MXC, PowerShell chạy ở `ConstrainedLanguage` nên các lời gọi đó bị chặn. Dựng lại không cần cách ly: chỉ đổi chế độ ngôn ngữ, cùng một tệp đọc bằng `Get-Content` thì được, bằng `[IO.File]` thì báo `MethodInvocationNotSupportedInConstrainedLanguage`. Năm lệnh đọc ghi của bộ dò đều hỏng dù tệp mở được. Sửa riêng giao thức (N3) vẫn không ra kết quả.

**Sửa.** Không dùng .NET qua PowerShell. Dùng `cmd.exe` cho đọc, ghi, tiến trình con, và một chương trình nhỏ (ví dụ `node.exe` với kịch bản đặt trong vùng, cấp quyền đọc cho nó) cho TCP, DNS, ống, DPAPI. Mỗi phép thử ngoài vùng phải có **đối chứng cùng cách làm, cùng kiểu đường dẫn, ở trong vùng**. Đối chứng hỏng thì dòng đó là "chưa thử".

Đường dẫn tuyệt đối trong vùng bị từ chối cần tìm hiểu riêng. Giả thuyết chưa chứng minh: `Get-Content` cần đọc cả ổ đĩa và các thư mục cha, còn `cmd /c type` thì không. Thử cả hai, và thử vùng đặt ngoài thư mục tạm của người dùng.

### N3 · Nặng · Gửi cấu hình cách ly mà bản Codex trên máy từ chối

`ops/probe-checks.mjs:73-77` gửi `workspaceWrite.readOnlyAccess`, bản đang cài trả `-32600`. Bài thử giả nhận mọi cấu hình nên không bắt được.

**Sửa.** Dùng `permissionProfile` như lượt chẩn đoán đã làm được, khai báo `experimentalApi`, không gửi kèm `sandboxPolicy`. Chương trình giả phải từ chối trường lạ và từ chối khi có cả hai trường. Đưa toàn bộ lượt chẩn đoán bằng chương trình tạm vào bộ dò, để chạy lại được bằng một lệnh.

### N4 · Vừa · Mất kết quả khi Codex đóng chậm

`rpc` chỉ trả kết quả khi tiến trình kết thúc với mã 0. Dựng lại bằng máy chủ giả trả `updateRequired` rồi không tự thoát: bộ dò báo "Quá thời gian" và mất câu trả lời. Khớp với dòng Elevated của lần 1.

**Sửa.** Nhận đủ câu trả lời thì lưu ngay, đóng đầu vào, chờ ngắn rồi dừng cây tiến trình. Ghi việc đóng chậm thành ghi chú riêng.

### N5 · Vừa · Bỏ mất lý do

- `ops/probe-process.mjs:82` chỉ trả đầu ra chuẩn, nên `agy --help` in ở luồng lỗi bị ghi "Cờ xung đột". Đã dựng lại. Sửa: xét cả hai luồng, và tách "thiếu cờ" với "cờ xung đột".
- Lỗi RPC bị đổi thành `null` ở `ops/probe-process.mjs:111`, mất mã số. Sửa: giữ mã số trong báo cáo, không giữ nội dung chữ.
- Biến mồi không tồn tại bị in là `DENIED`, thành "Lệnh báo từ chối truy cập". Sửa: ghi "không có biến".

### N6 · Vừa · Bảng kết quả nói quá bằng chứng

`KET-QUA-DO.vi.md` ghi đọc ngoài vùng, ghi ngoài vùng và đọc mồi phiên là "Không được". Cùng cách làm đó cũng hỏng trong vùng, nên chưa chứng minh được gì. Sửa thành "chưa thử" cho tới khi có đối chứng.

### N7 · Nhẹ · Nhầm máy

Máy đang mở chính là laptop. Cột "Laptop" không cần đo thêm. Cột còn thiếu là **PC**. Đổi nhãn và cờ `--laptop` cho đúng. PC đo sau, khi chủ dự án mở máy đó, không chặn chặng 1.

### N8 · Nhẹ · Gửi tin ngay sau khi đổi nơi chạy thì bị từ chối

Lỗi có sẵn trong bản đang phát hành, Codex phát hiện đúng. Dựng lại: chạy riêng phần `work` hỏng 3 trên 3 lần, chờ 6 giây rồi gửi thì đạt. Chạy chung cả bộ khi máy bận lại đạt, nên lỗi tùy thời điểm và một lần đạt không chứng minh đã sửa. Đo được: máy đã đổi sang VPS, nhưng khoảng 0,1 giây sau trang mới nhận. Tin gửi trong khoảng đó mang `target: "local"` và bị từ chối. Tin không mất, không chạy nhầm nơi.

**Sửa trong A2.** Ở `src/settings-files.tsx:202`, chờ trang nhận nơi chạy mới rồi mới coi là đổi xong, hoặc khung soạn lấy ngay kết quả của lệnh `configure`. Giữ phép kiểm tra ở `agent/hub.mjs`. Không nới bài thử, không thêm thời gian chờ vào bài thử.

### N9 · Nhẹ · Bài thử đo tương phản khi màu đang chuyển

`tests/ui.mjs`, hàm `themes`, đổi sáng/tối rồi đo axe ngay, trong khi nút đang chuyển màu dần. Kết quả thay đổi theo lần chạy: `account` lúc hỏng lúc đạt, `crew` hỏng ở hai màn hình khác nhau. Thử chờ các `CSSTransition` xong rồi mới đo, giữ nguyên tiêu chuẩn: ba bộ `account`, `panes`, `crew` đạt 9 trên 9 lượt.

Nhóm `files` hỏng một lần ở nút **Xóa** (1440, nền sáng) khi máy bận, chạy riêng đạt 3 trên 3. Chưa xác định nguyên nhân, có thể cùng loại.

**Sửa.** Chờ hiệu ứng chuyển màu kết thúc trước khi đo, trong hàm dùng chung. Được phép sửa bài thử ở đúng chỗ này. Không bỏ phép đo, không hạ tiêu chuẩn, không tắt quy tắc nào.

## Đổi thứ tự làm

Kế hoạch bắt làm lần lượt A → B → C nên một chỗ kẹt chặn hết. Phần lớn chặng 1 không cần lệnh chạy trong cách ly. Từ phiên 2:

| Nhóm | Việc | Điều kiện |
| --- | --- | --- |
| 1 | Sửa A1 theo N1 tới N7 | Làm trước |
| 2 | N9, A2 (kèm N8), B2, B3, B4, C1, C6, C5 | Làm ngay sau mã A1, **không chờ** kết quả dò |
| 3 | B1, C2, C3, C4 | Viết được với AI giả. Chỉ mở cho dùng khi S2 đã đo đạt |

- Mồi lọt hoặc dò chưa đạt thì khóa nhóm 3 và ghi lý do, nhóm 2 vẫn làm tới hết.
- B1 có hai phần. Công cụ đọc và tìm tệp do Hub cung cấp không cần chạy lệnh, nên làm được trước.
- C5 làm trước phần xem khác biệt, lưu, bỏ. Phần hiện kết quả kiểm tra nối vào sau C4.
- Không hạ điều nào ở mục 4 của kế hoạch. S1 và S2 vẫn chặn việc chạy lệnh.
- A1 không mở rộng thêm. Các dòng cần máy thử riêng để "chưa thử" và khóa đúng khả năng đó.

## Điều kiện để nghiệm thu lần sau

1. N1 tới N8 có bài thử hỏng trước khi sửa và đạt sau khi sửa. N9 chạy ba lượt liền đều đạt.
2. Báo cáo dò mới trên laptop, mỗi dòng có đối chứng. Cả biến môi trường khi có lọc.
3. Mọi việc nhóm 2 được Antigravity "Đồng ý", kèm kết quả thử.
4. Việc nhóm 3 ghi rõ đã mở, hay đang khóa và vì sao.
5. Toàn bộ bài thử đạt, gồm `hybrid-ui` cả khi chạy riêng `work` ba lần liền. Không bài nào bị bỏ hay làm yếu.
6. Mục "Bàn giao chặng" trong TRANG-THAI được viết xong. Chưa có mục này thì chưa mời nghiệm thu.
