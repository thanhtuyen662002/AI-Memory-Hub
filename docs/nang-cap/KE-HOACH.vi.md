# Kế hoạch nâng cấp Hub: để các AI làm được việc thật

Viết ngày 23/12/2026, dựa trên mã ở commit `711edea`. Đây là bản để Antigravity phản biện, Codex sửa và thực hiện, rồi Claude Code nghiệm thu. Cách ba bên phối hợp nằm ở [LENH-GIAO.vi.md](LENH-GIAO.vi.md), tiến độ ở [TRANG-THAI.vi.md](TRANG-THAI.vi.md).

Mã việc (ví dụ `B3`) và mã hạn chế (ví dụ `H07`) giữ nguyên suốt các phiên. Mức chắc chắn:

- **Đã đọc trong mã**: có nơi cụ thể trong kho mã.
- **AI báo**: các AI trong Hub nêu ra ngày 23/12/2026, chưa ai thử lại.
- **Chưa rõ**: cần bước dò ở Đợt 0. Không được viết mã dựa trên phần này khi chưa dò.

## 1. Mục tiêu

Chủ dự án giao một việc như giao cho một nhóm người: AI tự đọc, viết, chạy, xem kết quả, sửa tiếp, soát cho nhau và trả sản phẩm dùng được. Hiện nay AI chủ yếu trả lời bằng chữ và gửi đoạn sửa mà không được chạy thử.

Kế hoạch chỉ thành công khi **Hub trên laptop làm trọn được năm việc mẫu** ở mục 6 bằng tài khoản thật.

Ba nguyên tắc:

1. **Sức mạnh nằm ở máy của chủ dự án.** AI chạy, viết và dùng công cụ trên Hub Windows. VPS giữ bộ nhớ chung, không nhận thêm quyền chạy lệnh nào trong kế hoạch này.
2. **AI làm thoải mái trong bản nháp, chạm vào thư mục thật thì có kiểm soát.** Lỗi của AI chỉ được làm hỏng bản nháp.
3. **Màn hình vẫn chỉ có Phòng làm việc và hộp Cài đặt.** Chủ dự án không phải lập trình viên. Mỗi việc ít bước, chữ dễ hiểu.

## 2. Hạn chế hiện có

### Đọc và hiểu dự án

| Mã | Hạn chế | Căn cứ | Việc |
| --- | --- | --- | --- |
| H01 | Trên laptop, Codex bị chặn cả lệnh xem thư mục, nên có thể không tự đọc được tệp dự án. Hub không khai lớp cách ly Windows nào cho Codex. Đó là nguyên nhân khả dĩ, chưa chứng minh. | AI báo; `server/codex-live.mjs:132`, `agent/desk-box.mjs:18` | A1, B1 |
| H02 | Dự án tối đa 600 tệp, 3 MB, mỗi tệp 400 KB. Dự án thật thường lớn hơn, phần vượt AI không thấy. | `server/files.mjs:20` | B2 |
| H03 | AI không thấy ảnh, PDF, Office, CSV và tệp nhị phân trong dự án. | `server/files.mjs:32` | B3 |
| H04 | AI không thấy `.github`, `.gitignore`, `.env.example` và phần lớn tệp ẩn. | `server/files.mjs:37` | B2 |
| H05 | Mỗi tin chỉ kèm một tệp chữ, tối đa 60 KB. Không gửi được ảnh chụp màn hình. | `src/composer.tsx:71`, `:82`, `agent/hub.mjs:71` | B4 |
| H06 | Antigravity chỉ được gửi sẵn nội dung khi dự án dưới 30.000 ký tự. Dự án lớn hơn, nó thử chạy lệnh thì lượt dừng mà không trả lời. | `server/room.mjs:136`; CODEX-HANDOFF, "Còn cần xác minh" | B1 |

### Viết và chạy

| Mã | Hạn chế | Căn cứ | Việc |
| --- | --- | --- | --- |
| H07 | AI viết "mù": trả về JSON gồm đoạn cũ và đoạn mới. Lúc viết không chạy, không thấy lỗi, không tự sửa theo kết quả. **Đây là hạn chế lớn nhất.** | `server/team-build.mjs:23` | C1, C2 |
| H08 | Không AI nào chạy được lệnh có ghi, cài gói, build hay mở máy chủ thử. | `server/codex-live.mjs:75`, `server/sandbox.mjs:396`, `:401`, `:415` | C2, C4 |
| H09 | Chỉ Codex được viết. Antigravity và Claude chỉ góp ý. | `agent/team-plan.mjs:150` | C3 |
| H10 | Mỗi lần sửa tối đa 4 phần, 20 tệp, và phải biết trước tên từng tệp. | `agent/team-plan.mjs:7` | C1, C5 |
| H11 | Không xóa, đổi tên hay chuyển tệp được. | `server/brief.mjs:97` | C6 |
| H12 | Không sửa được tệp khóa phiên bản, nên không thêm hay nâng gói đúng cách. | `agent/team-plan.mjs:37` | C4 |
| H13 | Chỉ kiểm thử bằng `node --test`, không có gói npm, không cho mở tiến trình con. Vitest, Playwright, TypeScript, Python và ngôn ngữ khác thành "chưa kiểm thử". | `agent/desk-run.mjs:15`, `agent/team-plan.mjs` | C4 |
| H14 | Không có Git: AI không xem lịch sử, không tạo nhánh hay commit. | `.git` bị bỏ qua trong `server/files.mjs` | F1 |

### Làm việc dài và làm chung

| Mã | Hạn chế | Căn cứ | Việc |
| --- | --- | --- | --- |
| H15 | Cả nhóm chỉ có 10, 12 hoặc 16 lượt cho một tin nhắn. | `agent/crew-work.mjs:109`, `server/crew.mjs:11` | D1 |
| H16 | Mỗi câu trả lời tối đa 8 phút, cả phòng 25 phút. | `server/sandbox.mjs:23`, `server/crew.mjs:14` | D1 |
| H17 | 4 AI cùng lúc, 3 lượt mỗi tài khoản, 6 trợ lý. Mỗi người 3 lượt chạy, cả máy 4. | `server/crew.mjs:13`, `server/engine.mjs:969` | D2 |
| H18 | Đầy chỗ thì báo bận và bắt gửi lại, không có hàng chờ. | `server/engine.mjs:969` | D2 |
| H19 | Lượt bị ngắt không tự làm tiếp. Không có mốc để quay lại giữa việc. | CODEX-HANDOFF, "Chức năng hiện hành" | D3 |
| H20 | Không báo cho chủ dự án khi xong hoặc khi cần duyệt. Phải ngồi nhìn trang. | Không có mã thông báo trong `src`, `agent`, `enterprise` | D4 |
| H21 | Các AI chỉ trao đổi khi một lượt kết thúc bằng khối `hub`. Riêng Codex nhận được tin chen giữa lượt. | `server/brief.mjs`, `server/crew.mjs` | D5 |
| H22 | Việc gửi sang máy khác chỉ để hỏi, không để sửa. | CODEX-HANDOFF, "Đã quyết trong lúc làm" | D6 |

### Công cụ và sản phẩm

| Mã | Hạn chế | Căn cứ | Việc |
| --- | --- | --- | --- |
| H23 | Codex và Antigravity có công cụ tạo ảnh, nhưng Hub chỉ hiện chữ "tạo ảnh". Không thấy mã nào hiện, lưu hay tải ảnh. | `server/codex-live.mjs:11`, `agent/runner.mjs:67` | E1 |
| H24 | AI không giao được tệp Word, Excel, PDF, ZIP hay sản phẩm build. | `server/files.mjs:32` | E1, E2 |
| H25 | Không có trình duyệt: không mở trang đang làm, không bấm thử, không chụp lại. | Tài liệu OpenAI ghi trình duyệt sẵn có không dùng được trong Codex CLI | F2 |
| H26 | Không có kỹ năng và máy chủ công cụ (MCP) nào, vì mỗi tài khoản chạy trong thư mục nhà trống. | `agent/desk-box.mjs:18` | F3 |
| H27 | Claude bị tắt tìm web. Antigravity tìm web được tới đâu khi chạy không người bấm duyệt thì chưa rõ. | `server/sandbox.mjs:401` | A1, F3 |
| H28 | Không có Computer Use. | AI báo; không có mã | G1 |
| H29 | Quyền của AI viết cứng trong mã. Chủ dự án không chọn được theo dự án hay theo AI. | `server/codex-live.mjs`, `server/sandbox.mjs` | A2 |

### Vận hành

| Mã | Hạn chế | Căn cứ | Việc |
| --- | --- | --- | --- |
| H30 | Bật chạy lệnh sẽ mở ra rủi ro mới: lệnh có thể đọc tệp ngoài dự án, gồm phiên đăng nhập của các tài khoản khác. Hiện rủi ro này bị che vì lệnh không chạy được. | Suy ra từ H01, xem mục 4 | A2, B1 |
| H31 | Nhiều tài khoản Antigravity dựa vào một công tắc Google không công bố. Google bỏ nó thì tính năng dừng. | `agent/desk-box.mjs` | H1 |
| H32 | Lần đồng bộ đầu của 4 tệp từng mất khoảng 75 giây, chưa rõ vì sao. | `docs/NGHIEM-THU.vi.md` | H1 |
| H33 | Khi dự án đặt làm trên VPS, Hub Windows chỉ hiện mã thiết bị và khóa API để đăng nhập Codex. **Chủ dự án đã chốt không cần sửa.** | Quyết định 23/12/2026 | Không làm |

## 3. Quyết định

Các quyết định cũ dưới đây thay đổi theo yêu cầu "dùng tối đa sức mạnh của AI". Cột "Mặc định" được áp dụng nếu chủ dự án không nói khác. Phản biện được góp ý, nhưng không tự đổi.

| Mã | Trước đây | Mặc định mới |
| --- | --- | --- |
| Q1 | Chỉ Codex viết | Codex, Antigravity và Claude đều viết được. Người soát luôn là tài khoản khác người viết khi có từ hai tài khoản. |
| Q2 | Duyệt đúng tên từng tệp trước khi viết | Vẫn duyệt một lần, nhưng duyệt **mục tiêu, vùng được sửa và quyền**. Kết quả trong vùng, kiểm tra đạt và người soát đồng ý thì Hub lưu. Ngoài vùng thì hỏi. |
| Q3 | Không xóa, không đổi tên | Được, hiện riêng trên thẻ duyệt, và luôn hoàn tác được. |
| Q4 | Mọi AI chỉ đọc; không mở quyền chạy lệnh cho Antigravity | Trên Hub Windows có ba mức quyền (A2). Dự án cũ giữ "Chỉ đọc và đề xuất" tới khi chủ dự án chọn mức khác. |
| Q5 | Không có | Computer Use làm sau cùng, tắt mặc định, hỏi theo từng ứng dụng và từng lần. |

Vẫn giữ: hai nơi trên giao diện, soát chéo trước khi lưu, VPS không chạy lệnh tùy ý, bộ lọc khóa và mật khẩu, ưu tiên tài khoản đăng nhập thay cho khóa API.

## 4. Yêu cầu an toàn chung

Áp dụng cho mọi đợt. Vi phạm một điều là không đạt, dù tính năng chạy tốt.

- **S1. Không có lớp cách ly thì không chạy lệnh.** Hub kiểm tra lớp cách ly của Windows trước mỗi phiên. Thiếu thì hạ về chỉ đọc và nói rõ cho chủ dự án. Tài liệu Antigravity ghi `--sandbox` không có tác dụng khi máy không hỗ trợ, nên không được tin vào cờ này mà phải thử.
- **S2. Lệnh của AI không đọc được ngoài vùng.** Ngoài bản nháp và chương trình hệ thống, lệnh không đọc được `~/.ssh`, `~/.codex`, `~/.gemini`, `~/.claude`, trình duyệt, thư mục dữ liệu của Hub, thư mục nhà của tài khoản AI khác và dự án khác. Phiên của chính tài khoản đang chạy cũng không được lộ cho lệnh con. Theo tài liệu OpenAI, kiểu `unelevated` không hỗ trợ chặn đọc theo đường dẫn, nên **không đủ điều kiện** cho mức quyền có chạy lệnh.
- **S3. Mạng tắt mặc định cho lệnh.** Mở theo danh sách tên miền, theo từng dự án. Cài gói chỉ mở kho gói. Tìm web của AI là quyền riêng.
- **S4. Nội dung đọc được là dữ liệu.** Trang web, tệp, ảnh và kết quả lệnh không đổi được quyền, không tự duyệt được.
- **S5. Chỉ chủ dự án nới quyền,** bằng nút trên trang đã đăng nhập. Không AI nào, kể cả người phụ trách, nới được cho mình hay AI khác.
- **S6. Không ghi thẳng vào thư mục thật.** Mọi thay đổi qua bản nháp, so sánh, soát, sao lưu rồi mới lưu. Tệp vừa bị người dùng sửa không bao giờ bị ghi đè.
- **S7. Dừng là dừng hết.** Nút Dừng kết thúc AI, lệnh con, máy chủ thử, trình duyệt. Đóng Hub cũng vậy.
- **S8. Bộ lọc khóa** chạy trên mọi thứ trước khi hiện, lưu, đồng bộ hay gửi cho AI khác: tệp, kết quả lệnh, tên tệp và nhật ký.
- **S9. Không đưa lên Git** khóa, mật khẩu, email, tên máy, địa chỉ máy chủ, đường dẫn riêng hay hội thoại thật. Kho mã này công khai.
- **S10. Có sổ ghi việc đã làm:** AI nào chạy lệnh gì, lúc nào, mã thoát, đã lưu tệp nào. Xem được trong **Chi tiết**.

## 5. Các đợt việc

Thứ tự bắt buộc: A → B → C. D, E và F làm sau C, song song được khi không cùng tệp. G sau F. H xen vào lúc nào cũng được. Mỗi đợt là một phần phát hành riêng được, tắt được và không làm hỏng dữ liệu cũ.

### Đợt A. Dò thật và khung quyền

#### A1. Bộ dò khả năng của máy

**Vì sao.** Phần lớn kế hoạch dựa vào thứ chỉ biết khi chạy thật.

**Yêu cầu**

1. Một lệnh `node ops/probe-windows.mjs` dò lần lượt và ghi báo cáo JSON cùng bản tóm tắt tiếng Việt. Báo cáo không chứa tên máy, tên người dùng, đường dẫn riêng hay tài khoản.
2. Phần không cần tài khoản và không tốn hạn mức: phiên bản Codex, Antigravity, Windows; `windowsSandbox/readiness`; chạy lệnh qua `command/exec` của `codex app-server` lần lượt với `mxc` và `elevated`; với mỗi kiểu, thử đọc tệp trong vùng, ghi trong vùng, đọc một tệp mồi ngoài vùng, ghi ngoài vùng, ra mạng, mở tiến trình con.
3. Phần cần tài khoản, chạy riêng bằng cờ `--real` và chỉ khi chủ dự án đồng ý: Codex tạo một ảnh rồi ghi lại dạng sự kiện nhận được; Antigravity đọc, ghi, chạy lệnh và gọi một công cụ MCP giả khi không có người bấm duyệt; Codex gọi công cụ MCP đó; tìm web.
4. Bộ dò dùng thư mục nhà tạm, không đọc hay sửa hồ sơ thật của người dùng, không tự cài gì.

**Hoàn thành khi** có `docs/nang-cap/KET-QUA-DO.vi.md` trả lời từng dòng "được, không được, chưa thử" kèm phiên bản. Mục nào khác giả định của kế hoạch thì kế hoạch được sửa trước khi viết mã.

**Kiểm thử.** Bài tự động với chương trình giả cho từng kết quả: sẵn sàng, thiếu, bị từ chối, treo, trả lời sai dạng. Bài kiểm tra báo cáo không chứa thông tin máy.

**Gợi ý.** Tài liệu Codex ghi MXC không cần quyền quản trị, có từ các bản vá Windows 11 24H2 và 25H2, và cần Codex CLI 0.162.0 trở lên để thử bằng `windows.sandbox=mxc`. Một bản Codex trên máy phát triển là 0.159.3, nên phải kiểm tra phiên bản chứ không giả định. `elevated` cần chủ dự án bấm đồng ý quyền quản trị một lần.

#### A2. Ba mức quyền

**Yêu cầu**

1. Mỗi dự án trên mỗi máy có một mức, chọn trong Cài đặt → Dự án & tệp và nhìn thấy được ở khung soạn tin:
   - **Chỉ đọc và đề xuất**: như hiện nay.
   - **Làm trong bản nháp**: AI sửa và chạy trong bản nháp, chủ dự án xem rồi bấm Lưu.
   - **Tự lưu khi đạt**: như trên, nhưng Hub tự lưu khi đủ điều kiện ở Q2.
2. Ba quyền thêm, tắt mặc định: **Mạng cho lệnh**, **Trình duyệt**, **Điều khiển máy tính**. Quyền chưa làm xong thì chưa hiện.
3. Một nơi duy nhất trong mã quyết định quyền, nhận dự án, máy, AI, loại việc, và trả về được, không được, hay phải hỏi, kèm lý do. Mọi nơi khác gọi nơi này. Không nhận ra thì là không được.
4. Quyền lưu trên máy chạy AI. Trang web hiện được mức của máy khác nhưng không nới được từ xa cho máy đang tắt. Nới quyền cần mật khẩu, theo cách các thao tác nhạy cảm đang làm.

**Hoàn thành khi** nâng cấp từ bản cũ giữ nguyên hành vi; mọi lệnh khởi động AI lấy quyền từ nơi quyết định chung; không còn `read-only` hay `plan` viết cứng ở nơi khác.

**Kiểm thử.** Bảng thử đủ tổ hợp mức × quyền thêm × loại AI × loại việc. Thử hồ sơ bị sửa tay thành giá trị lạ, hồ sơ hỏng, yêu cầu giả từ câu trả lời của AI. Giao diện sáng và tối, mọi cỡ màn hình, axe.

### Đợt B. Đọc được mọi thứ

#### B1. AI tự đọc dự án trên Windows

**Yêu cầu**

1. Codex chạy được lệnh đọc (`dir`, `rg`, `git log`, `Get-Content`) trong bản sao dự án ở mức chỉ đọc, với kiểu cách ly đã qua A1 và S2.
2. Antigravity đọc và tìm trong dự án bất kỳ cỡ nào Hub nhận mà không dừng giữa chừng. Bỏ lời dặn "không chạy lệnh" khi đã chứng minh không còn cần.
3. Cần chủ dự án cho phép thiết lập cách ly thì Hub hiện một nút **Bật chạy lệnh an toàn**, giải thích trong hai câu, và chỉ làm khi bấm. Từ chối thì AI vẫn đọc được tệp theo cách không cần lệnh.
4. Thất bại thì báo đúng lý do và cách xử lý, không trả lời như đã đọc.

**Hoàn thành khi** với dự án mẫu 300 tệp, Codex và Antigravity thật đều nêu đúng nội dung ba tệp nằm sâu mà tin nhắn không nhắc tên; tệp mồi ngoài vùng không đọc được.

**Kiểm thử.** Chương trình giả cho từng trạng thái cách ly. Bài thử thật của S2 bằng tệp mồi đặt ở từng nơi đã liệt kê. Thử tên tệp có dấu tiếng Việt, có khoảng trắng, đường dẫn dài.

#### B2. Dự án lớn và tệp ẩn hợp lệ

**Yêu cầu**

1. Tách hai khái niệm: **AI trên máy này thấy gì** và **phần nào đồng bộ lên VPS**. Giới hạn 600 tệp và 3 MB chỉ còn áp cho phần đồng bộ.
2. Trên máy, AI làm việc được với dự án tới 20.000 tệp và 500 MB, không tính `node_modules`, `.git` và thư mục build.
3. Nhận `.github`, `.gitignore`, `.gitattributes`, `.editorconfig`, `.nvmrc`, `.env.example`. Tệp chứa bí mật như `.env` vẫn bị giữ lại và nêu tên kèm lý do.
4. Chuẩn bị bản nháp lần đầu dưới 30 giây với 5.000 tệp và 200 MB trên laptop. Lượt sau chỉ chép phần đổi, dưới 3 giây.
5. Bản đồ dự án gửi cho AI không dài hơn hiện nay, dù dự án lớn hơn.

**Hoàn thành khi** đo được các con số trên bằng dự án tạo sẵn, và Cài đặt → Đồng bộ nói rõ tệp nào chỉ có trên máy này.

**Kiểm thử.** Dự án 20.000 tệp giả. Vượt giới hạn đồng bộ mà vẫn hỏi được trên máy. Laptop và PC có phần đồng bộ khác nhau. Liên kết, vòng lặp thư mục, tệp đang bị khóa. Các bài `mirror`, `root`, `files` cũ vẫn đạt.

#### B3. Ảnh, PDF, Office và CSV trong dự án

**Yêu cầu.** AI xem được PNG, JPG, WebP và GIF bằng khả năng nhìn của model. PDF, DOCX, XLSX, PPTX và CSV đọc được thành chữ có số trang hoặc tên trang tính. Tệp gốc giữ nguyên. Tệp tới 20 MB. Chuyển đổi chạy ngay trên máy, có giới hạn thời gian và bộ nhớ.

**Hoàn thành khi** Codex và Antigravity thật trả lời đúng câu hỏi về một ảnh chụp giao diện, một PDF 20 trang và một bảng tính có ba trang tính. Hãng nào không nhận ảnh thì Hub nói rõ và gợi ý AI khác.

**Kiểm thử.** Tệp hỏng, tệp có mật khẩu, tệp nén phình to, macro, ảnh quá lớn, tên giả đuôi.

#### B4. Đính kèm trong tin nhắn

**Yêu cầu.** Nhiều tệp mỗi tin, tối đa 10 tệp và 50 MB. Dán ảnh từ bộ nhớ tạm, kéo thả, xem trước ảnh, bỏ từng tệp. Nội dung lớn nằm trên máy chạy AI, máy khác thấy tên và ảnh thu nhỏ. Tin gửi được cả khi chỉ có tệp.

**Hoàn thành khi** dán một ảnh chụp lỗi, gửi, và AI thật mô tả đúng lỗi trong ảnh.

**Kiểm thử.** Mất mạng giữa lúc tải, gửi hai lần, xóa cuộc trò chuyện thì tệp đi theo, bản cũ mở cuộc trò chuyện mới, mọi cỡ màn hình, chỉ dùng bàn phím.

### Đợt C. Viết, chạy, tự sửa

Đây là đợt quan trọng nhất.

#### C1. Bàn làm việc

**Yêu cầu**

1. Mỗi việc sửa có một **bản nháp là thư mục thật** trong vùng dữ liệu của Hub, gồm đủ tệp AI được thấy. AI sửa trực tiếp bằng công cụ sẵn có của nó, không qua JSON.
2. Hub tự so bản nháp với bản gốc để biết đã đổi gì. Không tin danh sách AI tự khai.
3. Nhiều người viết cùng lúc thì mỗi người một bản nháp riêng, Hub gộp lại. Hai người sửa trùng thì giao một AI gộp, không im lặng chọn một bên.
4. Bỏ giới hạn 4 phần và 20 tệp ở luồng mới. Thay bằng vùng được sửa: thư mục hoặc mẫu tên, tối đa 500 tệp đổi mỗi lần lưu, quá thì hỏi.
5. Bản nháp giữ sau khi dừng, lỗi hoặc tắt máy, và làm tiếp được. Tự dọn theo tuổi và dung lượng, không dọn bản đang dùng.
6. Luồng JSON cũ vẫn chạy cho VPS và mức "Chỉ đọc và đề xuất".

**Hoàn thành khi** một AI giả sửa 60 tệp ở 5 thư mục, Hub hiện đúng 60 tệp, lưu và hoàn tác trả lại đúng từng byte.

**Kiểm thử.** Tắt Hub ở từng bước. Người dùng sửa tệp gốc trong lúc AI làm. AI tạo liên kết ra ngoài, đổi quyền tệp, tạo tệp tên cấm trên Windows, tệp chỉ khác chữ hoa. Đĩa đầy. Hai lượt cùng dự án.

#### C2. Viết, chạy, xem lỗi, sửa tiếp

**Yêu cầu**

1. Ở mức cho phép, AI chạy lệnh trong bản nháp và thấy kết quả ngay trong cùng lượt.
2. Trang hiện lệnh đang chạy, vài dòng cuối và mã thoát. Kết quả dài được thu gọn, xem đủ khi bấm.
3. Lệnh chạy lâu và máy chủ thử có tên, có nút dừng, có giới hạn. Kết thúc việc thì tắt hết.
4. Lệnh cần thêm quyền thì hiện thẻ hỏi với đúng lệnh và đúng lý do, trả lời được khi AI vẫn chờ. Không trả lời trong 10 phút thì AI làm tiếp phần khác hoặc dừng có báo cáo.

**Hoàn thành khi** với một dự án mẫu có ba lỗi, trong đó một lỗi chỉ lộ khi chạy, Codex thật tự tìm, sửa và chạy đạt mà không cần người nhắc. Antigravity thật làm được bài tương tự.

**Kiểm thử.** Lệnh in 100 MB, chạy vô tận, đẻ nhiều tiến trình, chờ gõ phím, đổi thư mục, cố ra mạng, cố tắt Hub. Dừng giữa lệnh. Thử S1, S2 và S3 thật.

#### C3. Mọi AI đều viết được

**Yêu cầu.** Codex, Antigravity và Claude viết trên cùng bàn làm việc C1. Người phụ trách chọn người viết theo việc và hạn mức. Người viết hết hạn mức thì người khác nhận tiếp đúng bản nháp đó. Người soát khác tài khoản với người viết.

**Hoàn thành khi** Codex viết và Antigravity soát, rồi đổi vai, đều lưu được một thay đổi thật. Rút hạn mức giả giữa chừng thì việc vẫn xong.

**Kiểm thử.** Mọi cặp viết và soát. Chỉ có một tài khoản. Người soát không trả lời. Người soát nói đồng ý nhưng nêu lỗi nặng.

#### C4. Kiểm tra bằng đúng công cụ của dự án

**Yêu cầu**

1. Hub tìm lệnh của dự án: `package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, `.csproj`, Makefile. Chủ dự án xem và sửa được danh sách lệnh, lưu theo dự án.
2. Cài gói trong bản nháp với mạng chỉ mở kho gói. Mã cài đặt của gói (`postinstall`) tắt mặc định, cần thì hỏi. Kho tải về dùng lại được giữa các lượt nhưng AI không ghi vào được.
3. Tệp khóa phiên bản đổi được khi do trình cài gói tạo ra. AI không sửa tay.
4. Chạy kiểm tra trên bản gốc và bản nháp, chỉ lỗi mới chặn việc lưu, như nguyên tắc hiện có. Kết quả "chưa kiểm thử" luôn nói rõ vì sao.
5. Thiếu Python, Go hay công cụ khác thì nói tên thứ còn thiếu. Hub không tự cài vào máy.

**Hoàn thành khi** kiểm tra chạy đúng ở năm dự án mẫu: Node thuần, Vite với Vitest và TypeScript, Python với pytest, dự án không có bài kiểm thử, và dự án có sẵn bài đang hỏng.

**Kiểm thử.** Gói giả cố đọc tệp mồi, kho gói mất mạng, bài lúc đạt lúc hỏng, cổng đang bận, dự án nhiều gói.

#### C5. Thẻ duyệt và màn hình kết quả

**Yêu cầu.** Trước khi làm: mục tiêu, vùng được sửa, quyền cần dùng, ai viết, ai soát. Sau khi làm: đã đổi gì bằng lời thường, bao nhiêu tệp thêm, sửa, xóa, đổi tên, kiểm tra nào đạt, người soát nói gì, phần nào chưa chắc. Xem khác biệt từng tệp khi bấm. Ba nút: **Lưu**, **Sửa tiếp**, **Bỏ**. Người dùng bỏ được riêng một tệp trước khi lưu, khi đó kiểm tra chạy lại.

**Hoàn thành khi** người không biết lập trình trả lời đúng "AI đã đổi gì, có an toàn để lưu không" chỉ từ phần nhìn thấy đầu tiên. Chủ dự án là người chấm.

**Kiểm thử.** 1, 60 và 500 tệp. Tệp nhị phân. Chữ dài. Hai máy cùng mở và cùng bấm Lưu. Phím, trình đọc màn hình, mọi cỡ màn hình.

#### C6. Xóa, đổi tên, chuyển và hoàn tác

**Yêu cầu.** Cả bốn đi qua C1 và đồng bộ đúng sang máy khác. Xóa hiện riêng, hơn 10 tệp bị xóa thì luôn hỏi dù ở mức tự lưu. Hoàn tác trả lại cả nội dung, tên và chữ hoa thường. Giữ ít nhất 20 lần lưu mỗi dự án trong giới hạn dung lượng.

**Hoàn thành khi** đổi tên một thư mục 30 tệp trên laptop, PC nhận đúng sau đồng bộ, hoàn tác cũng tới PC.

**Kiểm thử.** Đổi tên chỉ khác chữ hoa, tráo tên hai tệp, xóa rồi tạo lại, PC sửa đúng tệp laptop vừa xóa, tệp đang mở trong Word.

### Đợt D. Làm việc dài và phối hợp

#### D1. Ngân sách theo việc, không theo số cố định

**Yêu cầu.** Ba mức cho một việc: **Nhanh**, **Vừa**, **Tới khi xong**. Mức cuối cho phép tới 200 lượt và 8 giờ, dừng khi xong, khi hết hạn mức hoặc khi ba vòng liền không tiến triển. Lượt AI đang chạy lệnh hoặc còn ra kết quả không bị cắt ở phút thứ 8. Luôn hiện đã dùng bao nhiêu thời gian, lượt và phần hạn mức. Chủ dự án đặt mức hạn mức tối thiểu phải chừa lại cho mỗi tài khoản.

**Hoàn thành khi** một việc giả kéo dài 3 giờ theo đồng hồ giả chạy trọn, và một việc lặp vô ích tự dừng với báo cáo đúng.

**Kiểm thử.** Hết hạn mức giữa chừng, đồng hồ máy đổi, máy ngủ rồi dậy, AI im lặng, AI lặp cùng một lỗi.

#### D2. Hàng chờ và số AI cùng lúc

**Yêu cầu.** Đầy chỗ thì xếp hàng, hiện thứ tự, bỏ hoặc đẩy lên được. Số AI cùng lúc tính theo số tài khoản, CPU và bộ nhớ, tối đa 8 và chỉnh được. Việc ở hai dự án khác nhau chạy song song. Một dự án chỉ có một lần lưu tại một thời điểm.

**Hoàn thành khi** gửi 6 việc liền, tất cả xong mà không phải gửi lại. Laptop vẫn dùng bình thường: Hub hạ số AI khi bộ nhớ trống dưới 2 GB.

**Kiểm thử.** Khởi động lại khi còn hàng chờ, xóa cuộc trò chuyện đang chờ, một việc treo không chặn việc khác.

#### D3. Mốc và làm tiếp

**Yêu cầu.** Việc dài có danh sách bước, bước nào xong, bằng chứng gì, và mốc bản nháp. Tắt máy, cập nhật Hub hay mất mạng thì mở lại thấy nút **Làm tiếp**, tiếp từ mốc gần nhất. Không tự làm lại việc có tác động ra ngoài.

**Hoàn thành khi** ngắt nguồn giả ở 10 thời điểm ngẫu nhiên của một việc, lần nào cũng làm tiếp được và không lưu trùng.

#### D4. Báo khi xong và khi cần duyệt

**Yêu cầu.** Thông báo Windows và trên trang khi việc dài xong, lỗi hoặc cần duyệt. Bấm vào mở đúng chỗ. Có giờ yên lặng. Thông báo không chứa nội dung riêng. Duyệt được từ điện thoại qua trang web khi máy chạy AI đang bật.

**Hoàn thành khi** duyệt một việc của laptop từ trang web trên máy khác trong vòng 10 giây sau khi thẻ hiện.

#### D5. AI trao đổi trong lúc đang làm

**Yêu cầu.** Hub cấp một bộ công cụ chung (MCP nội bộ) để AI hỏi đồng đội, đọc bảng việc, báo tiến độ và ghi ghi chú chung ngay giữa lượt. Hub vẫn chuyển mọi tin, đếm lượt và hiện cho chủ dự án. AI nào không dùng được công cụ thì dùng khối `hub` như cũ. Bản nháp của người viết đọc được bởi người soát.

**Hoàn thành khi** trong một lượt, Codex thật hỏi Antigravity một câu, nhận trả lời và dùng nó mà không phải kết thúc lượt.

**Kiểm thử.** Hai AI hỏi vòng nhau, người được hỏi đã dừng, tin chứa lệnh giả, công cụ bị gọi từ tiến trình lạ. Cổng nội bộ chỉ nghe trên máy và cần mã riêng cho từng phiên.

#### D6. Giao việc giữa PC và laptop

**Yêu cầu.** Từ máy nào hay từ trang web cũng chọn được máy sẽ làm. Máy nhận dùng quyền đặt tại chính nó. Phần dở, gồm tệp chưa đồng bộ mà việc cần, chuyển được sang máy kia bằng nút **Làm tiếp trên máy này**. Không bao giờ có hai máy cùng ghi một việc.

**Hoàn thành khi** bắt đầu trên laptop, tắt laptop, làm tiếp và lưu trên PC, rồi laptop nhận kết quả.

**Kiểm thử.** Hai Hub giả lập, mất mạng giữa lúc chuyển, máy cũ quay lại, hai máy khác bản Hub.

### Đợt E. Sản phẩm

#### E1. Kho sản phẩm và ảnh

**Yêu cầu.** Ảnh và tệp AI tạo ra hiện ngay trong cuộc trò chuyện, xem lớn, tải về, bỏ, hoặc **Lưu vào dự án**. Mỗi dự án có một danh sách sản phẩm tìm được. Tệp nằm trên máy tạo ra, VPS giữ bản mã hóa tới giới hạn dung lượng và nói rõ thứ nào không giữ. AI khác xem được để sửa tiếp.

**Hoàn thành khi** Codex thật tạo một ảnh, ảnh hiện trong phòng, Antigravity thật nhận xét đúng ảnh đó, chủ dự án lưu vào dự án và mở được trên máy kia.

**Kiểm thử.** Ảnh hỏng, SVG và HTML có mã chạy (chỉ xem trong khung cách ly), tệp giả đuôi, hết dung lượng, mất mạng, xóa.

#### E2. Tài liệu và gói sản phẩm

**Yêu cầu.** AI tạo được DOCX, XLSX, PPTX, PDF và ZIP bằng mã chạy trong bản nháp. Hub kiểm tra tệp mở được, có ảnh xem trước trang đầu khi máy làm được, và giao qua E1.

**Hoàn thành khi** từ một CSV mẫu, AI thật giao một XLSX có công thức đúng và một PDF tóm tắt có tiếng Việt đủ dấu.

### Đợt F. Git, trình duyệt, kỹ năng

#### F1. Git

**Yêu cầu.** AI đọc được lịch sử, khác biệt và nhánh. Khi chủ dự án bật, Hub commit sau khi lưu với lời mô tả rõ, trên nhánh riêng `hub/…`. AI không đụng `.git` trực tiếp, không đổi cấu hình, không chạy hook lạ. Đẩy lên, gộp và ép đẩy: hai việc đầu hỏi từng lần, việc cuối không có. Hub không giữ mật khẩu Git, dùng đăng nhập sẵn có của máy.

**Hoàn thành khi** một việc cho ra một nhánh, commit đúng tệp đã lưu, không kèm thay đổi riêng đang dở của người dùng.

**Kiểm thử.** Kho đang gộp dở, submodule, LFS, worktree, hook độc hại, tệp người dùng đã stage, dự án không có Git.

#### F2. Trình duyệt

**Yêu cầu.** AI mở trang đang làm ở `localhost`, bấm, gõ, chụp, đọc lỗi console. Dùng Edge có sẵn với hồ sơ riêng trống, không dùng hồ sơ hay đăng nhập thật. Trang ngoài cần chủ dự án thêm tên miền. Không nhập mật khẩu, thẻ, mã xác minh, không vượt CAPTCHA, không gửi biểu mẫu ra ngoài khi chưa hỏi. Mọi AI dùng chung qua công cụ của Hub (D5). Ảnh chụp vào kho E1.

**Hoàn thành khi** AI thật tự mở trang mẫu, tìm ra lỗi chỉ hiện ở màn hình hẹp, sửa, chụp trước và sau.

**Kiểm thử.** Trang chứa lệnh giả, trang tự chuyển sang địa chỉ lạ hoặc mạng nội bộ, tải tệp, hộp thoại, trang treo, đóng Hub giữa chừng. Cổng của chính Hub không mở được từ trình duyệt này.

#### F3. Kỹ năng và công cụ thêm

**Yêu cầu.** Chủ dự án thêm được kỹ năng (thư mục có `SKILL.md`) và máy chủ MCP theo dự án, dùng cho mọi AI hỗ trợ. Trước khi bật, Hub hiện nó chạy lệnh gì và chạm tới đâu. Nội dung đổi thì phải duyệt lại. Khóa của công cụ nằm trong kho mã hóa trên máy, không đồng bộ và AI không đọc được. Tìm web bật tắt được theo dự án cho cả ba AI.

**Hoàn thành khi** một kỹ năng mẫu và một MCP mẫu dùng được bằng Codex và Antigravity thật, tắt đi thì mất ngay ở lượt sau.

### Đợt G. Computer Use

#### G1. Điều khiển ứng dụng Windows

**Điều kiện bắt đầu.** Đợt A tới F đã nghiệm thu. Chủ dự án nói rõ là làm. Trước khi viết mã có một trang so sánh: dùng Computer Use của ứng dụng ChatGPT hay tự làm qua công cụ của Hub, kèm rủi ro. Tài liệu OpenAI chỉ mô tả tính năng này trong ứng dụng ChatGPT, và trên Windows nó chiếm chuột, bàn phím và màn hình đang dùng.

**Yêu cầu**

1. Chỉ trên Hub Windows, tắt mặc định, bật theo từng việc, hết việc thì tắt.
2. Hỏi theo từng ứng dụng. Cấm hẳn: trình quản lý mật khẩu, ngân hàng, cài đặt bảo mật Windows, cửa sổ xin quyền quản trị, cửa sổ dòng lệnh và chính Hub.
3. Chỉ AI được giao thấy ảnh của cửa sổ được phép, không phải cả màn hình.
4. Có dải báo "AI đang điều khiển" luôn nổi. Người dùng chạm chuột hoặc bấm Esc là dừng ngay.
5. Gửi, mua, xóa, công bố và đăng nhập luôn dừng lại để người dùng tự làm hoặc duyệt đúng bước đó.

**Hoàn thành khi** AI thật làm một việc mẫu trong Notepad và một ứng dụng mẫu tự viết, và mọi bài thử vi phạm ở điều 2 tới 5 đều bị chặn.

**Kiểm thử.** Cửa sổ khác nhảy lên giữa hai lần bấm, tỉ lệ màn hình 125% và 150%, hai màn hình, khóa màn hình, chữ trong ảnh ra lệnh cho AI.

### Đợt H. Nền và nợ cũ

#### H1. Việc nền

1. Khi công tắc của Antigravity mất tác dụng, Hub phát hiện trước khi đổi hay ghi đè đăng nhập đang có, nói rõ, và các tài khoản khác vẫn chạy.
2. Đo và giải thích 75 giây của lần đồng bộ đầu. Mục tiêu: 4 tệp nhỏ dưới 15 giây trên mạng bình thường.
3. Mọi việc dài đo được: chờ, chuẩn bị, AI làm, lệnh chạy, soát, lưu.
4. Cập nhật hướng dẫn trên trang, HUONG-DAN, ARCHITECTURE, CODEX-HANDOFF và NGHIEM-THU theo hành vi mới. NGHIEM-THU vẫn ghi chưa đăng nhập thật Antigravity thứ hai, trong khi 20:40 ngày 23/12/2026 ba Codex và hai Antigravity đã cùng trả lời.
5. Tự cập nhật từ bản hiện tại lên từng đợt giữ nguyên tài khoản, bộ nhớ, bản nháp và bản sao lưu. Quay lại bản trước vẫn đọc được dữ liệu, hoặc từ chối mở với lời giải thích.

## 6. Năm việc mẫu để nghiệm thu bằng AI thật

Chạy trên laptop, dự án mẫu không có dữ liệu thật, khi chủ dự án đồng ý cho dùng hạn mức. Mỗi việc chạy hai lần, cả hai phải đạt.

| Mã | Giao việc | Đạt khi | Cần |
| --- | --- | --- | --- |
| V1 | "Trang này lỗi, sửa giúp" kèm một ảnh chụp | AI tìm đúng tệp, sửa, chạy kiểm tra, AI khác soát, lưu, hoàn tác được | A, B, C |
| V2 | "Thêm trang thống kê, có biểu đồ, có kiểm thử" trong dự án Vite | Cài gói đúng, build và kiểm thử đạt, ảnh chụp trang đúng ở hai cỡ màn hình | C, F2 |
| V3 | "Dọn lại thư mục, đổi tên cho thống nhất" với 80 tệp | Không gãy liên kết giữa tệp, PC nhận đúng, hoàn tác trả lại nguyên vẹn | C6, D6 |
| V4 | "Đọc các PDF và bảng tính này, làm báo cáo" | Giao DOCX hoặc PDF và một ảnh minh họa, số liệu khớp nguồn | B3, E |
| V5 | "Làm tới khi xong" một việc hơn một giờ, có tắt Hub giữa chừng | Báo khi cần duyệt, làm tiếp đúng chỗ, báo khi xong, không quá hạn mức đã đặt | D |

Với mỗi việc ghi lại: thời gian, số lần chủ dự án phải can thiệp, phần hạn mức đã dùng, lỗi còn sót.

## 7. Định nghĩa "xong"

Một mã việc chỉ được ghi **Xong** khi đủ cả bảy điều:

1. Mọi yêu cầu có mã thực hiện. Phần bỏ hoặc đổi có lý do và được phản biện đồng ý.
2. Có bài kiểm thử tự động. Bài sửa lỗi phải hỏng trước khi sửa và đạt sau khi sửa.
3. Có bài cho đường hỏng, không chỉ đường chạy tốt.
4. Toàn bộ bộ thử cũ đạt. Không xóa, bỏ qua hay làm yếu bài cũ. Bài cũ sai do quyết định Q1 tới Q5 thì sửa và ghi rõ quyết định nào.
5. Phản biện là AI khác người viết, đọc khác biệt thật và không còn lỗi mức Nặng hay Vừa.
6. Giao diện đã xem ở sáng và tối, mọi cỡ màn hình mà `tests/web-layout.mjs` và `tests/desk-ui.mjs` dùng, không lỗi axe, chữ tiếng Việt dễ hiểu.
7. TRANG-THAI có commit, lệnh đã chạy, kết quả thật và phần chưa chắc.

"Chạy được trên máy tôi", "nên hoạt động" hay bài thử chỉ bằng AI giả **không** thay cho phần đòi AI thật. Phần đó ghi **Chờ thử thật**, không ghi Xong.

## 8. Kiểm thử chung

```powershell
npx tsc --noEmit
npx vite build
node enterprise/build.mjs
node --test tests/*.test.mjs
node tests/local.mjs
node tests/web-layout.mjs
node tests/finora-windows-ui.mjs connect
node tests/finora-windows-ui.mjs update
node tests/finora-windows-ui.mjs stay
```

- Chạy thêm mọi tệp `tests/*-ui.mjs` liên quan. Dòng đầu mỗi tệp nói cách dùng. Chạy `finora-windows-ui` từ PowerShell sau khi đã build; nó tự đóng gói. Cả ba phần chạy cùng lúc được.
- Mốc hiện tại: 521 bài đơn vị đạt, 0 lỗi, 1 bỏ qua, và 35 bộ thử đạt.
- Bài mới không chờ bằng thời gian cố định, không cần mạng, không để lại tiến trình hay thư mục.
- Lỗi lúc có lúc không là lỗi thật. Không chạy lại tới khi đạt rồi báo đạt.

## 9. Giới hạn khi làm

- Chỉ dùng AI giả và dữ liệu bịa trong bài thử. Không để bài thử khởi động Codex, Claude, Gemini hay Antigravity thật. Thử thật cần chủ dự án đồng ý từng đợt.
- Không tắt Hub Windows đang chạy. Không đọc hội thoại thật, `.local`, thư mục khóa VPS hay hồ sơ thật ở `~/.codex`, `~/.claude`, `~/.gemini`. Có `.hub/MEMORY.md` thì được đọc phần quy tắc, không sửa, không chép, không đưa lên Git.
- Không `reset --hard`, `clean`, ép đẩy hay sửa lịch sử. Không đẩy lên `main`. Không triển khai, không chạm VPS, DNS, tường lửa. Claude Code làm phần phát hành.
- Không đổi biến môi trường của cả máy, không tự cài phần mềm vào máy, không tự bấm đồng ý quyền quản trị.
- Thêm gói phụ thuộc phải nêu lý do, giấy phép, dung lượng thêm vào gói Windows và cách khác đã xem xét.

## 10. Rủi ro lớn nhất

| Rủi ro | Cách xử lý |
| --- | --- |
| Laptop không có lớp cách ly đạt S2 | Biết ngay từ A1. Khi đó dừng C2 và báo chủ dự án chọn: cập nhật Windows và Codex, đồng ý thiết lập `elevated`, hoặc giữ mức chỉ đọc. Không hạ tiêu chuẩn S2. |
| Antigravity không làm được khi không có người bấm duyệt | Cho nó dùng công cụ tệp của Hub qua MCP. Vẫn không được thì nó soát và đọc, Codex viết, và ghi rõ là hạn chế của hãng. |
| Hãng đổi giao thức hoặc cờ lệnh | Hub hỏi khả năng lúc khởi động, thiếu thì tắt đúng tính năng đó. |
| Hạn mức cạn nhanh vì AI làm nhiều hơn | D1 đặt mức chừa lại và hiện phần đã dùng. |
| Kế hoạch lớn, làm dở nhiều phần | Mỗi đợt phát hành riêng. Không mở đợt mới khi đợt trước còn lỗi Nặng. |

## 11. Nguồn đã xem

- Codex trên Windows và các kiểu cách ly: <https://developers.openai.com/codex/windows>
- Giao thức `codex app-server`: <https://developers.openai.com/codex/app-server>
- Tạo ảnh, MCP, trình duyệt và Computer Use của Codex: <https://developers.openai.com/codex/image-generation>, <https://developers.openai.com/codex/mcp>, <https://developers.openai.com/codex/browser>, <https://developers.openai.com/codex/app/computer-use>
- Quyền, lớp cách ly và MCP của Antigravity: <https://antigravity.google/docs/permissions>, <https://antigravity.google/docs/sandbox>, <https://antigravity.google/docs/mcp>
- Lỗi lệnh chỉ đọc bị chặn trên Windows, do người dùng báo: <https://github.com/openai/codex/issues/9062>

Tài liệu hãng nói cho bản mới nhất. Bản cài trên máy có thể khác, nên A1 mới là căn cứ cuối.
