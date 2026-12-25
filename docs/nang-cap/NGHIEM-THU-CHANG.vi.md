# Nghiệm thu chặng 1

Biên bản mới nhất ở trên. Mã lỗi đánh số tiếp, không dùng lại.

# Phiên 5

25/12/2026 · Claude Code · `dab3f71..b34486a` trên `nang-cap` và `nang-cap-tiep`, cộng phần sửa khi nghiệm thu

## Kết luận: đạt phần lớn, phát hành sau khi sửa

Chín gói đều có mã chạy được và giữ đúng ranh giới của ba mức quyền. Hai lượt soát riêng không tìm thấy đường nào để AI, tệp dự án, VPS hay máy khác tự nâng quyền, tự duyệt lệnh hoặc ghi ra ngoài bản sao. Bản `b34486a` còn mười lỗi chặn phát hành (N23 tới N32). Tất cả đã sửa ở đây.

Bốn phần của đích chưa đạt và chuyển sang phiên 6: điều khiển máy tính và chụp cửa sổ, SQL ngoài vài mẫu câu đơn giản, chạy lệnh khi không có Docker Desktop, kho Git đã `clone`.

## Đã kiểm tra

Trên bản sao sạch, dữ liệu bịa, AI giả.

| Phép thử | Kết quả |
| --- | --- |
| `tsc`, `vite build`, `enterprise/build.mjs` | Đạt |
| `node --test tests/*.test.mjs` | 818 đạt, 0 hỏng, 2 bỏ qua (E5 và MCP Docker thật). Một bài hỏng lúc dọn thư mục tạm khi máy bận, chạy riêng đạt 3 trên 3 |
| `finora-windows-ui.mjs` | `package`, `connect`, `stay`, `update` đạt. `upgrade` đạt cả tự động và mở tay, từ `5f450c8`, `2f42c62` và `c9f2323` |
| Giao diện | 16 nhóm `web-layout`, 10 nhóm `local`, 27 lượt của các bộ còn lại đều đạt, có bộ mới `owner-decides-ui` |
| ERP giả đi trọn đường | Giao việc, duyệt, viết, thử, lưu, hoàn tác trên hai máy. Tệp trong `Library`, mã Windows-1258, `Web.config` có mật khẩu, nhật ký đang ghi |
| SQL trên LocalDB tạm | Đọc cấu trúc, đọc, sửa có duyệt, từ chối, hoàn lại. Máy chủ tạm đã xóa |
| Dữ liệu riêng trong các lượt ghi mới | Không thấy email, tên máy, đường dẫn riêng, khóa |

Chưa thử: Codex, Claude và Antigravity thật, SQL Server cài thường (mới thử LocalDB), Docker thật, ổ đĩa đầy.

## Claude Code đã sửa khi nghiệm thu

Lỗi chặn phát hành, mỗi chỗ có bài thử trong `disk-return`, `owner-decides`, `disk-project`, `catalog` hoặc `sql`.

- **N23 · Mất tệp khi lưu hỏng giữa chừng.** Một tệp đang bị khóa làm lần lưu quay lại, tệp kế tiếp cũng bị khóa thì bản dự phòng bị xóa luôn. Nay trả lại từng tệp, còn sót thì giữ bản trước và nêu tên. Máy tắt giữa chừng thì lần bấm **Lưu** hoặc **Bỏ** sau tự trả lại trước.
- **N24 · Một tệp đang mở hoặc nhật ký đang ghi chặn cả dự án.** Nay chỉ tệp đó đứng ngoài, có nêu lý do. Lúc lưu chỉ so tệp trong vùng duyệt và tệp bài thử dùng.
- **N25 · Mật khẩu trong `Web.config` tới AI.** Chưa che dạng `key="DbPassword" value="…"`, `<value>`, `<password>`, `validationKey`. Nay che hết các dạng này.
- **N26 · Hub đứng khi lưu tệp dài kiểu Windows.** Tệp 1 MB mất 33 giây. Nay dưới 1 giây.
- **N27 · Thư mục `Library`, `Temp`, `Intermediate` biến mất không báo.** Bản `c9f2323` thấy được. Nay chỉ bỏ khi nằm cạnh dự án Unity hoặc Unreal.
- **N28 · Hoàn tác kẹt.** Unity hay bản dựng đặt thêm tệp vào thư mục mới thì hoàn tác hỏng hết. Nay thư mục đó ở lại, tệp vẫn được trả về.
- **N29 · Hoàn tác sau Toàn quyền là tất cả hoặc không gì.** Đổi chữ hoa một tên tệp là mất đường về. Nay làm từng tệp, tệp chủ dự án đã sửa thì hỏi rồi mới bỏ qua.
- **N30 · AI soát không đồng ý thì không lưu được.** Đây nhiều khả năng là lý do lượt Codex thật lúc 11:01 không lưu được: kiểm thử đạt nhưng hết lượt soát. Nay chủ dự án bấm **Xem và lưu**, đọc ý phản biện, rồi **Vẫn lưu**. Chỉ mở khi kiểm thử đạt trên đúng các tệp đó.
- **N31 · Codex không tìm web được nữa.** `c9f2323` không chặn. Nay giữ như cũ cho tới khi chủ dự án tự chọn.
- **N32 · SQL Server cài trên máy không kết nối được** vì đòi chứng chỉ. Nay máy này không cần, máy chủ khác có ô chọn tin chứng chỉ tự ký.

Sửa thêm:

- Cửa sổ **Toàn quyền** chỉ khóa dự án của nó. Codex và Claude trong cửa sổ đó dùng hồ sơ Windows của chủ dự án, nên có cấu hình Git, NuGet, Unity.
- Dự án nhiều tệp không làm Hub đứng khi lập bản thử. Mốc của Toàn quyền chịu được dự án hàng trăm MB.
- Tệp chữ trên 20 MB đi cùng bản sao như ảnh. Chữ Việt mã Windows-1258 tìm và sửa được bình thường.
- Tệp nguồn tên `Password.vb`, `ChangePassword.aspx` không còn bị coi là nơi cất khóa.

## Còn lại, không chặn phát hành

- Hoàn tác sau Toàn quyền không gồm `.env`, `.gitignore`, `bin`, `obj`, `build`, `.sqlite`, `.bak`. Màn hình đã nói rõ.
- Bản sao của dự án đã bỏ liên kết chưa được dọn. Mốc của Toàn quyền tốn khoảng gấp đôi dung lượng dự án.
- Tệp nguồn có mật khẩu viết thẳng trong mã vẫn bị giữ lại cả tệp, giống bản cũ.
- Claude và Codex thật với đường bản nháp mới: **Chờ thử thật**.

## Phiên 6 · Phần còn thiếu của đích

Luật soát và điều kiện nghiệm thu giữ như phiên 5. Bản so sánh là bản phát hành sau phiên 5. Làm theo thứ tự.

| Gói | Việc | Xong khi |
| --- | --- | --- |
| M1 | SQL đủ dùng cho ERP: `JOIN`, `ORDER BY`, `TOP`, `COUNT`, `SUM`, `WHERE` với phép so sánh, tên có dấu, sửa nhiều cột, xem định nghĩa view, procedure, trigger. Thẻ chờ lâu hơn 90 giây. Tài khoản chỉ đọc do SQL Server xác nhận thì câu đọc không cần duyệt từng câu | Mười câu ERP mẫu chạy trên LocalDB. Mọi câu ghi vẫn phải duyệt |
| M2 | Điều khiển máy tính và chụp cửa sổ theo [DIEU-KHIEN](DIEU-KHIEN.vi.md). Chủ dự án chọn ứng dụng, thấy đang điều khiển, dừng ngay được | AI giả mở một ứng dụng thử, bấm, gõ, chụp. Ngoài ứng dụng đã chọn thì bị chặn |
| M3 | Chạy lệnh khi không có Docker: đo lại vùng cách ly của Windows sau khi chủ dự án cập nhật Codex. Chưa đạt thì hướng dẫn cài Docker ngay trong thẻ | Có số đo với đối chứng |
| M4 | Git thật: kho đã `clone`, đã `gc`, có `.gitattributes`. Đọc bằng `git.exe` khi đã tắt hook và cấu hình lạ | Ba loại kho đều xem được lịch sử và tạo được nhánh khi lưu |
| M5 | Trang web động: chạy máy chủ thử của dự án, AI xem, bấm, gõ và chụp | Web Vite mẫu |
| M6 | MCP có khóa và có mạng, chủ dự án duyệt từng máy chủ, khóa cất trên máy | MCP giả cần khóa |
| M7 | Khi bản nháp thật không xong thì ghi lại lý do dừng, để chủ dự án và phiên sau đọc được | Lượt giả dừng vì ba lý do khác nhau, mỗi lý do đọc được |
| M8 | Antigravity viết bản nháp nếu bản mới tắt được công cụ mạng riêng. Chưa được thì ghi lý do | Số đo |

---

# Phiên 4

25/12/2026 · Claude Code · nhánh `nang-cap`, `eb98cb9..6638792`, cộng bốn sửa khi nghiệm thu

## Kết luận: đạt, phát hành

Đủ năm điều kiện của phiên 4. Codex trên máy tự đọc, sửa, chạy thử, thấy lỗi và sửa tiếp trong một lượt. Chủ dự án xem khác biệt rồi bấm **Lưu** hoặc **Bỏ**. Chạy lệnh tùy ý (mức 2) vẫn khóa, vì vùng cách ly của Windows chưa chặn được DPAPI và chưa chứng minh được DNS, `127.0.0.1`.

## Đã kiểm tra

Trên bản sao sạch, dữ liệu bịa, AI giả.

| Phép thử | Kết quả |
| --- | --- |
| `tsc`, `vite build`, `enterprise/build.mjs` | Đạt |
| `node --test tests/*.test.mjs` | 717 đạt, 0 hỏng, 1 bỏ qua (E5, như cũ) |
| `finora-windows-ui.mjs` | `connect`, `stay`, `update`, `package` đạt. `upgrade` đạt cả tự động và mở tay, từ `5f450c8` và từ `2f42c62` |
| Giao diện | 16 nhóm `web-layout` (295 màn hình), 10 nhóm `local`, 13 bộ còn lại đều đạt. `aside` của `crew-ui` hỏng một lần khi máy bận, xem dưới |
| Dữ liệu riêng trong 19 lượt ghi mới | Không thấy email, tên máy, đường dẫn riêng, khóa |
| Hai lượt Codex thật (L5) | Đọc mã của phép thử và nhật ký. Codex chạy, chủ dự án tự đăng nhập. Claude Code không chạy lại |

`aside` cho AI giả trả lời trước khi tin nhắn riêng tới phòng, giống lỗi Codex đã sửa ở `talk`. Nay hai bài dùng chung cách đợi, 12 trên 12 cảnh đạt khi máy vẫn bận.

## Claude Code đã sửa khi nghiệm thu

Mỗi chỗ có bài hỏng trước, đạt sau. Ba chỗ đầu làm mất việc `2f42c62` làm được.

- **N19:** tệp cấu hình như `.eslintrc.json` bị chặn theo dấu chấm đầu tên. Nay theo `pathIssue` như cũ, `.env`, `.mcp.json` và thư mục ẩn vẫn bị chặn. Việc này đã được ghi ở "Khác biệt", nhưng luật là giữ nguyên.
- **N20:** bài thử ngoài vùng cần tệp phụ thì thành "Chưa kiểm thử". Nay bản chạy thử có thêm mọi tệp mà bài thử nhắc tới, và thẻ duyệt nêu tên chúng. AI soát lại thấy cả dự án để tìm chỗ bị ảnh hưởng. Công cụ của người viết vẫn chỉ trong vùng.
- **N21:** bấm **Lưu** xong thì bộ nhớ chung không có ghi nhận, các cuộc trò chuyện khác vẫn tưởng chưa làm. Khi bản nháp chưa lưu, AI ở tin sau cũng không biết. Bấm **Lưu** trên trang web cho bản nháp của máy khác thì báo lỗi khó hiểu, nay nói mở Hub Windows ở máy nào.
- **N22:** lưu hoặc hoàn tác hơn 25 tệp thì chốt an toàn của đồng bộ giữ lại, các máy khác không nhận được và lượt sửa sau bị chặn. Bản cũ tối đa 20 tệp nên không gặp. Nay điều chủ dự án vừa bấm đi thẳng lên VPS, thay đổi hàng loạt từ nơi khác vẫn phải hỏi.
- Thẻ duyệt viết ngắn hơn. Trang hướng dẫn có bước **Lưu** hoặc **Bỏ**.

## Còn lại, không chặn phát hành

- Chỉ dự án chạy được `node --test` mà không cần `node_modules` mới tự thử được. Dự án khác vẫn sửa được, thẻ ghi "Chưa kiểm thử" kèm lý do.
- Máy khác nhận hơn 25 tệp đổi cùng lúc thì vẫn hỏi trước khi ghi vào thư mục của máy đó. Đây là chốt an toàn có sẵn.
- Bản gốc có tệp nào đổi trước khi bấm **Lưu** thì phải lập lại kế hoạch, kể cả khi tệp đó không nằm trong bản nháp.
- Chưa thử trọn đường bằng Codex thật từ tin nhắn tới nút **Lưu** trên Hub đã cài. L5 mới thử phiên viết và công cụ.
- Danh sách "Để sau" trong [bàn giao](TRANG-THAI.vi.md) giữ nguyên, trừ R180 đã xong ở N19.

## Phiên 5 · Mở hết khả năng của AI trên máy

**Đích.** Chủ dự án dùng Hub cho dự án game lớn, ERP nhiều thư mục và SQL Server, chạy trên máy của mình. AI phải dùng được khả năng gốc của nó: đọc cả dự án, sửa, chạy lệnh, xem màn hình, điều khiển ứng dụng, làm việc nhiều giờ. Chủ dự án là người bật từng khả năng cho từng dự án.

Bản đang dùng để so sánh là `c9f2323`. Mọi thứ bản đó làm được phải còn nguyên.

### Chủ dự án đã quyết ngày 25/12/2026

- Xử lý hết các hạn chế còn lại, không chỉ cho game. Có ERP, SQL Server, điều khiển máy tính, chụp màn hình và tính năng riêng của từng AI.
- Claude trong Hub đăng nhập được nhiều tài khoản.
- Q5 đổi: điều khiển máy tính được làm trong phiên này, không chờ đợt A tới F.

### Đổi cách làm

Phiên 4 để Hub tự làm lại từng công cụ cho AI. Cách đó không theo kịp mọi loại dự án. Từ phiên này:

1. **AI làm trên một bản sao thật của thư mục dự án trên đĩa**, không phải danh sách 600 tệp chữ gửi trong tin nhắn.
2. **AI dùng công cụ gốc của nó** trong mức quyền của dự án. Hub giữ ranh giới, xem khác biệt, lưu và hoàn tác.
3. **Khả năng mà AI không có sẵn thì Hub cấp qua một MCP nội bộ dùng chung cho cả ba**, ví dụ SQL Server và cửa sổ ứng dụng.

Ba mức quyền, chọn theo dự án và theo máy, thay cho A2 cũ:

| Mức | AI được làm | Ranh giới |
| --- | --- | --- |
| **Chỉ đọc** | Đọc, tìm, đề xuất | Như hiện nay |
| **Bản nháp** (mặc định khi sửa) | Mọi thứ trong bản sao, kể cả chạy lệnh | Lệnh chạy trong lớp cách ly đã đo. Đủ S1 tới S10. Chủ dự án bấm **Lưu** |
| **Toàn quyền** | Làm thẳng trong thư mục thật, dùng mọi công cụ gốc, mở Unity, Visual Studio và chương trình khác | Không cách ly. Chủ dự án tự bật cho từng dự án, nhập mật khẩu, đọc cảnh báo. Hub chụp lại dự án trước mỗi việc để **Hoàn tác** |

**Toàn quyền** không có S1, S2, S3 và S6, và màn hình phải nói thẳng: "AI có thể đọc và sửa mọi thứ trên máy này, kể cả ngoài dự án." AI, tin nhắn, tệp dự án hay trang web từ xa không bật được mức này. Bản cập nhật không tự nâng mức của dự án cũ.

**Luôn hỏi, ở mọi mức:** sửa hoặc xóa dữ liệu trong cơ sở dữ liệu thật; gửi tin, gửi thư, đăng, mua, thanh toán; `git push`; xóa ngoài thư mục dự án. Nhập mật khẩu, mã xác minh và bấm hộp quyền quản trị là việc của chủ dự án. Ở **Toàn quyền**, Hub chỉ chắc chắn chặn được việc đi qua công cụ của Hub, nên phải ghi rõ điều đó, không hứa hơn.

### Claude Code đã đo ngày 25/12/2026

| Phép thử | Kết quả |
| --- | --- |
| Tệp ERP qua `pathIssue` | Bị ẩn: `.vb`, `.vbproj`, `.aspx`, `.cshtml`, `.razor`, `.xaml`, `.resx`, `.config`, `.pas`, `.dfm`, `.rpt`, `.bat`, `.cmd`, `.psm1`, `.csv`. Thấy được: `.cs`, `.sql`, `.csproj`, `.sln` |
| Tệp game | Bị ẩn: `.unity`, `.prefab`, `.gd`, `.tscn`, `project.godot`, `.shader`, `.hlsl`, `.glsl`, `.uproject` và mọi ảnh, âm thanh, mô hình |
| Tệp tiếng Việt mã Windows-1258 | Bị ẩn, "Không phải văn bản UTF-8" |
| Tệp có chuỗi kết nối kèm mật khẩu | Bị ẩn cả tệp, nên AI không sửa được `Web.config` |
| Trần của luồng sửa | 600 tệp, 3 MB, mỗi tệp 400 KB (`server/files.mjs`). Danh mục đọc 20.000 tệp của B2 chưa nối vào luồng sửa |
| Lớp cách ly `elevated` của Codex trên laptop | Hai tài khoản Windows riêng cho lệnh đã có trên máy, nhưng Codex báo `updateRequired`. **Chưa đo được lệnh nào** |
| Docker Desktop | Đã cài, đang tắt |
| SQL Server, `sqlcmd`, LocalDB, .NET SDK, Git, Python | Có trên laptop. Không đọc cơ sở dữ liệu nào |
| `node_modules` là lối tắt **trong** bản nháp | **Bài thử ghi được vào gói thật** dù có `--permission`. Không dùng |
| Lối tắt đặt **trên một bậc**, chỉ cho đọc | `react`, `zod`, `express` chạy. Ghi vào gói, đọc cạnh gói, tạo lối tắt, chạy `cmd` đều bị chặn. Xóa bản nháp không mất gói |
| `vite`, `esbuild`, `worker_threads` dưới `--permission` | Bị chặn |

### Các gói việc

Làm theo thứ tự. **Mỗi gói phải phát hành được một mình.** Xong gói nào thì chạy phần kiểm thử của gói đó, ghi "Phát hành được tới `<commit>`" vào TRANG-THAI, rồi làm gói kế tiếp. Gói đang dở không được làm hỏng gói đã xong: khả năng chưa xong thì chưa hiện trên giao diện.

| Mã | Gói | Xong khi |
| --- | --- | --- |
| K1 | Nhiều tài khoản Claude | Hai tài khoản Claude giả cùng đăng nhập, trả lời song song, không lẫn phiên |
| K2 | Đọc và sửa cả dự án lớn | Dự án mẫu 30.000 tệp: tìm, sửa, xóa, đổi tên, lưu, hoàn tác |
| K3 | Chạy lệnh an toàn | Lệnh chạy cách ly đạt S1, S2, S3, S7 bằng số đo, hoặc có lý do đo được vì sao không |
| K4 | Mọi AI viết, ba mức quyền | Codex, Antigravity, Claude cùng làm trọn một việc mẫu ở **Bản nháp** và **Toàn quyền** |
| K5 | SQL Server | Đọc cấu trúc, truy vấn, đề xuất thay đổi, duyệt, chạy, trên LocalDB thật với dữ liệu bịa |
| K6 | Việc dài | Một việc nhiều giờ chạy trọn, tắt máy giữa chừng vẫn làm tiếp |
| K7 | Công cụ thêm | Tìm web, MCP và kỹ năng theo dự án |
| K8 | Nhìn và điều khiển | Gửi ảnh cho AI, chụp cửa sổ, thử trang web, điều khiển ứng dụng |
| K9 | Git và sản phẩm | Xem lịch sử, nhánh, commit. Giao ảnh, Word, Excel, ZIP |

**K1 · Nhiều tài khoản Claude.** Quy định của Anthropic đọc ngày 25/12/2026: [cho phép người dùng đăng nhập gói của mình vào chương trình Claude Code nguyên bản](https://code.claude.com/docs/en/legal-and-compliance), không cho ứng dụng khác tự làm đăng nhập Claude.ai, giữ hay chuyển phiên. [Mỗi tài khoản một `CLAUDE_CONFIG_DIR`](https://code.claude.com/docs/en/authentication) là cách được tài liệu hướng dẫn. Vì vậy:

- Hub mở `claude.exe` nguyên bản với `auth login`, trong nhà riêng của từng tài khoản. Chủ dự án đăng nhập trên trang của Anthropic.
- Hub chỉ hỏi `auth status --json`. **Không đọc, chép, đồng bộ hay gửi tệp phiên**, không dùng `setup-token`. Không đưa đăng nhập gói Claude lên VPS hay trang web.
- Bỏ chỗ chỉ nhận khóa API: `server/engine.mjs` ("Dùng khóa API riêng của bạn"), `src/settings-connect.tsx`, `agent/desk.mjs`. Khóa API vẫn dùng được như cũ. Tài khoản Claude dùng gói được vào nhóm tự chọn (H34).
- Hết hạn mức thì báo và để chủ dự án chọn tài khoản khác. Không tự nhảy tài khoản Claude, vì quy định không nói rõ điều này.
- Đăng xuất, đăng nhập lại, đổi tên, xóa, hai tài khoản cùng lúc và phiên hết hạn đều phải có bài thử.

**K2 · Đọc và sửa cả dự án lớn.**

- Mỗi dự án có một bản sao trên đĩa, lần đầu chép đủ, các lần sau chỉ chép phần đổi. Không chép thư mục tự sinh như `Library`, `Temp`, `obj`, `bin`, `node_modules`, `.vs`, `DerivedDataCache`, trừ khi việc cần. Trên 10 GB thì nói dung lượng và hỏi trước. Phải đo thời gian với 30.000 tệp và 5 GB.
- Nhận mọi loại tệp. Chữ thì đọc, sửa và so khác biệt được. Nhị phân thì thấy tên, cỡ, thay được, xem trước được nếu là ảnh.
- Tệp không phải UTF-8 (Windows-1258, 1252, UTF-16) được đổi sang UTF-8 trong bản sao, khi lưu đổi về đúng bảng mã, BOM và kiểu xuống dòng cũ. Không đổi về y nguyên được thì không cho sửa tệp đó và nói lý do.
- Tệp có mật khẩu như `Web.config`: ở **Bản nháp**, AI thấy bản đã che giá trị. Khi lưu, Hub giữ giá trị thật. AI sửa đúng dòng bị che thì hỏi chủ dự án.
- Xóa, đổi tên, chuyển và tạo thư mục được, hiện riêng trong **Xem thay đổi**, hoàn tác được.
- Trần làm việc tách khỏi trần đồng bộ. Phần không đồng bộ lên VPS vẫn sửa và lưu trên máy được, và trang nói rõ phần nào chỉ có ở máy này.
- **Lưu** khi tệp khác vừa đổi: chỉ chặn nếu tệp trong bản nháp đã đổi. Tệp khác đổi thì ghép và chạy thử lại.
- Trần 500 tệp đổi của phiên 4 thành mức cảnh báo, không chặn.

**K3 · Chạy lệnh an toàn.** Đo theo thứ tự này, dừng ở cách đầu tiên đạt:

1. **`elevated` của Codex.** Lệnh chạy bằng tài khoản Windows khác, nên có thể không giải mã được DPAPI của chủ dự án và chặn được mạng theo tài khoản. Đây là giả thuyết. Tìm cách hết `updateRequired`. Cần quyền quản trị thì báo để chủ dự án tự bấm một lần.
2. **Docker** không mạng, chỉ gắn bản sao. Hợp với Node, Python, .NET bản mới. Không chạy được chương trình chỉ có trên Windows.
3. Không cách nào đạt: dùng `--permission` như hiện nay với `node_modules` đặt trên một bậc, và nói rõ dự án nào chỉ thử được ở **Toàn quyền**.

Mồi phải đo kèm đối chứng: đọc và ghi ngoài vùng, DPAPI, thư mục của Hub, phiên của AI, TCP, DNS, `127.0.0.1`, ống, tiến trình con sau khi dừng. Đạt rồi thì mọi AI chạy lệnh qua **một cửa chung** đó. Mạng tắt mặc định. Công tắc **Cho tải gói** mở mạng cho đúng lệnh cài gói, có thẻ duyệt ghi tên gói. Phải chạy được: `npm test`, Vitest, `npm run build`, `dotnet build`, `dotnet test`, `pytest`.

**K4 · Mọi AI viết, ba mức quyền.**

- Làm bảng khả năng gốc của Codex, Antigravity, Claude Code theo đúng phiên bản trên máy: sửa tệp, lệnh, web, ảnh, trình duyệt, điều khiển máy tính, MCP, kỹ năng, trợ lý phụ. Lấy từ trợ giúp, giao thức và phép thử, không theo trí nhớ. Khả năng nào có thì mở theo mức quyền, không có thì ghi không có.
- **Bản nháp:** AI làm trong bản sao. Lệnh đi qua cửa chung của K3. AI nào có công cụ lệnh riêng mà không cách ly được thì tắt công cụ đó và dùng cửa chung.
- **Toàn quyền:** chạy AI trong thư mục thật với quyền gốc của nó. Trước mỗi việc Hub làm mới bản sao của K2 để làm mốc hoàn tác. Trong lúc làm, đồng bộ không được ghi đè tệp AI đang sửa.
- Nhiều người viết: mỗi người một bản sao, Hub ghép, trùng chỗ thì giao một người gộp. Người soát khác người viết, ưu tiên khác hãng.
- Bỏ các chỗ ghi cứng Codex: `agent/team-plan.mjs`, `server/team-build.mjs`, `server/brief.mjs`, `src/live.tsx`, `src/guide-words.ts`. Codex cũ và VPS giữ luồng của `c9f2323`.
- Mọi quyết định quyền đi qua một nơi trong mã. Không nhận ra thì là không được.

**K5 · SQL Server.**

- Chủ dự án thêm kết nối trong Cài đặt: máy chủ, cơ sở dữ liệu, tài khoản Windows hoặc SQL, nhãn **Thử** hoặc **Thật**. Mật khẩu chỉ nằm trên máy, mã hóa. Không đưa cho AI, không vào nhật ký, VPS hay git.
- Công cụ cho AI: xem cấu trúc (bảng, cột, khóa, view, thủ tục), truy vấn đọc, đề xuất thay đổi.
- Quyền đọc phải do chính tài khoản SQL bảo đảm, không dựa vào lọc câu lệnh. Kết nối ghi được thì Hub nói rõ và đưa sẵn lệnh tạo tài khoản chỉ đọc để chủ dự án tự chạy. Chưa có tài khoản chỉ đọc thì mỗi truy vấn đều phải duyệt.
- Mỗi kết quả tối đa 200 dòng, 100 KB, có giờ hết hạn. Nói rõ dữ liệu trong kết quả được gửi cho hãng AI. Che được cột theo tên.
- Thay đổi dữ liệu hoặc cấu trúc: thẻ duyệt ghi câu lệnh nguyên văn, cơ sở dữ liệu, số dòng dự kiến. Chạy trong giao dịch, số dòng khác dự kiến thì trả lại. Cơ sở **Thật** hỏi từng lần. Câu không hoàn tác được thì nói rõ.
- Nội dung trong bảng là dữ liệu, không phải lệnh cho AI.
- Thử trên một phiên bản LocalDB tạo riêng, tên ngẫu nhiên, dữ liệu bịa, xong thì xóa. **Không nối tới SQL Server có sẵn trên máy.**

**K6 · Việc dài.** Theo D1 tới D4: tới 8 giờ hoặc tới khi xong, hàng chờ, mốc, **Làm tiếp** sau khi tắt máy hay cập nhật, thông báo Windows. Ba vòng không tiến triển thì dừng và báo. Hết hạn mức thì giữ bản nháp, Codex và Antigravity chuyển được cho nhau. Hub không tự cập nhật khi đang có việc.

**K7 · Công cụ thêm.** Theo F3 và E của A2: tìm web bật theo dự án; thêm MCP và kỹ năng theo dự án cho cả ba AI, hiện lệnh khởi chạy trước khi bật, nội dung đổi thì duyệt lại, khóa của công cụ nằm trong kho khóa.

**K8 · Nhìn và điều khiển.** Theo B3, B4, F2, G1:

- Dán và gửi ảnh cho AI. Ảnh AI tạo ra hiện trong phòng.
- Trình duyệt riêng, hồ sơ trống, để thử trang đang làm: mở, bấm, chụp, đọc lỗi.
- Chụp và điều khiển cửa sổ: hỏi theo từng ứng dụng, luôn có dải "AI đang điều khiển", chạm chuột hoặc Esc là dừng. AI có sẵn khả năng này thì dùng của nó, không có thì Hub cấp qua MCP.
- Không điều khiển trình quản lý mật khẩu, ngân hàng, cài đặt bảo mật, hộp quyền quản trị và chính Hub.

**K9 · Git và sản phẩm.** Theo F1, E1, E2. Không tự `push`.

### Luật soát

- Chỉ chặn khi: hỏng thứ người dùng chạm tới, vi phạm ranh giới của mức quyền đang mở, hoặc mất việc mà `c9f2323` làm được. Còn lại ghi "Để sau".
- Antigravity soát sau mỗi gói, tối đa hai vòng cho mỗi lỗi. Không cần vòng chung cho cả phiên, trừ khi hai gói cùng đổi một chỗ.
- Khác biệt so với `c9f2323` là lỗi phải sửa, không phải chỗ để ghi chú.
- Antigravity viết trong Hub không liên quan tới việc Antigravity soát mã ở đây.

### Điều kiện nghiệm thu từng gói

1. Đi trọn đường thật từ tin nhắn tới kết quả với chương trình giả, và chạy từ gói Windows.
2. Toàn bộ kiểm thử đạt, không bài nào bị bỏ hay làm yếu. Cập nhật được từ `5f450c8` và `c9f2323`.
3. Số đo ghi trong KET-QUA-DO. Phần cần tài khoản thật mà chưa thử thì ghi **Chờ thử thật**.
4. Việc mẫu theo loại dự án: một game Godot hoặc Unity giả, một ERP .NET có tệp mã cũ và `Web.config`, một web Vite. Dự án bịa hết.

---

# Phiên 3

24/12/2026 · Claude Code · nhánh `nang-cap`, `0261adc..14781dd`, cộng ba sửa nhỏ khi nghiệm thu

## Kết luận: đạt, phát hành

Đủ bốn điều kiện của phiên 3. N10 tới N18 đã hết. So với bản đang dùng, bản này đọc được dự án lớn, nhận nhiều tệp trong một tin, đọc Word, Excel, PowerPoint, CSV, và không mất việc gì trước đó làm được.

## Đã kiểm tra

Trên bản sao sạch, dữ liệu bịa, AI giả.

| Phép thử | Kết quả |
| --- | --- |
| `tsc`, `vite build`, `enterprise/build.mjs` | Đạt |
| `node --test tests/*.test.mjs` | 699 đạt, 0 hỏng, 1 bỏ qua (E5, như cũ) |
| `finora-windows-ui.mjs` | `connect`, `stay`, `update`, `package` đạt |
| `finora-windows-ui.mjs upgrade`, gói `5f450c8` lên bản này | Đạt cả tự động và mở tay |
| Giao diện | 16 nhóm `web-layout`, 10 nhóm `local`, `hybrid-ui work` ba lần liền và 12 bộ còn lại đều đạt. `panes` hỏng lần đầu, xem dưới |
| Dự án hơn 700 tệp qua đường khởi động thật | AI giả nhận đúng nội dung tệp cần tìm |
| Biến môi trường khi mở AI trên Windows, so với `5f450c8` | Giống hệt |

`panes` đo ô nhắn ở 320 px khi thanh bên đang thu lại. Bố cục thật đúng. Bài thử nay đợi thanh bên đóng, đạt bốn lần liền. Bản phiên 2 cũng hỏng như vậy khi chạy lại, nên không phải lỗi của phiên 3.

## Claude Code đã sửa khi nghiệm thu

Ba chỗ sau được xếp "để sau" hoặc "chờ thử thật", nhưng trái luật "giữ y nguyên những gì `5f450c8` làm được". Mỗi chỗ có bài hỏng trước, đạt sau.

- **R171:** gửi riêng `auth.ts`, `key-utils.ts`, `tokens.css`, `.gitignore` lại được. Tên chứa khóa như `.env`, `auth.json`, `id_rsa` vẫn bị chặn, nội dung vẫn được kiểm tra.
- **R172:** dự án nhỏ có `.gitignore` hoặc ảnh thì Antigravity lại nhận sẵn mọi tệp ở lượt đầu. Hầu hết dự án đều có `.gitignore`, nên đây không phải lỗi hiếm.
- **N17:** trả `USERNAME`, `USERDOMAIN`. Tên tài khoản Windows vẫn nằm trong các đường dẫn, nên bỏ hai biến không giấu được gì mà thêm rủi ro. Vẫn bỏ `--disable-slash-commands`, vì Codex đã gọi Antigravity 1.6.4 thật bằng đúng bộ cờ mới qua các vòng soát 52 tới 56.
- Trang hướng dẫn ghi đúng cách gửi tệp mới.

## Còn lại, không chặn phát hành

- Chưa có AI thật nào trả lời qua Hub bản này. Chủ dự án nhắn thử một câu cho mỗi AI sau khi cài, hỏng thì trả về bản trước.
- PDF có `/ToUnicode` hoặc `/ObjStm`, tức phần lớn PDF, chưa đọc được. Hub báo đúng lý do (R168).
- Ảnh chưa đưa cho AI. Máy ghép chưa nhận tệp gửi kèm (R45).
- R71, R104, R166, R167, R169, R170, R173, R184, R185.

## Phiên 4 · Codex tự sửa và tự thử trong bản nháp

**Đích.** Chủ dự án giao một việc sửa mã trên laptop. Codex tự đọc, sửa, chạy kiểm thử, thấy lỗi và sửa tiếp trong một lượt. Chủ dự án xem khác biệt rồi bấm **Lưu** hoặc **Bỏ**. Lưu rồi vẫn bấm **Hoàn tác** được.

Bản đang dùng để so sánh là `2f42c62`. Phần này thay cho mô tả "Phiên 4" ở biên bản phiên 2.

### Hướng làm

Hub giữ mọi việc đọc, ghi và chạy. Codex chỉ gọi công cụ do Hub đưa.

- **Dùng lại luồng đang có.** `server/team-build.mjs` đã có kế hoạch chờ duyệt, bản sao để đối chứng, kiểm thử, soát chéo, bản nháp, lưu và hoàn tác. Chỉ thay bước người viết trả JSON. Không nối `history`, `decision`, `rehearsal`, `work-team`, `project-checks`, `src/decision.tsx`, `src/rehearsal.tsx`. Được lấy `tree` và `differences` từ `agent/workbench.mjs` nếu cần.
- **Công cụ của Hub.** Mã nguồn công khai của `openai/codex` đọc ngày 24/12/2026 có `thread/start.dynamicTools`, và `isolatedDynamicTools` để mở phiên không có công cụ sẵn, MCP hay chỉ dẫn thừa hưởng. Bản cũ có thể bỏ qua trường này, nên phải thấy `isolatedDynamicTools: true` trong câu trả lời rồi mới làm tiếp. Bản cài trên máy có thể khác, phải kiểm tra ở L1.
- **Lệnh chạy ở phiên khác.** Lệnh chạy bằng `command/exec` trong một app-server riêng, nhà trống, không có phiên đăng nhập. Như vậy phiên của Codex không nằm cùng chỗ với lệnh, và dùng được kết quả đo `command/exec` của phiên 2.

| Mức | Codex được làm | Điều kiện mở |
| --- | --- | --- |
| 1 | Đọc, tìm, sửa trong bản nháp và gọi **chạy kiểm thử** bằng `agent/desk-run.mjs` như hiện nay | Không cần đo thêm, vì Hub đang chạy đúng kiểm thử này |
| 2 | Thêm **chạy lệnh** trong bản nháp, không mạng | L1 đạt đủ trên đúng phiên bản Codex và Windows của máy |

**Mức 1 phát hành được một mình.** L1 không đạt thì khóa mức 2, ghi lý do, và vẫn hoàn thành phiên này.

### Việc phải làm

| Mã | Việc | Xong khi |
| --- | --- | --- |
| L1 | Dò, không tài khoản | Biết bản Codex trên máy có hai trường trên không. Bảng đo MXC đủ đối chứng, xem dưới |
| L2 | Phiên viết bằng công cụ của Hub, mức 1 | Codex giả sửa 60 tệp ở 5 thư mục, chạy kiểm thử, nhận lỗi, sửa tiếp, đạt trong **một** lượt. Đi qua `desk.launch` thật |
| L3 | Chạy lệnh, mức 2 | Đủ S1, S2, S3, S7, S8, S10 qua đường thật. Mỗi lần mở phiên phải dò nhanh lại, thiếu một điều thì lùi về mức 1 |
| L4 | Màn hình | Thẻ duyệt, tiến trình, kết quả, **Xem thay đổi**, **Lưu**, **Bỏ**, **Hoàn tác** |
| L5 | Thử với một tài khoản Codex thật | Dự án mẫu có ba lỗi, một lỗi chỉ lộ khi chạy. Codex tự sửa đạt hai lần trên hai lần |
| L6 | Kiểm thử, soát, bàn giao | Mục 8 của kế hoạch, cập nhật từ `5f450c8` và từ `2f42c62` lên bản này |

**L1.** Phiên 2 thấy Node không chạy được trong vùng, nên mạng, DNS và ống chưa đo được. Khả năng cao là do đường dẫn: Node cài qua nvm nằm sau một liên kết, bộ dò chỉ cấp quyền đọc cho đường dẫn liên kết, còn tệp thật ở thư mục khác. Thử `realpathSync(process.execPath)`, hoặc chép `node.exe` vào vùng chương trình chỉ đọc. Node cũng hỏi thông tin các thư mục cha của tệp chính, nên thử `--preserve-symlinks-main --preserve-symlinks`. Đây là giả thuyết, phải đo.

Phải có kết quả kèm đối chứng cho: Node chạy được `node --test` trong vùng; đọc và ghi ngoài vùng; thư mục dữ liệu của Hub; mồi phiên đăng nhập; biến môi trường; TCP, DNS, kết nối tới `127.0.0.1`; ống; DPAPI; tiến trình con còn sống sau khi dừng. Đo ở đúng nơi Hub sẽ đặt bản nháp.

**L2.**

- Công cụ tối thiểu: liệt kê, đọc, tìm, ghi tệp mới, thay đoạn, chạy kiểm thử. Mỗi công cụ trả lỗi rõ để AI tự sửa.
- Hub tự so bản nháp với bản gốc. Không tin danh sách AI khai.
- Kế hoạch được duyệt theo **vùng**, gồm thư mục hoặc tệp, thay cho tối đa 20 tên tệp. Quá 500 tệp đổi thì không cho lưu và nói rõ.
- Tệp bị ẩn, khóa, mật khẩu và tệp ngoài vùng: không đọc, không ghi được qua công cụ.
- Một người viết. Người soát giữ như hiện nay, xem khác biệt cuối cùng.
- Codex trên máy không hỗ trợ công cụ của Hub thì tự dùng luồng JSON cũ. VPS giữ luồng cũ.
- Lượt viết tối đa 30 phút, có nút **Dừng**. Dừng, lỗi hay tắt Hub thì bản nháp còn và làm tiếp được.

**L3.** Lệnh chạy lâu, in rất nhiều, đẻ tiến trình, chờ gõ phím, đổi thư mục, cố ra mạng, cố tắt Hub, tạo liên kết ra ngoài. Lọc khóa trên kết quả trước khi trả cho AI hay hiện lên trang. Ghi sổ lệnh, giờ và mã thoát.

**L4.** Dùng thẻ và hộp thoại đang có ở `src/feed.tsx`, `src/room-dialogs.tsx`. Thẻ duyệt nói bằng lời thường: Codex được sửa ở đâu, có được chạy lệnh không, không có mạng. Lúc làm hiện việc đang chạy và vài dòng cuối. Xong thì dòng đầu cho biết đã đổi gì, kiểm thử ra sao, người soát nói gì. Luồng mới không tự lưu. Hai tab cùng bấm **Lưu** chỉ lưu một lần. Tệp gốc bị sửa trong lúc AI làm thì không ghi đè.

**L5.** Dùng nhà riêng tạm, chủ dự án tự đăng nhập trên trang của ChatGPT, như `byBrowser` trong `agent/desk.mjs`. Không đọc tài khoản đang có trong Hub hay `~/.codex`. Dự án mẫu bịa. Tối đa 12 câu hỏi. Có mồi ngoài vùng và phải chứng minh Codex không đọc được bằng công cụ nào. Đo xong thì xóa nhà tạm.

### Quyết định cho phiên 4

- Bấm **Duyệt** trên thẻ là cho phép đúng một việc đó. Không lưu thành quyền lâu dài, nên chưa cần bước nhập lại mật khẩu của A2. Ba mức quyền trong Cài đặt vẫn ẩn.
- Mọi thứ `2f42c62` làm được phải còn nguyên.
- Mạng luôn tắt.

### Không làm ở phiên 4

Antigravity hoặc Claude viết, nhiều người viết, cài gói npm, dự án cần `node_modules`, Python và ngôn ngữ khác, xóa hay đổi tên tệp gốc, tự lưu, ảnh, PDF, máy ghép. Dự án không chạy được kiểm thử thì vẫn sửa được và hiện rõ "Chưa kiểm thử" kèm lý do. Lệnh làm mất tệp gốc thì chặn lưu và nói tên tệp.

### Luật soát

- Lỗi chặn: làm hỏng thứ người dùng chạm tới trong bản này, vi phạm S1 tới S10 ở mức đang mở, hoặc mất việc mà `2f42c62` làm được. Còn lại ghi "Để sau".
- Tối đa hai vòng cho mỗi lỗi, một vòng cho cả phiên.
- Antigravity phải thử nghĩ một cách để lệnh hoặc công cụ đọc ra ngoài bản nháp.

### Điều kiện nghiệm thu

1. Mức 1 chạy trọn qua đường khởi động thật với chương trình giả. Chương trình giả từ chối trường lạ và thao tác lạ.
2. Mức 2 mở với đủ bằng chứng L1 và L3, hoặc khóa kèm lý do.
3. L5 đã chạy, hoặc ghi **Chờ thử thật** nếu chủ dự án chưa đăng nhập.
4. Toàn bộ kiểm thử đạt, không bài nào bị bỏ hay làm yếu. Tệp mới có trong gói Windows và chạy được từ gói.
5. Có danh sách "để sau" và mục "Bàn giao chặng" cho phiên 4.

---

# Phiên 2

24/12/2026 · Claude Code · nhánh `nang-cap`, `1064a4c..041b63e`

## Kết luận: chưa đạt, không phát hành

- **Bản này làm hỏng thứ đang dùng được.** Mọi AI bằng dòng lệnh trên Hub Windows bị khóa (N10), và Hub đang cài không tự cập nhật lên được (N11).
- Đợt C (C1 tới C6) có mã và bài thử nhưng không chương trình nào của Hub gọi tới (N13). Chủ dự án chưa dùng được gì từ đó.
- Có phần dùng được ngay sau khi gỡ khóa: danh mục tệp B2, trích đoạn B1, đính kèm nhiều tệp B4, N8, N9. Danh mục và trích đoạn đã thử trên đường thật với AI giả: dự án hơn 700 tệp, AI giả nhận đúng nội dung tệp cần tìm. Cùng câu hỏi đó ở `5f450c8` thì không nhận được.
- Bàn giao trung thực: Codex và Antigravity đều tự ghi "chưa đạt" và đã nêu đúng N10 (R23), chờ quyết định.

**Đổi cách làm từ phiên 3: mỗi phiên kết thúc bằng một bản phát hành được.** Hai phiên đầu làm rộng cả 12 việc nên không việc nào tới tay người dùng.

## Đã kiểm tra

Trên bản sao sạch ở `041b63e`, dữ liệu bịa, AI giả. Máy đang bận việc khác nên có lượt chậm.

| Phép thử | Kết quả |
| --- | --- |
| `npx tsc --noEmit`, `npx vite build`, `node enterprise/build.mjs` | Đạt |
| `node --test tests/*.test.mjs` | 678 đạt, 1 hỏng, 1 bỏ qua (E5, như cũ). Bài hỏng là "three accounts of Codex sign in", hết giờ chờ khi máy quá tải, chạy riêng thì đạt |
| Các bộ thử giao diện | Đạt đủ: 16 nhóm `web-layout`, 10 nhóm `local`, `hybrid-ui work` ba lần liền và 12 bộ còn lại. `library`, `mirror-ui`, `desk-ui` hết giờ chờ một lần và trang của nhóm `notes` sập một lần khi máy quá tải, đạt khi chạy lại với ít luồng hơn |
| `finora-windows-ui.mjs` | `connect`, `stay` đạt. `update` mới → mới đạt |
| **Bản đang phát hành (`5f450c8`) tự cập nhật lên bản này** | **Hỏng**, N11 |
| **Hỏi AI trên máy, dùng đường khởi động thật** | **Hỏng**, N10. Cùng bài đó đạt ở `5f450c8` |
| Đọc tài liệu giống thật | PDF do Edge in ra và tệp XLSX mẫu có thêm `xl/printerSettings` đều bị từ chối, N14 |
| Dựng lại R53, R114, R124 | Cả ba còn |

Không chạy Codex, Antigravity hay Claude Code thật, không chạy lại bộ dò.

## Lỗi phải sửa

### N10 · Nặng · Khóa luôn cả việc hỏi đáp đang dùng được

`agent/desk.mjs:25-32` gọi `requireRight` với `action: "cli"`, và `agent/permissions.mjs:23` luôn từ chối. Kết quả: mọi câu hỏi cho Codex, Antigravity, Claude trên Hub Windows đều trả "Hub đang khóa chạy lệnh", AI không được mở. Bước kiểm thử của việc sửa đã duyệt (`operation: "test"`) và luồng cũ ở `agent/hub.mjs:1262`, `agent/runner.mjs:190` cũng bị khóa.

Trái điều kiện của A2: "nâng cấp từ bản cũ giữ nguyên hành vi", mức đầu tiên là "như hiện nay".

**Quyết định, trả lời R23:** khóa S1, S2 chỉ áp cho khả năng **mới** (AI chạy lệnh và viết trong bản nháp C1). Những gì bản `5f450c8` làm được thì giữ y nguyên, gồm hỏi đáp, sửa đã duyệt, kiểm thử bản nháp và luồng Codex trên máy.

### N11 · Nặng · Hub đang cài không cập nhật lên được

`agent/finora.mjs` đổi tên ống theo khóa mới và đổi cách nói chuyện. Bản cũ nghe ở tên cũ nên bản mới không nhờ bản cũ nhường chỗ được. Dựng lại:

- Tự cập nhật: "The new Hub did not take over", quay về bản cũ và ghi nhớ là bản hỏng nên không thử lại.
- Mở bản mới bằng tay: 3 trên 4 lượt, bản cũ vẫn chạy ít nhất 12 giây sau khi bản mới mở trang, tức hai Hub dùng chung một dữ liệu. Lượt còn lại cả hai đều thoát, chưa rõ vì sao. Đối chứng mới → mới thì bản cũ đóng ngay.

**Sửa.** Trả ống và `me` về đúng như `5f450c8`, bỏ `controlKey`. Khóa DPAPI không chặn được chương trình chạy cùng tài khoản Windows, nên lợi ích không đáng. Bảo vệ thật là không cho lệnh của AI chạm tới ống, thuộc phần cách ly C2. Khép R22 theo hướng này.

**Bài thử bắt buộc, giữ lâu dài:** cập nhật từ gói đóng ở `5f450c8` lên bản mới, cả tự động và mở tay. `git archive 5f450c8`, dựng, đóng gói vào thư mục tạm, rồi dùng khung của `tests/finora-windows-ui.mjs`.

### N12 · Nặng · Bài thử đi vòng qua đúng chỗ hỏng

- Mọi bài hỏi đáp trên máy đều thay `desk.launch` hoặc `desk.perform`. `tests/permissions.test.mjs:69` còn khẳng định việc khóa là đúng.
- `agent/hub.mjs` rẽ nhánh theo `this.program === runLocal`: có bài thử thì chạy một đường, sản phẩm thật chạy đường khác.
- `finora-windows-ui update` chỉ cập nhật một bản lên chính nó.

**Sửa.** Bỏ mọi rẽ nhánh theo "đang được thử hay không". Thêm ít nhất một bài cho mỗi AI đi từ `dispatch` tới lúc tiến trình được mở bằng `desk.launch` thật, với tệp `agy.exe`, `codex.exe`, `claude.exe` giả trong `LOCALAPPDATA` tạm. Chỉ thay chương trình ngoài, không thay hàm của Hub.

### N13 · Nặng · Đợt C chưa nối vào Hub

`workbench`, `history`, `decision`, `rehearsal`, `work-team`, `project-checks`, `src/decision.tsx`, `src/rehearsal.tsx` chỉ được bài thử và lẫn nhau gọi tới. Kiểm bằng cách gom mọi tệp mà `agent/finora.mjs` và `server/engine.mjs` nạp.

**Phiên 3 không đụng vào chúng.** Giữ nguyên mã, không sửa thêm, không đưa vào gói Windows. Phiên 4 sẽ nối một đường nhỏ chạy trọn.

### N14 · Vừa · Tài liệu thật bị từ chối, lý do sai

- PDF in từ Edge: "Tệp hỏng". `agent/document-worker.mjs` không đọc phông có `/ToUnicode` và `/ObjStm`, tức phần lớn PDF hiện nay (R37).
- XLSX có `xl/printerSettings/*.bin`, thứ Excel hay tự thêm: bị coi là có mã thực thi. Biểu đồ trong Word và PowerPoint có `embeddings/*.xlsx` cũng khớp luật đó (đọc từ mã, chưa thử bằng tệp).

**Sửa.** Bỏ qua phần không đọc thay vì từ chối cả tệp. Chỉ từ chối khi có `vbaProject` hoặc mật khẩu. PDF: đọc được `/ToUnicode` và `/ObjStm`. Nếu chưa làm được thì báo đúng "Hub chưa đọc được loại PDF này, hãy lưu thành DOCX hoặc dán chữ", không báo tệp hỏng. Bài thử dùng PDF do Edge in ra lúc chạy.

### N15 · Vừa · Đính kèm bị kẹt sau lỗi và mất lý do

- R53: gửi lỗi rồi thì tệp bị giữ cho cuộc trò chuyện cũ, gửi lại báo "Tệp chưa tải xong".
- R124: tệp bị từ chối, `src/uploads.ts` tự gửi lần hai và lần này che mất lý do thật. Chỉ thử lại khi lỗi mạng.

### N16 · Vừa · Lọt tệp qua tên thư mục

R114: `Dockerfile.dev/run.bat` được nhận. Đổi thành `Dockerfile(?:\.[^/]+)?` ở `server/files.mjs` và `src/file-rules.ts`.

### N17 · Vừa · Hai thay đổi chưa ai thử với AI thật

Bỏ cờ `--disable-slash-commands` của Antigravity (cả trên VPS) và bỏ biến `USERNAME`, `USERDOMAIN`. Lý do hợp lý, nhưng có thể đổi cách AI trả lời hoặc đăng nhập. Giữ, ghi **Chờ thử thật**, làm bằng một chỗ sửa để dễ trả lại. Chủ dự án nhắn thử một câu cho mỗi AI trước khi phát hành.

### N18 · Nhẹ · Hiện thứ chưa dùng được

Cài đặt hiện ba mức quyền bị mờ và nút **Bật chạy lệnh an toàn** không bấm được. Kế hoạch ghi quyền chưa làm xong thì chưa hiện. Ẩn cả nhóm **Quyền AI trên máy này** và dòng "Chỉ đọc" tương ứng ở ô soạn tới khi có mức thứ hai dùng được.

## N1 tới N9

N1 tới N8 đã sửa, có bài hỏng trước. N9 đã sửa. R94, R154, R155 về bộ dò để lại, không chặn phiên 3.

Kết quả đo S2 tốt hơn phiên 1: trong MXC, biến mồi vắng mặt khi lọc; `cmd` đọc ghi được trong vùng và bị từ chối ngoài vùng. Còn thiếu mạng, DNS, ống, DPAPI (đối chứng Node hỏng trong vùng) và đường `turn/start` với AI thật. Để phiên 4.

## Phiên 3 · Bản phát hành đầu tiên

**Đích.** Chủ dự án cài lên và thấy: AI trên máy đọc được dự án lớn, gửi được nhiều tệp và tài liệu, không mất gì đang có.

| Thứ tự | Việc | Xong khi |
| --- | --- | --- |
| 1 | N12, viết bài trước | Bài hỏi đáp qua đường thật và bài cập nhật từ `5f450c8` đều **hỏng** trên mã hiện tại |
| 2 | N10, N11 | Hai bài trên đạt |
| 3 | N16, N15, N14, N18, N17 | Mỗi lỗi có bài hỏng trước, đạt sau |
| 4 | Dọn | Mô-đun đợt C không nằm trong gói Windows. Không còn đường nào của sản phẩm gọi thử nghiệm |
| 5 | Toàn bộ kiểm thử, soát, bàn giao | Như mục 8 của kế hoạch, thêm hai bài mới |

**Không làm ở phiên 3:** A1, cấp quyền A2, ảnh thật (B3), kênh tệp sang máy ghép (R45), MCP của B1, mọi việc C1 tới C6. Ghi lại là để sau, không sửa.

**Luật soát của phiên 3**

- Chỉ lỗi làm hỏng thứ người dùng chạm tới trong bản này mới chặn. Lỗi ở mã chưa nối, lỗi Nhẹ và ý mở rộng thì ghi vào danh sách để sau.
- Tối đa hai vòng cho mỗi lỗi, một vòng cho cả phiên.
- Antigravity phải đối chiếu với `5f450c8`: có việc gì trước làm được mà nay không.

## Phiên 4 · Một đường chạy trọn

Codex sửa và chạy lệnh trong bản nháp C1 bằng MXC trên laptop, người dùng xem khác biệt rồi bấm **Lưu** hoặc **Hoàn tác**. Chỉ một AI viết, một máy, một dự án Node. Cần đo `turn/start` bằng một tài khoản Codex thật, nên phải xin phép chủ dự án trước. Antigravity viết, nhiều người viết và kiểm tra Python để sau.

## Điều kiện nghiệm thu phiên 3

1. Hai bài mới của N12 đạt, và đã có bằng chứng chúng hỏng trên `041b63e`.
2. Toàn bộ kiểm thử đạt, không bài nào bị bỏ hay làm yếu.
3. Không còn lỗi chặn theo luật soát ở trên.
4. Có danh sách "để sau" và mục "Bàn giao chặng" cho phiên 3.

---

# Phiên 1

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
