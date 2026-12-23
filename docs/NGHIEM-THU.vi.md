# Kết quả kiểm tra bản Windows và Oracle

Mỗi mục có ngày hoặc số phiên bản ghi lại kết quả của lúc đó. Tên màn hình, số bài và cách bấm trong các mục ấy là của bản được thử, nhiều chỗ nay đã đổi. Cách chạy lại các bộ thử nằm ở [Cách kiểm tra lại](#cách-kiểm-tra-lại).

## Thiết kế lại giao diện và luồng làm việc

Mục này nói phần nào đã đổi. Các kết quả cũ bên dưới không chứng minh cho phần đã đổi.

- Chỉ còn Phòng làm việc và hộp Cài đặt. Trung tâm Hybrid, cây kiến thức, Kho cá nhân, Nhóm và Chia sẻ không còn trên giao diện. Dữ liệu cũ của chúng được giữ.
- Kế hoạch sửa tệp có tối đa 4 phần và 20 tệp, chờ duyệt không giới hạn thời gian. Trước đây là 12 tệp và 5 phút.
- Kiểm thử của bản nháp được so với bản gốc, chỉ lỗi mới chặn việc lưu. Dự án không có bài kiểm thử vẫn sửa được sau khi phản biện, và kết quả ghi rõ là chưa kiểm thử.
- Một người phản biện là đủ. Chỉ có một tài khoản thì một phiên khác phản biện và kết quả ghi rõ điều đó.
- Có hoàn tác 5 lần lưu gần nhất và làm tiếp từ 3 bản nháp gần nhất.
- Việc gửi sang máy khác chỉ để hỏi. Các kết quả cũ về giao việc có quyền ghi hoặc kiểm thử giữa hai máy là của giao diện trước.
- Phiên Codex của người phụ trách được giữ 10 phút cho câu hỏi tiếp theo.

Các quyết định đầy đủ nằm trong [CODEX-HANDOFF.vi.md](CODEX-HANDOFF.vi.md#thiết-kế-lại-giao-diện-và-luồng-làm-việc).

### AI chạy trên PC và laptop · 23/12/2026

Hub Windows chạy AI ngay trên máy, và đưa bộ nhớ chung cho AI mở trực tiếp. Tất cả dùng AI giả, dữ liệu bịa và hai Hub giả lập trên một máy.

- **Như trên web:** `tests/desk-ui.mjs` đăng nhập AI, nhắn, duyệt, lưu và hoàn tác qua trình duyệt, sáng và tối, năm cỡ màn hình, kèm kiểm tra axe. Tệp đã lưu sang tới laptop. Laptop thấy cuộc trò chuyện và nói đúng tên máy hoàn tác được.
- **An toàn với tệp:** tệp vừa đổi hoặc AI không được xem thì không bị ghi đè. Bài kiểm thử của bản nháp chạy thật trên Windows, không đọc, ghi ra ngoài hay mở chương trình khác được.
- **Tắt giữa lượt:** lần mở sau báo rõ và nhả cuộc trò chuyện. Tắt một AI thì các chương trình con của nó cũng dừng.
- **AI mở trực tiếp:** cuộc trò chuyện trên PC đọc được từ laptop. Tắt công tắc thì tệp hướng dẫn của từng AI trở về đúng từng ký tự.
- **Đăng nhập Codex bằng trình duyệt:** `tests/desk.test.mjs` và `tests/desk-ui.mjs` dùng một app-server giả. Ba tài khoản trên một máy, mỗi tài khoản có thư mục riêng.
- **Danh sách tài khoản chung:** `tests/roster.test.mjs` và `tests/desk-ui.mjs`. VPS, PC và laptop thấy tên tài khoản của nhau; gói tin gửi đi không có phiên hay khóa; đăng nhập trên laptop từ tên có sẵn.
- **Tự cập nhật:** `tests/finora-windows-ui.mjs` cho một gói đóng thật tự thay bằng gói mới có chữ ký, kể cả khi chỉ giao diện đổi; trang đang mở dùng tiếp. `tests/update.test.mjs` thử chữ ký sai, bản không chạy, bản hỏng sau khi tiếp quản, tệp bị khóa, việc chen vào phút cuối, và đường truyền đứt hoặc đứng giữa chừng.
- **AI biết model của mình:** với model tự động, Codex tự chọn. Hub nói lại cho AI model, mức suy luận và chế độ nhanh, và nút **Chi tiết** hiện các thông tin đó trên mọi máy. `tests/codex-live.test.mjs`, `tests/desk.test.mjs`, `tests/feed.test.mjs`. Antigravity chạy model mặc định thì chỉ biết tên khi ứng dụng tự báo.
- **Thử thật trên laptop và PC, 23/12/2026:** laptop mở Hub từ File Explorer, chủ dự án ghép máy bằng nút trên web. Tệp giả tạo trên laptop tới VPS sau 7 giây rồi tới PC; xóa trên laptop thì PC cũng xóa. Laptop hiện đủ tên bốn tài khoản có trên VPS. Đăng nhập một tài khoản Codex bằng trình duyệt đạt, đúng hạn mức của tài khoản đó. Tài khoản này trả lời một tin thật ngay trên laptop và cuộc trò chuyện hiện trên web. Lượt đồng bộ đầu mất khoảng 75 giây cho 4 tệp, chưa rõ nguyên nhân.
- **Lọc phần liên quan:** `tests/memory.test.mjs`. Một dự án có nhiều chủ đề, câu hỏi dài đầy từ chung chỉ kéo đúng cuộc trò chuyện về việc đó.
- **Bản Hub của từng máy:** `tests/mirror.test.mjs`, `tests/sync-words.test.mjs`. Danh sách máy nói máy nào còn bản cũ, cả khi máy đã tắt hoặc dịch vụ khởi động lại.
- **Thời gian của một câu trả lời:** `tests/desk.test.mjs`, `tests/feed.test.mjs`. **Chi tiết** tách phần Hub chuẩn bị, mở AI, AI suy nghĩ và AI viết. Chỉ có khi một AI trả lời thẳng.
- **AI biết model của mình, chạy thật 23/12/2026:** trên laptop, tài khoản Codex nói đúng model, mức suy luận và chế độ nhanh, khớp với **Chi tiết**.
- **Tự cập nhật từ trang thật, 23/12/2026: đạt trên laptop.** Bản đưa lên lúc 18:53, laptop tự tải lúc 19:02 và chạy bản mới sau 10 giây, không phải ghép máy lại, đồng bộ tiếp bình thường. Hai lần trước đó hụt vì lượt tải đứng giữa chừng; từ commit `5108b01` Hub bỏ lượt tải im 20 giây và thử lại sau 1 phút. Lần đạt này đường truyền không đứng, nên phần thử lại mới chỉ có bài kiểm thử, chưa gặp ngoài thực tế. PC chưa có bản này.
- **Nhiều tài khoản Antigravity trên một máy:** đạt với AI giả, gồm cả trường hợp Antigravity không giữ riêng được phiên. Chưa đăng nhập thật tài khoản thứ hai. `tests/desk.test.mjs`, `tests/desk-ui.mjs`.
- **Chưa thử:** AI thật đọc và sửa tệp trên Windows, đăng nhập Antigravity trên Windows, hai AI thật làm việc cùng lúc trên hai máy.

### Kết quả · 23/12/2026

Các lượt thử dưới đây dùng AI giả và dữ liệu bịa, trừ mục **Thử với AI thật**. Hai máy thật mới thử đồng bộ tệp và một tin nhắn, ghi ở mục trên.

- **Bài kiểm thử đơn vị:** mọi bài đạt, trừ một bài E5 bỏ qua vì thiếu mô hình.
- **Màn hình trang web:** `tests/web-layout.mjs` mở khoảng 310 màn hình, menu và hộp thoại ở sáu cỡ, sáng và tối, bằng chuột và bàn phím, kèm kiểm tra axe. Các bộ còn lại của `test:web` bấm đủ luồng đăng nhập, phòng làm việc, tài khoản, ghi nhớ và tiện ích trình duyệt.
- **Hub trên máy:** đủ các bộ trong `tests/local.mjs`, và `tests/finora-windows-ui.mjs` với gói Windows được đóng và mở ra thật.
- **Đồng bộ:** xóa hoặc đổi nhiều tệp, mất thư mục, tên chỉ khác chữ hoa chữ thường, tắt máy giữa lượt và tệp cài đặt hỏng đều không làm mất tệp.
- **Phản biện:** 12 mảng, mỗi mảng một agent tìm lỗi và một agent khác thử bác bỏ. Các lỗi được xác nhận đã sửa, hoặc ghi rõ ở phần giới hạn bên dưới.
- **Quay lại bản trước:** nhánh `rollback-2.0` đọc được dữ liệu do bản này ghi.

Tốc độ đo với cùng một kịch bản, AI giả viết chữ đầu tiên sau 1 giây và viết xong ở giây 2,5:

| | Bản trước | Bản này |
| --- | --- | --- |
| Có câu trả lời | 3,5 giây | 2,7 giây |
| Nhắn tiếp được | 5,2 đến 6 giây | 2,7 giây |
| Số lần gọi AI cho một câu hỏi | 2 | 1 |
| Trang để yên, mỗi phút | 36 yêu cầu, 1,3 MB | 2 yêu cầu, 2 KB |

**Triển khai:** bản mới lên VPS ngày 23/12/2026 từ một bản sao sạch của nhánh `main`. Trước đó VPS không có lượt chạy nào và cả 10 phòng đã được sao lưu, bản sao đọc lại đạt. Sau đó ba dịch vụ hoạt động, số người dùng và phiên đăng nhập không đổi, trang đăng nhập mở được trên Edge ở bản sáng và bản tối. Từ laptop dùng để triển khai, khoảng một phần tư số lần tải lớn từ VPS bị đứng, qua SSH cũng vậy. Ngay trên VPS thì 40 trên 40 lần đạt, nên lỗi nằm ở đường mạng giữa hai nơi.

### Thử với AI thật · 23/12/2026

Chủ dự án đồng ý một lượt thử trên trang thật, trong một dự án mẫu với nội dung bịa.

| Việc | Kết quả |
| --- | --- |
| Một câu hỏi | Đạt, 11,8 giây, một lần gọi AI |
| Câu nối tiếp "bảng giá đó" | Đạt, hiểu đúng, hỏi duyệt sau 17 giây |
| Gọi Codex và Antigravity, nhắn chen sau 2 giây | Đạt, hai AI làm cùng lúc, kết luận theo lời nhắn chen sau 26 giây |
| Lưu tệp mới | Lần đầu không đạt: người phản biện không trả lời, bản nháp được giữ. Sau khi sửa thì bấm **Làm tiếp** và đạt trong 23 giây |
| Sửa một dòng, duyệt, hoàn tác | Đạt, 33 giây từ lúc duyệt, hoàn tác trả lại đúng nội dung cũ |

Đã sửa sau lượt thử, mỗi điểm có bài kiểm thử:

- Người phản biện im lặng thì Hub gửi tệp kèm câu hỏi, thử model nhẹ, rồi nhờ tài khoản khác. Trước đó Hub dừng.
- Hub tự chọn người phụ trách thì bỏ qua tài khoản còn từ 20% hạn mức trở xuống, nếu có người khác.
- AI xuống dòng thì màn hình cũng xuống dòng. Trước đó các dòng bị nối lại.
- Thay đổi chỉ gồm tài liệu không còn hiện như một cảnh báo.

Sau đó Hub gửi sẵn tệp cho Antigravity ngay từ đầu và dặn không chạy lệnh. Hai tin thử thêm cùng ngày:

| Việc | Kết quả |
| --- | --- |
| Hỏi Antigravity về một tệp | Đạt, trả lời ngay lần đầu, đúng nội dung. Máy chủ mất 13 giây, trang nhận sau 37 giây vì đường mạng từ VPS tới laptop bị kẹt |
| Codex sửa một dòng, Antigravity phản biện, hoàn tác | Đạt, phản biện ngay lần đầu. 45 giây từ lúc duyệt, trong đó phản biện khoảng 31 giây ở mức suy luận Cao |

Mỗi trường hợp chỉ thử một lần. Việc sửa không còn dừng vì im lặng, nhưng chưa nhanh hơn lượt trước (33 giây).

Vì vậy thay đổi ngắn chỉ gồm tệp `.md` hoặc `.txt` nay được phản biện ở mức Vừa thay cho mức Cao. Mã nguồn, thay đổi dài, tệp hướng dẫn AI như `AGENTS.md` và lần xem lại sau khi có lỗi vẫn giữ mức đã định. Phần này mới thử với AI giả, chưa đo thời gian với AI thật.

Giới hạn đã biết:

- Máy còn bản cũ chạy cạnh máy đã lên bản mới có thể đứng đồng bộ ở tệp có tên chỉ khác chữ hoa chữ thường. Nên cập nhật các máy gần như cùng lúc.
- Dự án không nhận tệp `.csv`. Đính kèm vào tin nhắn thì được, tối đa 60 KB.
- Cuộc trò chuyện từ 3.000 tin trở lên mở chậm, khoảng 3 giây hoặc hơn.
- Quản trị viên quên mật khẩu chưa có cách đặt lại.

## Phòng làm việc chung và chọn model theo độ khó · 22/12/2026

- 159/159 bài Node và các bộ Edge đạt, gồm bộ mới `tests/crew-ui.mjs`: hai trợ lý chạy song song với model khác nhau, nhắn chen khi đang chạy, chọn đúng người nhận, duyệt rồi sửa song song, tắt chọn model tự động, 320 px và axe.
- Bài ngẫu nhiên chạy 4.819 phòng với 6.014 tin nhắn chen: phòng nào cũng kết thúc trong giới hạn lượt và không mất tin nào. Bài này chạy ngoài repo với AI giả lập.
- Đã thử giao thức bằng Codex 0.179.0 thật trong môi trường cách ly trên VPS, với nhà cung cấp giả lập, không dùng tài khoản nào: chen tin vào lượt đang chạy, đổi model và mức suy luận theo lượt, báo hết hạn mức, đọc được tệp và bị chặn khi ghi. Bỏ `codex-code-mode-host` ra thì lần gọi công cụ lỗi, có tệp thì chạy.
- Một lượt soát mã độc lập nêu 10 lỗi, đều đúng và đã sửa kèm bài thử cho các lỗi chính. Nặng nhất: phòng chung ghi đè khóa của tài khoản API và Access Token, kế hoạch trên 5 bước bị từ chối sau khi duyệt, lời nhắn giữa chừng có thể làm bỏ bản nháp tốt.
- Đã triển khai bản `20261222042950`. Ba dịch vụ hoạt động, không khởi động lại bất thường. `app.js`, `app.css` và trang chính khớp bản dựng, cơ sở dữ liệu nguyên vẹn, tài khoản đã ghi nhớ vẫn vào thẳng. `codex-code-mode-host` và `rg` đã được tự bổ sung.
- Lượt thật trên web, dự án mẫu "Thử nhóm", tài khoản Mây (Codex): Mây giao phần tìm lỗi cho `gpt-6.3-astra` mức cao, phần liệt kê cho `gpt-6-luna` mức thấp, hai trợ lý chạy song song. Tin nhắn riêng cho trợ lý được xử lý ngay trong lượt đang chạy, tin cho Mây được trả lời khi trợ lý còn làm. 5 lượt, khoảng 47 giây, 117.055 token, trong đó phần lớn là đầu vào qua bộ nhớ đệm. `gpt-6-luna` đếm nhầm 1 bài kiểm thử, Mây tự phát hiện và sửa thành 6. Kết luận cuối khớp với tệp thật.
- Bản `20261222043651` sửa số lượt bị trùng khi chạy song song và căn phải nhãn tin nhắn chen. Đã kiểm tra trên trang thật phần nhãn, phần số lượt mới qua bài thử.
- Bản `20261222050929` sửa Hub Windows: hộp chọn thư mục từng nằm sau trình duyệt và khóa cả biểu mẫu, nay hiện trên cùng và không khóa. `Finora-Windows.cmd` chạy ngầm, mở lại thì về Hub đang chạy. Đã thử hộp chọn và tệp mở Hub trên Windows thật bằng hồ sơ tạm. Gói trên web khớp bản dựng và qua bài thử ghép máy. Chưa thử đồng bộ thư mục giữa hai máy vật lý.
- Đồng bộ thật giữa PC và VPS trên dự án mẫu "Thử nhóm": lần đầu nhận 2 tệp, sửa trên máy lên VPS sau khoảng 3 giây, sửa từ web về máy sau khoảng 5 giây, nội dung khớp.
- Bản `20261222073439` bỏ các tab trên thanh đầu trang, chuyển Hạ tầng vào Trung tâm Hybrid, gỡ Tổng quan và Mô phỏng. Đã xem trên trang thật, đường dẫn cũ của Hạ tầng mở đúng mục mới.
- Bản `20261222074539` cho phép ghép máy Windows một lần. Đã thử bằng hồ sơ tạm: tắt đột ngột rồi mở lại, gói mới thay gói cũ, thu hồi, và tệp tự mở cùng Windows. Trên trang thật, tệp web và gói Windows khớp bản dựng, hai máy đang ghép tự kết nối lại sau khi triển khai. Chưa thử khởi động lại máy thật và chưa ghép máy thật bằng gói mới.
- Bản `20261222081419` đổi sang một thư mục đồng bộ chung và cho phép máy bằng một nút trên web, bỏ mã ghép. `tests/root.test.mjs` chạy hai Hub với một VPS mẫu: tạo dự án, thả thư mục mới, sửa qua lại, xóa có bản lưu, mất ổ đĩa, mất mạng. `tests/finora-windows-ui.mjs` chạy trọn luồng bằng gói ZIP trong Edge. Trên trang thật, tệp web và gói Windows khớp bản dựng, hai máy chạy gói cũ tự kết nối lại. Chưa thử gói mới trên PC và laptop thật.
- Chưa thử với AI thật: nhiều tài khoản và Antigravity trong cùng phòng, sửa tệp song song, sửa lại khi bị phản biện.

## Làm việc nhóm thật trên web · 22/12/2026

- Dự án mẫu "Thử nhóm", Mây (trưởng nhóm, Codex), Bơ (Codex), Mochi (Antigravity). Mây lập kế hoạch và viết hai tệp sau khi người dùng duyệt, 6/6 bài kiểm thử đạt, Bơ và Mochi đồng ý, Hub lưu trên VPS. Khoảng 50.800 token. Chạy lại độc lập cũng đạt, bốn bản cố ý làm hỏng đều bị phát hiện.
- Chưa thử với AI thật: tự sửa khi kiểm thử lỗi và trường hợp người phản biện không đồng ý.
- Trạng thái "Xong · error" đã thay bằng "Codex có lưu ý, vẫn đang chạy". Nội dung lưu ý nằm trong nhật ký `finora-engine`, dòng bắt đầu bằng `CLI notice`. Lưu ý hiện tại là Codex trên VPS thiếu `codex-code-mode-host`. Lượt chạy vẫn hoàn tất nhưng mọi lần Codex gọi công cụ đọc tệp đều lỗi, nên nó chỉ dùng nội dung Hub gửi kèm. Xem mục Phòng làm việc chung.

## Bố cục gọn · 22/12/2026

- Thanh chat khi trống cao 98 đến 102 px ở bốn cỡ màn hình đã đo. Trước đó đo được 178 px ở cửa sổ 945 × 949. Ô nhập tự cao theo nội dung rồi cuộn.
- Hai thanh bên kéo giãn bằng chuột hoặc phím mũi tên, thu gọn, mở lại và giữ nguyên sau khi tải lại trang. Trên cửa sổ hẹp, thanh bên mở chồng lên khung chat. Bài thử ở `tests/panes-ui.mjs`.
- Ô chọn "Tự phân công, sửa và kiểm thử" trước đây không hiện khung, nay hiển thị rõ trạng thái bật hoặc tắt.
- Đã triển khai bản `20261222032446`. Trên trang thật, tài khoản đã ghi nhớ vẫn vào thẳng sau khi cập nhật và thanh chat cao 99 px.

## Ghi nhớ đăng nhập · 22/12/2026

- Bài máy chủ: mở lại sau 20 ngày không dùng, hết hạn sau 30 ngày, thiếu cookie hoặc thiếu mã phiên đều bị từ chối, chìa của máy khác không mở được, bản sao lưu cơ sở dữ liệu không chứa chìa dạng rõ. Đăng xuất, thu hồi và đổi mật khẩu đều xóa ghi nhớ.
- Bài Edge: tải lại, mở thẻ mới, giữ đúng dự án, thay máy chủ bằng tiến trình mới, chờ khi máy chủ khởi động lại, thu hồi từ máy khác, đăng xuất không để lại dữ liệu, axe và hai chiều rộng.
- Toàn bộ 131/131 bài Node và các bộ Edge đạt trước khi triển khai bản `20261222025503`. Trên trang thật: `app.js`, `app.css` và trang chính khớp bản dựng, ô ghi nhớ hiển thị, cơ sở dữ liệu nguyên vẹn. Tài khoản thật đã ghi nhớ vẫn vào thẳng phòng làm việc sau hai lần tải lại và khi mở thẻ mới.

## Kiểm tra trên PC và đồng bộ hai chiều · 22/12/2026

Chạy trong bản sao tách riêng với dữ liệu mẫu. Không đụng hồ sơ Hub đang có trên PC. Trên VPS chỉ đọc trạng thái dịch vụ.

- TypeScript, bản Windows và bản web dựng được. 130/130 bài Node đạt, gồm bài E5 thật, không bỏ qua bài nào. Tám bộ Edge cục bộ cũ, bộ đồng bộ mới và hai bộ web đều đạt. Gói Windows ZIP đã giải nén, ghép máy, nhận dữ liệu và khóa sau thu hồi.
- Đồng bộ hai chiều: hai hồ sơ Hub, hai thư mục và một engine VPS chạy trong máy. Bài Edge đi qua giao diện để bật, chọn giữa hai bản, khôi phục, từ chối lựa chọn đã cũ, xử lý tệp bị xóa, tắt khi mất mạng. Đạt axe và 5 chiều rộng từ 320 px.
- Bài thử ngẫu nhiên chạy 450 kịch bản với 8.137 bước sửa, xóa, mất mạng, mất phản hồi và sửa chen ngang. Không mất nội dung nào, các tệp đang đồng bộ đều khớp lại. Khi cố ý tắt sao lưu, bài thử báo 26 lần mất nội dung, tức là có khả năng phát hiện lỗi. Bài này chạy ngoài repo.
- Lỗi đã tái hiện và sửa: lệch giờ 5 phút làm kẹt quyền chạy, mất mạng ngắn làm hỏng lượt VPS, dừng sát lúc VPS lưu nhưng Hub báo chưa lưu, máy chỉ bật đồng bộ không hiện trạng thái cho máy khác.
- Gemini Hydrogen qua Antigravity đã đọc mã đồng bộ và phần quyền chạy, nêu năm điểm. Ba điểm về việc chọn bản chạy chen với lượt đồng bộ, đổi danh sách và lượt chạy mới là đúng, đã sửa. Điểm về lệnh trả quyền đến muộn không gây chạy trùng vì máy chủ từ chối, nhưng có thể làm máy hiển thị sai là đã mở khóa, đã sửa. Điểm còn lại không đúng với mã. Sáu yêu cầu để model mặc định và hai yêu cầu Gemini Carbon không trả nội dung.
- Chờ duyệt nhóm: đổi tên, đổi model, tắt, đăng xuất tài khoản, đổi tệp, mất quyền chạy, mất mạng và duyệt sau 5 phút đều dừng trước khi ghi.
- Bài `hybrid-ui` trước đó hỏng vì còn tìm bố cục hạn mức cũ, không phải lỗi sản phẩm. Đã sửa bài thử.
- Chưa thử: PC và laptop vật lý cùng lúc, đăng nhập tài khoản thật trên web, lượt AI thật có ghi tệp sau các thay đổi này. Bản này chưa được triển khai lên VPS.

## Finora Web · 21/12/2026

- Build Windows và web thành công. 73/73 kiểm thử Node đạt. Kiểm thử Edge riêng trên dữ liệu mẫu ở 1320 và 360 px đã chạy qua kích hoạt, TOTP, mời, đăng nhập, chia sẻ mã hóa, đồng bộ hai phiên, giữ cả hai bản khi sửa trùng và khóa tài khoản. Đổi mật khẩu, đọc lại bản mã cũ, chống dùng lại TOTP và kích hoạt song song được thử qua Node. Antigravity phản biện thiết kế và mã, mô phỏng các ca lỗi. Codex chạy kiểm thử thật trên laptop.
- Đã chạy hai dịch vụ web độc lập trên Oracle ARM64. Nhóm finora-web-https chỉ cho TCP đích 443, gắn vào VNIC chính. Chứng chỉ Let's Encrypt được xác minh từ laptop. Nội dung HTML, JS, CSS công khai khớp bản build. Các đường dẫn /api/account, /api/hybrid, /hub/action và /server.mjs trả 404. Dịch vụ Hub Windows và engine vẫn hoạt động riêng.
- Chrome trên laptop đã mở được trang đăng nhập và biểu mẫu kích hoạt đúng email. DNS của router đôi lúc trả NXDOMAIN trong khi trình duyệt, VPS và hai trình phân giải công cộng đã nhận đúng IP. Không đổi DNS hệ thống. Chưa kiểm thử đăng nhập, mời người thật, đồng bộ trên hai máy vật lý hoặc khôi phục sau thảm họa trên môi trường thật. Xem [hướng dẫn Finora](FINORA-WEB.vi.md).

## Mở lại kho laptop sau khi thử đổi kho

- Bản sửa đã build và đạt 71/71 kiểm thử Node. Đã chạy riêng `node tests/switch-ui.mjs` trên Edge với hồ sơ tạm và cổng ngẫu nhiên, không dừng Hub của người dùng.
- Đã kiểm tra chặn chuyển kho chưa ghép kể cả khi gọi trực tiếp, mở và đóng trang ghép mà không khóa phiên, nhận diện hồ sơ thiếu tệp và chỉ chuyển sau xác nhận khi đủ hồ sơ. Thao tác khởi chạy tiến trình đích trong kịch bản này được mô phỏng.

## Hợp nhất kho laptop vào kho chính

- Build thành công, 71/71 kiểm thử Node đạt với E5 thử nghiệm. Bảy nhóm giao diện Edge đạt. Kiểm tra phụ thuộc chạy ứng dụng không báo lỗ hổng. Bộ mới chạy qua HTTP cục bộ, kiểm tra xem trước, hủy, xác nhận và hiển thị xung đột từ 320 đến 1440 px.
- Windows OpenSSH thật kết nối máy chủ SSH mẫu. Đã tạo hai kho với mật khẩu 10 ký tự, thử chặn mật khẩu 9 ký tự, thu hồi giữa xem trước và ghi, hợp nhất, đối chiếu ở hồ sơ PC, gửi phản hồi về laptop và kiểm tra chạy lại không thêm mục trùng.
- Đã xác minh bản sao SQLite chứa dữ liệu mã hóa, tham chiếu ghi chú, tệp đính kèm, tiến độ, nhánh, giới hạn chia sẻ và xóa. Có ca thay đổi sau xem trước, phiên hết hạn, hủy, lỗi giữa giao dịch, mất phản hồi sau khi VPS nhận dữ liệu và đọc lại hàng chờ từ SQLite. Sau phản biện của Antigravity, đã kiểm tra tranh chấp thao tác, thu hồi phiên và xóa đồng thời lúc hợp nhất.
- Chỉ dùng hồ sơ tạm và dữ liệu mẫu. Chưa thực hiện thao tác hợp nhất trên kho cá nhân, VPS thật hoặc hai máy vật lý. Việc ghi trên laptop dùng một giao dịch. VPS tiếp nhận theo từng lô nên khi mất mạng có thể tạm thời chỉ nhận một phần.

## Khôi phục khóa kho chính bằng mật khẩu

- Build đạt. 64/64 kiểm thử Node đạt với E5 trong hồ sơ thử. Kiểm tra phụ thuộc chạy ứng dụng không báo lỗ hổng. Bản kiểm thử dùng Windows OpenSSH, máy chủ SSH mẫu và hai hồ sơ Hub với kho SQLite tạm. Sau khi ghép bằng mật khẩu, hai hồ sơ tự nhận ghi chú của nhau qua cơ chế đồng bộ của Hub. Khóa mã máy đã chặn lần đồng bộ tiếp theo.
- Đã thử sai mật khẩu quản trị, sai mật khẩu khôi phục, đổi máy chủ, sửa bản mã, bản khóa thuộc kho khác, kho trống, mất phiên, ghi từ phiên cũ và thu hồi. Kiểm thử mã lưu bản khóa dùng hệ thống tệp giả lập để mô phỏng quyền Linux, liên kết tượng trưng và ngắt ngay trước khi đổi tên.
- Edge kiểm tra bảng quản trị ở 320 px, bật, đổi, tắt, yêu cầu nhập lại mật khẩu, chọn khôi phục khi ghép và chặn dùng chung mật khẩu máy. Antigravity phản biện mã và mô phỏng lỗi bằng suy luận. Đã bổ sung kiểm tra kho trống, độ dài theo byte, xung đột cập nhật và tài liệu về giới hạn của việc đổi mật khẩu.
- Trên VPS thật chỉ xác minh đường đọc qua SSH và trạng thái chưa bật khôi phục. Chưa lưu bản khóa thật, chưa ghép và thử đồng bộ trên PC cùng laptop vật lý. Bản cập nhật này không cần cài lại dịch vụ VPS.

## Bổ sung ghép trực tiếp qua VPS

- Build thành công, 61/61 kiểm thử Node và sáu nhóm Edge cục bộ đạt. Máy chủ SSH mẫu dùng khóa tạm. Windows OpenSSH thật đăng ký kho riêng, ghép đúng khóa kho chính và kiểm tra thu hồi. Có ca sai dấu vân tay, đổi thông tin sau kiểm tra, sai mật khẩu, hết hạn, thiếu xác nhận tạo kho, mất phản hồi khi cấp SSH và chặn ghi đè hồ sơ.
- Edge mô phỏng bộ chọn thư mục và phản hồi của VPS, kiểm tra bàn phím, mức thu phóng theo chiều rộng 320–1280 px, xử lý lỗi, xóa mật khẩu và luồng dùng tệp cũ. Antigravity phản biện mã cùng các tình huống tranh chấp, lỗi mạng và hoàn tác. Chưa kiểm thử đổi kho giữa hai phiên Windows thật.
- Oracle thật chỉ được kiểm tra qua SSH đã đối chiếu dấu vân tay, gồm trạng thái dịch vụ, khả năng hỗ trợ ghép và thông tin tổng hợp về kho. Không đọc nội dung hội thoại, tạo tài khoản, cấp SSH mới hoặc triển khai dịch vụ. Chưa xác nhận ghép và đồng bộ với PC vật lý.

## Kiểm tra trên laptop sau bàn giao · 21/12/2026

- Node.js 24.22.1, Windows OpenSSH và Edge. Build thành công. 57/57 kiểm thử Node đạt với E5 thật trong hồ sơ thử. Kiểm tra phụ thuộc chạy ứng dụng bằng `npm.cmd audit --omit=dev` không báo lỗ hổng. Vite vẫn cảnh báo dung lượng gói JavaScript và chỉ thị của thư viện biểu tượng.
- Tái hiện trên Edge với phiên khóa và mở khóa. Trước khi sửa, `#hybrid` bị định tuyến sang Kết nối AI. Đã kiểm tra mở trực tiếp, tải lại, đổi hash từ phòng chat, Quay lại/Tiến tới, mở nhiều lần, Escape, trả tiêu điểm và giữ bản nháp trên màn hình rộng và hẹp.
- Sáu nhóm Edge biệt lập đạt. Có kiểm tra 16 kích thước phòng chat, 11 kích thước Hybrid, các tiêu chí axe trong kịch bản, chọn và gỡ tệp kết nối, tải E5, nhập dữ liệu mẫu có lựa chọn, chuyển chế độ tìm kiếm, thu hồi quyền khi ngoại tuyến, tách mã đăng nhập, hạn mức theo nơi chạy và xem kết quả mẫu trên VPS. Hộp chọn khóa SSH dùng phản hồi giả lập, không chọn khóa thật.
- Hai hồ sơ tạm trên cùng laptop dùng hai phiên Edge, hàng đợi và kho SQLite cục bộ. Đã thử giao việc cả hai chiều qua giao diện và chạy Node Test thật sau khi duyệt ở cả hai đầu. Đã chặn quyền ghi Codex ở bước chờ duyệt và thử thu hồi. Không gọi AI để ghi tệp thật.
- Sau phản biện của Antigravity, đã thêm tình huống mất mạng trước và sau khi giao việc, mất phản hồi, nhận lại cùng mã yêu cầu, rút việc trong khi đồng bộ, thay đổi thư mục lúc áp dụng tệp, mất phản hồi khởi chạy VPS và tra lại kết quả sau khi khởi tạo lại dịch vụ. Dùng lỗi mô phỏng và bước thực thi VPS mẫu.
- Chưa ghép laptop với máy chính, chưa thử hai máy vật lý, tắt máy Windows giữa lượt thật, chạy AI trên Oracle ARM64 trong phiên này, tài khoản AI trả phí hoặc cạn hạn mức thật. Không đưa các thay đổi lên VPS. Phần thay đổi hàng đợi trong `server/bridge.mjs` chỉ được kiểm tra cục bộ. Các kết quả bên dưới là ghi nhận của phiên trước.

### Lặp lại kiểm thử cô lập

Sau khi build, dùng `npm.cmd run e2e:local`. Bộ này tự chọn một cổng trống, bỏ cờ thử ARM, không dùng đường SSH, hồ sơ người dùng hay Hub đang mở. Kiểm thử Node E5 được bỏ qua khi không có mô hình trong thư mục `AI-Memory-Hub/model-e5-v1` dưới `LOCALAPPDATA` của tiến trình thử.

## Bản 2.0 · Hybrid

- 50 kiểm thử Node đạt, gồm phân tách hồ sơ và dự án, kiểm tra xung đột tệp, từ chối liên kết, ghép máy, giao việc qua hàng đợi mã hóa, dự phòng API cho bước đọc và chia sẻ ghi chú theo người nhận.
- Edge kiểm tra 11 kích thước màn hình cho Hybrid, 16 cho phòng chat, cùng kiểm tra tự động axe ở các màn hình chính. Kiểm tra tạo dự án, gắn thư mục mẫu, chọn tệp, đẩy, áp dụng về máy, gỡ bản trên VPS và chuyển nơi thực hiện.
- Oracle ARM64 chạy Node Test trong vùng cách ly, nhận tệp mẫu và trả kết quả về chat. Đã thử quy trình ba bước. Bộ kiểm tra tích hợp bật qua biến môi trường `HUB_ARM_TEST=1` khi chạy `npm run e2e`.
- Codex và Antigravity đã tạo được liên kết đăng nhập từ VPS. Dừng trước xác nhận của chủ tài khoản. Chưa kiểm chứng phiên thuê bao thật, tính phí API hoặc cạn hạn mức thật. Thử dự phòng bằng lỗi mô phỏng. Kiểm thử hai thiết bị dùng hai phiên thử nghiệm, chưa chạy trên hai máy vật lý.
- Sáu nguồn thu nhận hội thoại cần được bật riêng. Không lấy lịch sử cá nhân để chạy bộ kiểm thử.

## Bản 1.1

- 44 kiểm thử Node. Có kiểm tra hai người dùng trùng mã cuộc trò chuyện, tranh vé đăng ký, sai mật khẩu, hết hạn, khóa thiết bị, tách phiên, phân quyền, đếm token và E5 đa ngôn ngữ.
- Bốn bộ giao diện dùng Edge. Bổ sung kiểm tra 16 kích thước từ 320 đến 2560 px, thẻ hạn mức, số token, tệp, gợi ý @ và vòng đăng ký, đăng xuất, đăng nhập trên hồ sơ thử.
- Trên Oracle, khóa SSH thử chỉ chạy lệnh chuyển tiếp. Khi chưa xác thực, yêu cầu đọc trạng thái, dữ liệu và danh sách thành viên đều nhận 403. Khóa thử đã thu hồi. Chưa tạo hộ tài khoản quản trị hoặc mời người thật. Chưa thử trọn quy trình nhiều máy vật lý của công ty.
- Đã thử cài và xác nhận phiên bản Codex, Claude Code, Antigravity trong thư mục tạm. Đã đọc hạn mức Codex và Antigravity thật. Claude Code chưa đăng nhập. Đã chạy quy trình do Codex lập với Antigravity phản biện. Đã kiểm tra ZIP và bộ đọc desktop bằng dữ liệu mẫu, chưa kiểm tra giao diện desktop có phiên đăng nhập thật.
- Tham khảo [OWASP về lưu mật khẩu](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [quản lý phiên](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) và [giới hạn quyền khóa OpenSSH](https://man.openbsd.org/sshd.8). Cần lưu cả dữ liệu tài khoản trên VPS và cấu hình SSH nếu lập kế hoạch phục hồi toàn công ty. Bản sao hội thoại riêng lẻ không đủ để phục hồi danh sách người dùng.

## Cập nhật về đồng bộ tự động và cây kiến thức

- Sáu nguồn được để tắt để chủ tài khoản bật riêng. Hook dự án Hub đã tạm dừng. Đếm tệp phiên giúp ước lượng nguồn tương thích trước khi bật.
- Bộ thử tự động sử dụng nhật ký mẫu của ba CLI cùng thư mục bản xuất giả lập. Đã thử dòng ghi dở, tệp lớn, khởi động lại, đổi vị trí tệp, nhập trùng, tạm dừng và tiếp tục. Bộ thử tiện ích mô phỏng chuyển trang và thu hồi quyền theo trang. Chưa dùng phiên đăng nhập thật của người dùng để thử thu tự động.
- Hồ sơ thử biệt lập đã ghép qua giao diện, kiểm tra khóa kho và thử theo dõi nguồn, phân nhánh, duyệt, chia sẻ, thu hồi, xem nguồn, bàn phím và bố cục. Máy vật lý thứ hai vẫn cần xác minh.
- Antigravity góp ý về nhập trùng, mất vị trí đọc, chia sẻ nhầm giữa dự án và nguy cơ làm mất nhánh thủ công. Bản cập nhật yêu cầu xác nhận chia sẻ, có bộ lọc mục dùng chung và giữ nhánh thủ công khi nạp thêm tin.
- Tham khảo [đăng ký tập lệnh trình duyệt](https://developer.chrome.com/docs/extensions/reference/api/scripting), [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) và [khóa định danh tiện ích](https://developer.chrome.com/docs/extensions/reference/manifest/key). Kiểm thử mô phỏng chưa xác nhận cấu trúc trang thật hiện tại của từng nhà cung cấp.

## Phạm vi đã chạy

| Hạng mục | Kết quả quan sát |
|---|---|
| Dịch vụ thật | Oracle ARM chạy `memory-hub-m0`, systemd báo active và enabled. Dịch vụ nghe tại `127.0.0.1:47831`. Đã đối chiếu mã băm giao diện và mô-đun đồng bộ với repo Windows |
| Mở ứng dụng | Đường dẫn từ `start.html` vào phòng làm việc trong Edge trả HTTP 200, kết nối luồng sự kiện và API thành công. Trình duyệt thiếu khóa bị chặn ở phòng làm việc |
| Hai AI | Codex trả lời, Antigravity nhận bước tiếp để phản biện. Có lịch sử tại **Cá nhân**. Một lượt Antigravity từng lỗi ở bước cuối, sau điều chỉnh nội dung giao việc và cách kết thúc tiến trình đã chạy lại thành công |
| Bàn giao tệp | Dùng MCP tạo yêu cầu, duyệt trên Hub, Codex tạo tệp trong repo thử, Node Test kiểm nội dung, Antigravity phản biện. Đọc lại tệp qua `get_artifact` và xác minh đúng 6 byte `HUB_OK`. Xem việc mới nhất ở **Xác minh quy trình** |
| Đồng bộ | Hai hồ sơ thiết bị riêng trên cùng máy Windows trao đổi dữ liệu qua Oracle thật, gồm ghi chú, phản hồi và xóa. Đã kiểm tra lại hai hàng chờ trống sau đồng bộ |
| Nhập, sao lưu | Đã dùng dữ liệu mẫu trên các bộ đọc, thử khóa sai, nhập lặp, mất phản hồi và khôi phục vào nơi riêng. Có bản sao SQLite trên cả Windows và VPS. Chưa thay thế cơ sở dữ liệu đang phục vụ |
| Giao diện | Cả hai bộ thử Edge đạt ở 9 chiều rộng. Đã kiểm tra bàn phím, chuyển màn hình, hộp thoại, nút quy trình, nhập, tìm hiểu ngữ cảnh, lưu ghi chú, tiến độ, từ chối yêu cầu MCP, xóa, bảng bên trên màn hình nhỏ, mô phỏng mất kết nối và các tiêu chí axe có trong bộ thử |

## Cách kiểm tra lại

Chạy từ thư mục repo. Các bộ thử dùng hồ sơ tạm và dữ liệu mẫu, không cần mở Hub và không nối vào Hub đang mở.

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run test:web
npm.cmd run e2e
npm.cmd audit --omit=dev
```

- Bộ 33 kiểm thử Node trước bản 1.1 đã đạt. Các trường hợp gồm 100 sự kiện qua sự cố mất phản hồi sau 37 mục, xung đột tiến độ, tranh quyền chạy, dấu xóa, 3 bộ đọc trình duyệt trên dữ liệu mô phỏng, vòng lặp hàng chờ và lọc nhãn **Cần tránh**.
- Trước 22/12/2026 có thêm 18 lượt ở màn **Mô phỏng**. Màn này đã được gỡ. Kịch bản giao diện của các trang trên máy được liệt kê trong `tests/local.mjs`, của trang web trong lệnh `test:web` ở `package.json`.
- Ở bản 1.1, tìm kiếm trả tài liệu mong đợi trong 5 kết quả đầu cho cả 20 truy vấn mẫu tiếng Việt. Cả hai chế độ so sánh đều đạt 20/20. Cần thêm dữ liệu thực tế để kết luận về lợi ích của cách xếp hạng mới.
- Vite có cảnh báo chỉ thị cấp mô-đun của thư viện biểu tượng. Bản dựng và kiểm thử trình duyệt đều hoàn tất.

## Những phần cần xác nhận trong môi trường của chủ tài khoản

| Phần | Cách xác nhận |
|---|---|
| Claude | Claude Code chưa đăng nhập khi bàn giao. Trên Hub cá nhân, vào **Cài đặt → Công cụ AI trên máy** và bấm **Đăng nhập** ở Claude Code. Sau đó vào **Sao lưu và khởi động → Phần bổ sung** và bấm **Nối với Hub** ở thư mục của dự án. Duyệt MCP, gọi `get_context` rồi `delegate_task` từ phiên Code. Đối chiếu việc trong Hub |
| Gemini | Chưa gọi API thật. Chọn API với khóa của người dùng hoặc kiểm tra tiện ích trên Gemini Web đã đăng nhập |
| Hook CLI | Cấu hình dự án đã ghi. Thử bằng JSONL mẫu qua chương trình nhận. Cần xác nhận mỗi ứng dụng thực sự phát Stop và cung cấp transcript đúng định dạng. Kiểm tra trước khi dùng với hội thoại quan trọng |
| Trình duyệt | Đã thử bộ đọc mô phỏng và giao tiếp với chương trình Windows bằng dữ liệu mẫu. Cần chủ tài khoản nạp tiện ích, đăng ký trình duyệt từ giao diện và xác nhận trên các trang đang đăng nhập |
| Máy khác | Cần ghép một máy Windows vật lý khác và kiểm tra đồng bộ hai chiều bằng tài khoản AI khác. Mã nguồn dự án phải đồng bộ riêng |
| Tạo ảnh | Đã kiểm chứng luồng tệp văn bản. Chưa xác nhận Codex có thể tạo ảnh thật trong môi trường này |
| Quy mô | Chưa đo tải nhiều năm lịch sử và chi phí API. Hub cá nhân dùng SQLite ở hai đầu, nội dung mã hóa trên Windows, máy chủ thấy mã sự kiện, máy, việc và thông tin đồng bộ. Tìm kiếm thực hiện trong bộ nhớ máy Windows |

## Quyết định sau phản biện

Antigravity đã phản biện quy trình, cách báo trạng thái và giao diện hẹp. Phần triển khai tách dữ liệu mô phỏng, ưu tiên không gian đọc, hiển thị tiến độ và nguồn bài học, đồng thời yêu cầu đối soát khi việc bị gián đoạn. Kết quả kiểm thử Node được kiểm tra bằng số bài đạt và phiên bản mã. Giữ bước phê duyệt của người dùng với yêu cầu MCP và việc chạy mã dự án.

Đặc tả ban đầu đặt mục tiêu Docker Compose, PostgreSQL và pgvector. Bản cá nhân hiện dùng Node.js, SQLite, SSH và systemd để tận dụng VPS hiện có. Ghi nhớ được giữ theo dự án, truy xuất bằng từ khóa và, khi có model E5, theo ý. Chưa có đồ thị quan hệ ngữ nghĩa nhiều tầng, huấn luyện lại mô hình, hoặc sao chép tự động mọi phiên riêng của nhà cung cấp. Không suy ra đã đạt mọi tiêu chí M2–M5 từ các ca mô phỏng.

Xem [hướng dẫn sử dụng](HUONG-DAN.vi.md) để ghép máy và kiểm tra bản sao.



## Finora web 2.0

- `npm.cmd run test:web` dựng bản web rồi kiểm tra dịch vụ và giao diện bằng Edge: quyền, xác minh hai bước, đăng nhập và ghi nhớ đăng nhập, tài khoản AI, Phòng làm việc, Ghi nhớ, nhập hội thoại, các cỡ màn hình, tiện ích trình duyệt và trang ghép máy. Các AI trả lời bằng nội dung mẫu.
- `tests/web-layout.mjs` mở các màn hình và hộp thoại ở nhiều cỡ màn hình, sáng và tối, dùng bàn phím và bấm từng nút, kèm axe. Đặt `HUB_SHOTS` tới một thư mục có sẵn để lưu ảnh. Khi duyệt ảnh, xem cả màn hình hẹp và màn hình ngang. Dữ liệu thử nghiệm không dùng mật khẩu thật.
- Sau khi build Windows, chạy `ops/Package-Windows.ps1`, rồi `node tests/finora-windows-ui.mjs`. Ca này giải nén ZIP ở thư mục tạm, ghép máy bằng giao diện, nhận dữ liệu mẫu và kiểm tra giao diện khóa sau thu hồi. Đường truyền đến Finora được thay bằng máy chủ kiểm thử cục bộ.
- Đã xác minh HTTPS và chạy kiểm thử Node trên engine Finora ARM64 cùng E5 với hồ sơ tạm. Chưa dùng hai máy vật lý, hạn mức thật hay tài khoản AI của nhân viên. Xem [hướng dẫn Finora](FINORA-WEB.vi.md).
