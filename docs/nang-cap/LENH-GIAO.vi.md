# Cách giao việc cho Codex, Antigravity và Claude Code

Kế hoạch nằm ở [KE-HOACH.vi.md](KE-HOACH.vi.md). Ba bên nói chuyện với nhau qua [TRANG-THAI.vi.md](TRANG-THAI.vi.md), nên chủ dự án chỉ cần dán câu lệnh, không phải chép ý của AI này sang AI kia.

**Mở Codex và Antigravity trực tiếp trong thư mục dự án này, đừng giao việc này trong Hub.** Hub hiện tại chưa cho AI chạy lệnh và chỉ sửa được 20 tệp mỗi lần. Đó chính là thứ đang cần sửa.

## Ai làm gì

| Vai | Ai | Được làm | Không được làm |
| --- | --- | --- | --- |
| Người viết | Codex | Sửa kế hoạch theo phản biện, viết mã, chạy kiểm thử, commit lên nhánh `nang-cap` | Tự xác nhận việc của mình là Xong |
| Phản biện | Antigravity | Đọc, chạy kiểm thử, tìm lỗi, ghi kết luận vào TRANG-THAI | Sửa mã nguồn |
| Nghiệm thu | Claude Code | Soát toàn bộ, thử thật cùng chủ dự án, phát hành lên VPS và Git | Bỏ qua lỗi để kịp phát hành |
| Chủ dự án | Bạn | Đồng ý thử AI thật, đồng ý quyền quản trị, chọn khi hai bên không thống nhất | |

Hai AI không cùng ghi một lúc. Codex dừng hẳn rồi Antigravity mới soát, và ngược lại. Dòng **Đến lượt** ở đầu TRANG-THAI cho biết lượt của ai.

## Cách nhanh: Codex tự gọi Antigravity

Chỉ dán một prompt này vào Codex. Codex viết, tự gọi Antigravity bằng dòng lệnh để soát, rồi tự sửa tới khi đạt. Các Lệnh 1 tới 4 bên dưới là cách làm tay, dùng khi Codex không gọi được Antigravity.

```text
Bạn là người viết chính và người điều phối việc nâng cấp dự án AI Memory Hub, trong thư mục đang mở. Giao tiếp với mình bằng tiếng Việt dễ hiểu, vì mình không phải lập trình viên.

Mình đính kèm ba tệp: KE-HOACH, LENH-GIAO và TRANG-THAI. Bản gốc nằm trong docs/nang-cap/. Luôn đọc và ghi bản trong thư mục đó. Đọc thêm docs/ARCHITECTURE.vi.md và docs/CODEX-HANDOFF.vi.md trước khi làm.

MỤC TIÊU
Hoàn thành chặng 1 (đợt A, B, C) đúng theo KE-HOACH, tới mức sẵn sàng để Claude Code nghiệm thu. Xong chặng 1 thì dừng, chưa làm chặng 2.

PHÂN VAI
- Bạn: viết mã, chạy kiểm thử, ghi TRANG-THAI, commit trên nhánh nang-cap.
- Antigravity: phản biện độc lập. Bạn tự gọi nó bằng lệnh agy. Mình cho phép gọi Antigravity thật cho việc phản biện này. Quyền này không áp dụng cho bài kiểm thử: bài kiểm thử vẫn chỉ dùng AI giả.
- Bạn không được tự soát thay Antigravity, không viết hộ, tóm tắt sai hay sửa kết luận của nó.
Phần nào trong LENH-GIAO nói mình dán lệnh cho từng AI thì thay bằng cách này. Vai trò, nội dung soát và điều kiện dừng ở đó vẫn áp dụng.

CÁCH GỌI ANTIGRAVITY
1. Lần đầu: chạy agy --version, agy --help, agy login --status và agy models để biết đúng cờ và model trên máy này. Chưa đăng nhập thì dừng và nhờ mình đăng nhập. Không tự đăng nhập, đăng xuất hay đổi cài đặt của nó.
2. Khởi động từ thư mục gốc của dự án, chế độ chỉ đọc. Dùng agy --no-server --input-format stream-json --output-format stream-json --mode plan --sandbox --print-timeout 30m. Bản 1.6.3 cảnh báo --disable-slash-commands vô hiệu hóa --mode plan nên không ghép hai cờ. Thêm model mạnh nhất hiện có và mức suy luận cao. Cờ nào bản trên máy không có thì bỏ, trừ chế độ chỉ đọc.
3. Gửi lời nhắn qua stdin bằng Node với UTF-8, một dòng JSON: {"event":"user","message":{"content":"..."}}, rồi đóng stdin. Không truyền lời nhắn dài qua tham số và không dùng ống dẫn PowerShell, vì dễ hỏng tiếng Việt.
4. Ở chế độ này nó không chạy được lệnh, và cố chạy thì có thể dừng mà không trả lời. Vì vậy lời nhắn phải ghi rõ "không chạy lệnh, chỉ dùng công cụ đọc và tìm tệp", và kèm sẵn: mã việc, yêu cầu nguyên văn, điều kiện hoàn thành, mục 4 và mục 7 của KE-HOACH, toàn bộ git diff của phần cần soát, lệnh kiểm thử đã chạy cùng kết quả nguyên văn. Diff quá dài thì chia theo mã việc hoặc nhóm tệp, không cắt bớt.
5. Dùng nội dung Lệnh 1 cho phản biện kế hoạch và Lệnh 3 cho soát mã, nhưng yêu cầu nó trả kết quả bằng chữ, không ghi tệp. Bạn chép nguyên văn vào docs/nang-cap/soat/<số thứ tự>-<mã việc>.md, kèm ngày giờ, phiên bản, model và mã thoát, rồi ghi tóm tắt và đường dẫn vào TRANG-THAI. Che đường dẫn riêng, email và tên máy trước khi commit.
6. Mỗi lần soát mở một phiên mới và chỉ đưa bằng chứng, không đưa ý kiến của bạn kiểu "mình thấy ổn rồi". Lần soát lại thì kèm danh sách lỗi cũ và câu trả lời của bạn để nó kiểm tra từng lỗi.
7. Sau mỗi lần gọi, xem git status. Nó làm đổi tệp nào thì dừng và báo mình.
8. Không có câu trả lời, trả lời cụt, hoặc không có kết luận "Đồng ý" hay "Cần sửa" thì coi như chưa soát. Thử lại tối đa hai lần, lần sau chia nhỏ hơn. Hết hạn mức hoặc vẫn hỏng thì ghi trạng thái "Chờ soát", làm phần khác không phụ thuộc, và báo mình. Không bao giờ tự cho là đạt.

TRÌNH TỰ
1. Chuẩn bị: cây làm việc phải sạch, không sạch thì dừng và báo. Tạo nhánh nang-cap từ redesign hoặc dùng tiếp nếu đã có. Chạy bộ kiểm thử ở mục 8 để lấy mốc.
2. Gọi Antigravity phản biện kế hoạch. Trả lời từng ý "Nhận" hoặc "Không nhận" kèm bằng chứng, sửa KE-HOACH, rồi gọi nó soát lại. Tối đa ba vòng, ý còn bất đồng thì ghi vào "Cần chủ dự án quyết".
3. Làm từng mã việc theo thứ tự A1, A2, B1, B2, B3, B4, C1, C2, C3, C4, C5, C6. Với mỗi mã:
   a. Đọc mã liên quan, ghi hướng làm ngắn vào TRANG-THAI.
   b. Viết mã và bài kiểm thử, gồm cả đường hỏng. Chạy bài liên quan, tsc và build.
   c. Commit, lời commit ghi mã việc.
   d. Gọi Antigravity soát. Còn lỗi Nặng hoặc Vừa thì tái hiện lỗi, viết bài hỏng vì lỗi đó, sửa nguyên nhân gốc, gọi soát lại.
   e. Chỉ sang mã tiếp theo khi kết luận là "Đồng ý". Phần cần AI thật thì ghi "Chờ thử thật", không ghi "Xong".
4. Hết chặng: chạy toàn bộ kiểm thử, gọi Antigravity soát một lần cho cả chặng, nhất là an toàn S1 tới S10 và chỗ nối giữa các việc. Sau đó viết "Bàn giao chặng" và đổi "Đến lượt" thành Claude Code.

Tự làm liên tục, không hỏi mình giữa chừng những điều đã có trong kế hoạch. Sau mỗi mã việc báo mình 3 tới 5 dòng: đã xong gì, Antigravity nêu gì, việc tiếp theo.

CHỈ DỪNG VÀ HỎI MÌNH KHI
- Xong phần mã của A1 và cần chạy bộ dò thật, hoặc cần dùng tài khoản và hạn mức thật ngoài việc gọi Antigravity phản biện.
- Kết quả dò trái với giả định của kế hoạch, nhất là khi máy không có lớp cách ly đạt S2.
- Cần quyền quản trị, cài phần mềm vào máy, hoặc đổi cài đặt của Windows.
- Muốn đổi Q1 tới Q5, hạ yêu cầu an toàn ở mục 4 hoặc bỏ một hạn chế.
- Cùng một lỗi sửa ba lần chưa xong, hoặc bạn và Antigravity bất đồng sau hai vòng.

GIỚI HẠN
Tuân thủ mục 9 của KE-HOACH. Không đẩy lên Git, không gộp vào main, không triển khai, không chạm VPS. Không tắt Hub Windows đang chạy. Không đọc .local, thư mục khóa hay hội thoại thật. Không xóa, bỏ qua hoặc làm yếu bài kiểm thử cũ để cho đạt. Báo trung thực: chưa thử thì ghi chưa thử, hỏng thì ghi hỏng.

Bắt đầu từ bước 1. Trước khi làm, nói ngắn gọn bạn hiểu mục tiêu thế nào và kiểm tra gọi được agy chưa.
```

Khi Claude Code nghiệm thu xong chặng 1, dán lại prompt trên và đổi phần MỤC TIÊU thành chặng tiếp theo cùng danh sách mã việc của chặng đó. Nếu nghiệm thu chưa đạt, dán lời nhắn phiên tiếp theo ở dưới.

### Lời nhắn phiên 5

```text
Claude Code đã nghiệm thu phiên 4: đạt, đã phát hành ở c9f2323. Bắt đầu phiên 5.

Đọc mục "Phiên 5 · Mở hết khả năng của AI trên máy" trong docs/nang-cap/NGHIEM-THU-CHANG.vi.md trước, rồi TRANG-THAI và KE-HOACH. Làm trên nhánh nang-cap. Vai trò, cách gọi Antigravity để soát và giới hạn giữ như lời nhắn đầu trong LENH-GIAO. Chỗ nào khác thì theo lời nhắn này.

ĐÍCH
Mình sắp dùng Hub cho dự án game lớn, ERP nhiều thư mục và SQL Server, chạy trên máy của mình. AI phải dùng được hết khả năng gốc của nó: đọc cả dự án, sửa, chạy lệnh, xem và điều khiển màn hình, làm việc nhiều giờ. Mình là người bật từng khả năng cho từng dự án.

CÁCH LÀM
- Chín gói K1 tới K9, làm đúng thứ tự, làm liên tục tới hết. Không chờ mình nghiệm thu giữa chừng.
- Mỗi gói phải phát hành được một mình. Trong mỗi gói: đo hoặc viết bài hỏng trước, viết mã, chạy bài liên quan, commit, gọi Antigravity soát, sửa, chạy toàn bộ kiểm thử, ghi "Phát hành được tới <commit>" vào TRANG-THAI, rồi sang gói kế tiếp.
- Khả năng chưa xong thì chưa hiện trên giao diện. Gói đang dở không được làm hỏng gói đã xong.
- AI dùng công cụ gốc của nó. Hub chỉ tự làm công cụ khi AI không có sẵn. Dùng lại mã đang có, kể cả mô-đun đợt C nếu hợp, nhưng chỉ đưa vào gói Windows khi đã nối và chạy thật.

MÌNH QUYẾT ĐỊNH
- Ba mức quyền theo từng dự án: Chỉ đọc, Bản nháp, Toàn quyền. Mặc định khi sửa là Bản nháp. Chỉ mình bật được Toàn quyền, phải nhập mật khẩu và thấy cảnh báo rõ.
- Luôn hỏi mình trước khi: sửa hay xóa dữ liệu trong cơ sở dữ liệu thật, gửi, đăng, mua, thanh toán, git push, xóa ngoài thư mục dự án. Mật khẩu, mã xác minh và hộp quyền quản trị do mình tự làm.
- Claude đăng nhập được nhiều tài khoản bằng chương trình Claude Code nguyên bản, mỗi tài khoản một thư mục riêng. Hub không đọc, chép hay đồng bộ phiên Claude.
- Mọi thứ c9f2323 làm được phải còn nguyên. Mất việc cũ là lỗi phải sửa, không phải chỗ để ghi chú.

MÌNH CHO PHÉP, CHỈ TRONG PHIÊN NÀY
- Chạy ops/probe-windows.mjs và phép đo cách ly mới, chỉ mồi giả, không giới hạn số lần.
- Tải gói npm, NuGet, PyPI và ảnh Docker chính thức vào chỗ tạm riêng để đo và thử, xong thì xóa. Không cài chương trình cho cả máy.
- Mở Docker Desktop để đo nếu cách đầu của K3 không đạt.
- Tạo phiên bản LocalDB tên ngẫu nhiên với dữ liệu bịa, xong thì xóa. Không nối tới SQL Server có sẵn hay cơ sở dữ liệu nào khác trên máy.
- Gọi agy thật tối đa 30 lần để đo khả năng của nó, chỉ với dự án bịa. Số này tách khỏi các lần gọi để soát mã.
- Cần tài khoản Codex hay Claude thật để đo thì gom lại, báo mình một lần. Mình tự đăng nhập vào nhà tạm nghĩa là đồng ý cho lượt thử đó, tối đa 20 câu hỏi mỗi hãng, dự án bịa. Mình chưa đăng nhập thì ghi "Chờ thử thật" và làm tiếp.
- Thiết lập cách ly của Codex cần quyền quản trị thì chuẩn bị sẵn, nói rõ nó đổi gì trên Windows và cách gỡ, rồi báo mình tự bấm. Trong lúc chờ, làm gói khác.

LUẬT SOÁT
- Chỉ chặn khi: hỏng thứ người dùng chạm tới, vi phạm ranh giới của mức quyền đang mở, hoặc mất việc mà c9f2323 làm được. Còn lại ghi "Để sau".
- Tối đa hai vòng cho mỗi lỗi.
- Sau mỗi gói, Antigravity trả lời thêm ba câu: ở mức Bản nháp có cách nào đọc hay ghi ra ngoài bản sao không; có đường nào để AI, tệp dự án hay trang web tự nâng mức quyền không; so với c9f2323 có việc gì trước làm được mà nay không.

TỰ KIỂM TRA MỖI GÓI
Đi trọn một việc như mình sẽ dùng, qua đường khởi động thật với AI giả và dự án bịa: nhắn việc, duyệt, làm, thử hỏng, sửa tiếp, thử đạt, Lưu, tin nhắn sau biết việc đã lưu, Hoàn tác. Dùng ba dự án mẫu: game, ERP .NET có tệp mã cũ và Web.config, web Vite. Bài kiểm thử đạt mà chưa đi hết đường này thì gói chưa xong.

ĐỪNG DỪNG GIỮA CHỪNG
Một gói bị kẹt thì ghi lý do, để phần xong ở trạng thái phát hành được, rồi làm gói sau. Chỉ dừng ngay khi: cần cài chương trình cho máy, cần tài khoản hay hạn mức ngoài phần đã cho phép, Antigravity làm đổi tệp, hoặc không còn gói nào làm được. Hết hạn mức thì ghi rõ đang ở đâu để lần sau mình nhắn "làm tiếp phiên 5".

Xong K4, viết "Bàn giao chặng" lần một để mình mời Claude Code nghiệm thu, rồi làm tiếp K5 trên nhánh riêng nang-cap-tiep, tách từ nang-cap. Claude Code sẽ soát và sửa nhánh nang-cap trong một bản sao riêng, nên bạn không ghi vào nang-cap nữa. Trước mỗi gói sau, gộp nang-cap mới nhất vào nang-cap-tiep. Xong hết thì viết bàn giao lần hai và đổi "Đến lượt" thành Claude Code.

Bắt đầu từ K1. Trước khi làm, nói ngắn gọn bạn hiểu đích thế nào.
```

### Lời nhắn phiên 4 (đã dùng)

```text
Claude Code đã nghiệm thu phiên 3: đạt, đã phát hành ở 2f42c62. Bắt đầu phiên 4.

Đọc mục "Phiên 4 · Codex tự sửa và tự thử trong bản nháp" trong docs/nang-cap/NGHIEM-THU-CHANG.vi.md trước, rồi TRANG-THAI. Làm trên nhánh nang-cap. Vai trò, cách gọi Antigravity và giới hạn giữ như lời nhắn đầu trong LENH-GIAO. Chỗ nào khác thì theo lời nhắn này.

ĐÍCH
Mình giao một việc sửa mã trên laptop. Codex tự đọc, sửa, chạy kiểm thử, thấy lỗi và sửa tiếp trong một lượt. Mình xem khác biệt rồi bấm Lưu hoặc Bỏ. Lưu rồi vẫn Hoàn tác được.

HƯỚNG LÀM
- Codex chỉ gọi công cụ do Hub đưa. Hub giữ mọi việc đọc, ghi và chạy.
- Dùng lại server/team-build.mjs, chỉ thay bước người viết trả JSON. Không nối các mô-đun đợt C chưa dùng.
- Lệnh chạy ở một app-server riêng, không có phiên đăng nhập.
- Mức 1 là đọc, sửa và chạy kiểm thử như Hub đang chạy. Mức 2 thêm chạy lệnh trong vùng cách ly. Mức 1 phải phát hành được một mình.

LÀM THEO THỨ TỰ
1. L1: dò không tài khoản. Mình cho phép chạy node ops/probe-windows.mjs tối đa mười lần và codex app-server generate-ts để xem giao thức. Chỉ mồi giả, không cài gì, không đổi Windows, không quyền quản trị. Cập nhật KET-QUA-DO.
2. L2 rồi L4: làm trọn mức 1 với chương trình giả, đi qua đường khởi động thật.
3. L3: làm mức 2. L1 chưa đủ bằng chứng thì khóa mức 2, ghi lý do và đi tiếp.
4. Gọi Antigravity soát L2, L3, L4.
5. L5: báo mình đăng nhập một tài khoản Codex vào nhà tạm. Mình đăng nhập nghĩa là đồng ý cho đúng lượt thử đó, tối đa 12 câu hỏi, dự án bịa. Mình chưa đăng nhập thì ghi "Chờ thử thật" và làm tiếp L6.
6. L6: chạy toàn bộ kiểm thử, gồm cập nhật từ 5f450c8 và từ 2f42c62. Gọi Antigravity soát cả phiên, viết "Bàn giao chặng" cho phiên 4, rồi đổi "Đến lượt" thành Claude Code.

MÌNH QUYẾT ĐỊNH
- Bấm Duyệt trên thẻ là cho phép đúng một việc đó, không hỏi lại mật khẩu, không lưu thành quyền lâu dài.
- Luồng mới không tự lưu. Mình bấm Lưu thì mới ghi vào thư mục thật.
- Mạng luôn tắt cho lệnh.
- Mọi thứ 2f42c62 làm được phải còn nguyên.

KHÔNG LÀM Ở PHIÊN NÀY
Antigravity hoặc Claude viết, nhiều người viết, cài gói npm, dự án cần node_modules, Python, xóa hay đổi tên tệp gốc, tự lưu, ảnh, PDF, máy ghép. Ý nào thuộc các phần này thì ghi "Để sau".

LUẬT SOÁT
- Chỉ chặn khi: hỏng thứ người dùng chạm tới, vi phạm S1 tới S10 ở mức đang mở, hoặc mất việc mà 2f42c62 làm được. Còn lại ghi "Để sau".
- Tối đa hai vòng cho mỗi lỗi, một vòng cho cả phiên.
- Antigravity phải trả lời thêm hai câu: có cách nào để lệnh hoặc công cụ đọc ra ngoài bản nháp không, và so với 2f42c62 có việc gì trước làm được mà nay không.

ĐỪNG DỪNG GIỮA CHỪNG
Một việc bị kẹt thì ghi lý do và làm việc tiếp theo. Chỉ dừng ngay khi cần quyền quản trị, cài phần mềm, đổi cài đặt Windows, dùng tài khoản hay hạn mức thật ngoài L5 và việc gọi Antigravity soát, hoặc Antigravity làm đổi tệp.

Bắt đầu từ L1. Trước khi làm, nói ngắn gọn bạn hiểu đích thế nào.
```

### Lời nhắn phiên 3 (đã dùng)

```text
Claude Code đã nghiệm thu phiên 2: chưa đạt. Bắt đầu phiên 3. Phiên này phải ra một bản phát hành được, không làm rộng thêm.

Đọc phần "Phiên 2" và "Phiên 3" trong docs/nang-cap/NGHIEM-THU-CHANG.vi.md trước, rồi TRANG-THAI. Vai trò, cách gọi Antigravity và giới hạn giữ như lời nhắn đầu. Chỗ nào khác thì theo lời nhắn này.

MÌNH QUYẾT ĐỊNH (trả lời R23)
Những gì bản đang phát hành 5f450c8 làm được thì giữ y nguyên, gồm AI trả lời trên Hub Windows, sửa đã duyệt và kiểm thử. Khóa S1, S2 chỉ áp cho khả năng mới là AI viết và chạy lệnh trong bản nháp.

LÀM THEO THỨ TỰ
1. N12: viết hai bài thử trước và cho thấy chúng hỏng trên mã hiện tại. Một bài hỏi AI qua đúng đường khởi động thật với chương trình giả. Một bài cập nhật từ gói 5f450c8 lên bản mới, cả tự động và mở tay.
2. N10 và N11: sửa tới khi hai bài đó đạt.
3. N16, N15, N14, N18, N17. Mỗi lỗi có bài hỏng trước, đạt sau.
4. Mô-đun đợt C chưa nối thì không đưa vào gói Windows. Không sửa thêm chúng.
5. Chạy toàn bộ kiểm thử, gọi Antigravity soát cả phiên, viết "Bàn giao chặng" cho phiên 3, rồi đổi "Đến lượt" thành Claude Code.

KHÔNG LÀM Ở PHIÊN NÀY
A1, cấp quyền A2, ảnh thật, kênh tệp sang máy ghép, MCP, mọi việc C1 tới C6. Không chạy bộ dò. Ý nào thuộc các phần này thì ghi vào danh sách "Để sau".

LUẬT SOÁT
- Chỉ lỗi làm hỏng thứ người dùng chạm tới trong bản này mới chặn. Còn lại ghi "Để sau".
- Tối đa hai vòng cho mỗi lỗi, một vòng cho cả phiên.
- Antigravity phải trả lời thêm câu này: so với 5f450c8, có việc gì trước làm được mà nay không?

ĐỪNG DỪNG GIỮA CHỪNG
Một việc bị kẹt thì ghi lý do và làm việc tiếp theo. Chỉ dừng ngay khi cần quyền quản trị, cài phần mềm, đổi cài đặt Windows, dùng tài khoản hay hạn mức thật ngoài việc gọi Antigravity soát, hoặc Antigravity làm đổi tệp.

Bắt đầu từ N12.
```

### Lời nhắn phiên 2 (đã dùng)

```text
Claude Code đã nghiệm thu: chặng 1 chưa đạt. Bắt đầu phiên 2.

Đọc docs/nang-cap/NGHIEM-THU-CHANG.vi.md trước, rồi TRANG-THAI và KE-HOACH. Vai trò, cách gọi Antigravity, quy trình từng việc và giới hạn giữ như lời nhắn đầu. Chỗ nào khác thì theo lời nhắn này.

LÀM THEO THỨ TỰ
1. Sửa A1 theo N1 tới N7. Với từng lỗi, viết bài thử hỏng trước rồi mới sửa. Không mở rộng A1 thêm. Gọi Antigravity soát.
2. Chạy lại bộ dò cơ bản trên máy này. Mình cho phép: chỉ lệnh node ops/probe-windows.mjs, không tài khoản, không hạn mức, chỉ mồi giả, không cài gì, không đổi Windows, không quyền quản trị. Được chạy lại sau mỗi lần sửa bộ dò, tối đa năm lần. Cập nhật KET-QUA-DO.
3. Sửa N9, rồi làm A2 (kèm N8), B2, B3, B4, C1, C6, C5 tới hết, dù bước 2 ra kết quả gì.
4. Làm B1, C2, C3, C4. S2 chưa đo đạt thì viết và thử bằng AI giả, khóa phần chạy lệnh, ghi rõ lý do. Không tự mở khóa.
5. Chạy toàn bộ kiểm thử, gọi Antigravity soát cả chặng, viết mục "Bàn giao chặng", rồi đổi "Đến lượt" thành Claude Code.

ĐỪNG DỪNG GIỮA CHỪNG
Một việc bị kẹt thì ghi lý do vào TRANG-THAI và làm việc tiếp theo không phụ thuộc nó. Gom các câu hỏi lại, hỏi mình một lần khi không còn việc nào làm được. Chỉ dừng ngay khi: cần quyền quản trị, cài phần mềm, đổi cài đặt Windows, dùng tài khoản hay hạn mức thật ngoài việc gọi Antigravity soát, hạ yêu cầu an toàn, hoặc Antigravity làm đổi tệp.

Chưa viết xong "Bàn giao chặng" thì chưa mời nghiệm thu. Bắt đầu từ N1.
```

## Cách làm tay: dán từng lệnh

1. Dán **Lệnh 1** vào Antigravity. Nó phản biện kế hoạch.
2. Dán **Lệnh 2** vào Codex. Nó sửa kế hoạch rồi làm từng việc.
3. Mỗi khi Codex báo tới lượt phản biện, dán **Lệnh 3** vào Antigravity.
4. Antigravity còn nêu lỗi thì dán **Lệnh 4** vào Codex. Lặp bước 3 và 4 tới khi Antigravity ghi **Đồng ý**.
5. Xong một chặng thì quay lại Claude Code và nói: "Nghiệm thu chặng 1". Claude Code phát hành, hoặc ghi lỗi để làm tiếp phiên 2.

Có ba chặng để mỗi lần nghiệm thu không quá lớn:

| Chặng | Gồm | Bạn nhận được |
| --- | --- | --- |
| 1 | Đợt A, B, C | AI đọc được dự án thật, viết, chạy, tự sửa và soát chéo |
| 2 | Đợt D, E và H | Việc dài, hàng chờ, thông báo, ảnh và tài liệu |
| 3 | Đợt F, rồi G nếu bạn đồng ý | Git, trình duyệt, kỹ năng, Computer Use |

Ngay sau việc A1, Codex phải dừng một lần để xin bạn cho chạy bộ dò thật. Kết quả của bước này quyết định phần còn lại có làm được như kế hoạch không.

## Lệnh 1. Antigravity phản biện kế hoạch

```text
Bạn là người phản biện độc lập của dự án AI Memory Hub, trong thư mục đang mở. Giao tiếp bằng tiếng Việt dễ hiểu, vì chủ dự án không phải lập trình viên.

Đọc đủ docs/nang-cap/KE-HOACH.vi.md, docs/nang-cap/LENH-GIAO.vi.md, docs/nang-cap/TRANG-THAI.vi.md, docs/ARCHITECTURE.vi.md và docs/CODEX-HANDOFF.vi.md. Sau đó mở mã nguồn để đối chiếu, đừng tin kế hoạch.

Nhiệm vụ: tìm chỗ kế hoạch sai, thiếu hoặc không làm được. Cụ thể:
1. Mỗi hạn chế H01 tới H33: căn cứ trong mã có đúng không. Còn hạn chế nào khiến AI không làm được việc thật mà chưa có trong bảng.
2. Mỗi việc A1 tới H1: yêu cầu nào mơ hồ, mâu thuẫn, không đo được hoặc không kiểm thử được. Thứ tự và phụ thuộc có đúng không.
3. Mục 4 về an toàn: nghĩ như kẻ tấn công. Nêu cách một trang web, một gói npm hoặc một tệp trong dự án có thể lấy phiên đăng nhập, thoát bản nháp hoặc tự nới quyền.
4. Phần nào quá phức tạp so với lợi ích, và cách đơn giản hơn cho cùng kết quả.
5. Điều gì về chính Antigravity mà kế hoạch hiểu sai: chế độ, quyền, lớp cách ly trên Windows, MCP, chạy không người bấm duyệt. Nói rõ điều bạn biết chắc và điều cần dò.

Chỉ ghi vào docs/nang-cap/TRANG-THAI.vi.md, mục "Phản biện kế hoạch". Không sửa tệp nào khác. Mỗi ý gồm: mã (P01, P02…), việc liên quan, mức Nặng, Vừa hoặc Nhẹ, vấn đề, bằng chứng tệp:dòng hoặc nguồn, đề nghị sửa. Không khen, không lặp lại kế hoạch. Không tìm thấy lỗi ở phần nào thì nói đã xem gì ở phần đó.

Tuân thủ mục 9 của kế hoạch. Không đọc .local, hồ sơ AI thật hay thư mục khóa. Không khởi động AI khác. Xong thì đổi dòng "Đến lượt" thành Codex và dừng.
```

## Lệnh 2. Codex sửa kế hoạch và thực hiện

```text
Bạn là người viết chính của dự án AI Memory Hub, trong thư mục đang mở. Giao tiếp bằng tiếng Việt dễ hiểu, vì chủ dự án không phải lập trình viên.

Đọc đủ docs/nang-cap/KE-HOACH.vi.md, docs/nang-cap/LENH-GIAO.vi.md, docs/nang-cap/TRANG-THAI.vi.md, docs/ARCHITECTURE.vi.md và docs/CODEX-HANDOFF.vi.md.

Chuẩn bị: xem git status. Cây làm việc phải sạch, không sạch thì dừng và báo. Tạo nhánh nang-cap từ nhánh redesign hiện tại, hoặc dùng tiếp nếu đã có. Chạy bộ kiểm thử ở mục 8 một lần để có mốc trước khi sửa và ghi vào TRANG-THAI.

Bước 1, kế hoạch: trả lời từng ý phản biện P01, P02… trong TRANG-THAI bằng "Nhận" hoặc "Không nhận" kèm bằng chứng. Ý được nhận thì sửa KE-HOACH. Không được hạ yêu cầu an toàn ở mục 4, không bỏ hạn chế nào và không đổi Q1 tới Q5. Muốn đổi các phần đó thì ghi vào mục "Cần chủ dự án quyết" và làm phần khác trước.

Bước 2, thực hiện: làm theo đúng thứ tự các đợt, mỗi lần một mã việc.
- Đọc mã liên quan và viết hướng làm ngắn trong TRANG-THAI trước khi sửa.
- Ưu tiên dùng lại phần đã có. Giữ phong cách mã, giữ chữ trên giao diện ngắn và dễ hiểu. Tên nút đổi thì sửa cả src/guide-words.ts.
- Mô-đun mới trong server/ phải được thêm vào danh sách của ops/Package-Windows.ps1, và gói phụ thuộc mới cũng phải vào được gói Windows. Không làm vậy thì chạy ở đây nhưng hỏng trên laptop.
- Viết bài kiểm thử cùng lúc với mã, gồm cả đường hỏng. Kiểm thử hỏng thì tìm nguyên nhân, không nới bài.
- Mỗi mã việc ít nhất một commit, lời commit ghi mã việc. Không commit khi bài liên quan còn hỏng.
- Tự soát lại khác biệt như người ngoài trước khi mời phản biện.

Dừng và nhường lượt khi: xong một mã việc (với C1, C2, C3 thì bắt buộc từng mã), hoặc xong hai mã nhỏ liền nhau. Ghi mục "Mời soát" gồm mã việc, khoảng commit, tệp chính, lệnh đã chạy và kết quả thật, phần chưa chắc, phần cần AI thật. Đổi "Đến lượt" thành Antigravity.

Dừng và hỏi chủ dự án khi: xong A1 và cần chạy bộ dò thật; kết quả dò trái với kế hoạch; cần dùng tài khoản hay hạn mức thật; cần quyền quản trị; hoặc cùng một lỗi sửa ba lần chưa xong.

Tuân thủ mục 9 của kế hoạch. Không đẩy lên Git, không triển khai. Báo cáo trung thực: chưa thử thì ghi chưa thử.
```

## Lệnh 3. Antigravity soát mã

```text
Tiếp tục vai phản biện độc lập của dự án AI Memory Hub. Giao tiếp bằng tiếng Việt dễ hiểu.

Đọc docs/nang-cap/TRANG-THAI.vi.md, mục "Mời soát" mới nhất, rồi đọc đúng yêu cầu của các mã việc đó và mục 4, mục 7 trong docs/nang-cap/KE-HOACH.vi.md. Xem khác biệt thật bằng git diff trên khoảng commit đã ghi, và đọc cả nơi gọi tới phần bị đổi.

Kiểm tra theo thứ tự:
1. Từng yêu cầu đã có mã thực hiện chưa. Lập bảng yêu cầu, tệp:dòng, đạt hoặc chưa.
2. Đường hỏng: dừng giữa chừng, tắt máy, hai lượt cùng lúc, tệp bị sửa trong lúc AI làm, dữ liệu từ bản cũ, tên tiếng Việt.
3. An toàn S1 tới S10. Cố nghĩ ra một cách vượt qua cho mỗi điều có liên quan.
4. Bài kiểm thử có thật sự bắt được lỗi không. Có bài cũ nào bị xóa, bỏ qua hoặc làm yếu không.
5. Tự chạy lại các bài liên quan, tsc và build. Ghi kết quả thật. Không chạy được lệnh thì nói rõ là chưa chạy.
6. Giao diện: ít bước hơn hay nhiều bước hơn, chữ có dễ hiểu với người không biết lập trình không.

Ghi vào TRANG-THAI, mục "Kết quả soát". Mỗi lỗi có mã (R01, R02… đánh tiếp số cũ), mức Nặng, Vừa hoặc Nhẹ, tệp:dòng, cách tái hiện, hậu quả, đề nghị sửa. Kiểm tra lại từng lỗi cũ và ghi đã hết hay chưa. Kết luận chỉ là "Đồng ý" hoặc "Cần sửa". Còn một lỗi Nặng hay Vừa thì phải là "Cần sửa".

Không sửa mã nguồn. Tuân thủ mục 9 của kế hoạch. Xong thì đổi "Đến lượt" thành Codex và dừng.
```

## Lệnh 4. Codex sửa và làm tiếp

```text
Tiếp tục vai người viết chính của dự án AI Memory Hub theo Lệnh 2 trong docs/nang-cap/LENH-GIAO.vi.md. Đọc docs/nang-cap/TRANG-THAI.vi.md từ mục mới nhất, và docs/nang-cap/NGHIEM-THU-CHANG.vi.md nếu có.

Với mỗi lỗi còn mở: tái hiện trước, viết bài kiểm thử hỏng vì lỗi đó, sửa nguyên nhân gốc, chạy lại bài liên quan. Tìm xem lỗi cùng kiểu có ở nơi khác không. Lỗi bạn cho là sai thì trả lời "Không nhận" kèm bằng chứng chạy thật, không im lặng bỏ qua. Hai bên không thống nhất sau hai vòng thì ghi vào "Cần chủ dự án quyết".

Kết luận gần nhất là "Đồng ý" thì cập nhật bảng tiến độ và làm mã việc tiếp theo.

Khi mọi mã việc của chặng đã được "Đồng ý": chạy toàn bộ kiểm thử ở mục 8, ghi kết quả, cập nhật tài liệu, viết mục "Bàn giao chặng" gồm việc đã xong, việc chờ thử thật, quyết định đã đổi, rủi ro còn lại và khoảng commit. Đổi "Đến lượt" thành Claude Code và báo chủ dự án.
```

## Claude Code nghiệm thu thế nào

1. Đọc bàn giao, nhưng tự kiểm tra lại từ mã và khác biệt.
2. Đối chiếu từng yêu cầu, soát lỗi và an toàn, chạy toàn bộ kiểm thử trên bản sao sạch.
3. Đóng gói Hub Windows và thử cập nhật từ bản đang dùng.
4. Hỏi bạn trước khi thử bằng tài khoản thật, rồi chạy các việc mẫu ở mục 6 của kế hoạch.
5. **Đạt:** gộp vào `main`, đẩy lên Git, sao lưu rồi triển khai lên VPS, cài lên laptop, ghi NGHIEM-THU.
6. **Chưa đạt:** ghi lỗi vào `docs/nang-cap/NGHIEM-THU-CHANG.vi.md` theo mức Nặng, Vừa, Nhẹ. Bạn dán Lệnh 4 vào Codex để bắt đầu phiên tiếp theo.

Không phát hành khi còn lỗi Nặng hoặc Vừa, hoặc khi một yêu cầu an toàn chưa được thử thật.
