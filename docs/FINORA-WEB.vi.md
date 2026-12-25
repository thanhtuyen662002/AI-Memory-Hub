# Finora trên web
Trang [memory.finora.io.vn](https://memory.finora.io.vn) giữ bộ nhớ chung của bạn: ghi nhớ và bản tóm tắt ngắn của từng cuộc trò chuyện. AI chạy trong Hub Windows, trên máy của bạn. Cách cài và cách làm việc với AI nằm ở [hướng dẫn cho Windows](HUONG-DAN.vi.md).

[Bắt đầu](#bắt-đầu) · [Cái gì nằm ở đâu](#cái-gì-nằm-ở-đâu) · [Ghi nhớ](#ghi-nhớ) · [Tài liệu](#tài-liệu) · [Việc đã làm](#việc-đã-làm) · [Dự án](#dự-án) · [Máy của bạn](#máy-của-bạn) · [Dung lượng](#dung-lượng) · [Bảo mật](#bảo-mật) · [Thành viên](#thành-viên) · [Phạm vi](#phạm-vi-và-bảo-mật) · [Vận hành](#vận-hành)

## Bắt đầu
1. Mở liên kết mời mà người quản trị gửi riêng cho bạn. Liên kết dùng một lần, trong 24 giờ, hết hạn thì xin liên kết mới.
2. Nhập mật khẩu từ 10 ký tự hai lần, rồi bấm **Kích hoạt tài khoản**. Hãy cất mật khẩu cẩn thận, vì không ai đặt lại được khi bạn quên.
3. Bấm **Tải Hub Windows** và làm theo [các bước cài trên máy](HUONG-DAN.vi.md#cài-trên-một-máy). Trang web không trò chuyện với AI.

Trên máy của riêng bạn, chọn **Ghi nhớ đăng nhập trên máy này** để chỉ phải đăng nhập lại sau 30 ngày không dùng. Không chọn thì trang tự khóa sau 30 phút không dùng và đăng xuất sau 12 giờ.

## Cái gì nằm ở đâu

| Nội dung | Nằm ở |
|---|---|
| Ghi nhớ, bản tóm tắt của từng cuộc trò chuyện, danh sách dự án | VPS và mọi máy của bạn |
| Phần chữ của tài liệu dự án | VPS và mọi máy của bạn. Tài liệu bật **Chỉ giữ trên máy này** thì chỉ nằm trên máy đó |
| Toàn bộ cuộc trò chuyện, tệp đính kèm, bản nháp | Máy đã trò chuyện |
| Mã nguồn | Máy của bạn. Muốn dùng ở máy khác thì đưa qua GitHub |
| Phiên đăng nhập của các AI | Máy đã đăng nhập |

## Ghi nhớ
Ghi nhớ là điều mọi AI trong dự án cần biết, ví dụ quy định của công ty.
1. Chọn dự án ở đầu trang, rồi bấm **Thêm ghi nhớ**.
2. Viết điều cần nhớ, rồi bấm **Lưu**. Bật **Luôn áp dụng** nếu mọi tin nhắn đều cần điều này.
- **Sửa hoặc bỏ:** bấm dấu ba chấm để **Sửa**, **Dùng cho mọi dự án** hoặc **Bỏ ghi nhớ**. Lỡ bỏ thì bấm **Hoàn tác**, hoặc mở mục "Đã bỏ" rồi bấm **Dùng lại**.
- **Có thể trùng hoặc trái nhau** gom các ghi nhớ nói cùng một điều hoặc ngược nhau. Bấm **Chỉ giữ điều này** ở điều đúng, hoặc báo đây là các điều khác nhau để Hub không hỏi lại. Điều không giữ nằm trong phần **Đã bỏ**.
- Ghi nhớ tới các máy đang mở sau vài giây.

## Tài liệu
Đưa tài liệu thiết kế, quy trình, bảng mã hàng… vào một lần, AI trên mọi máy tra được và nói lấy từ tệp nào, trang nào.
1. Ở phần **Tài liệu**, bấm **Thêm tài liệu** hoặc kéo tệp thả vào. Trong Hub Windows, phần này nằm cạnh Ghi nhớ.
2. Bấm vào tên tài liệu để xem đúng phần chữ AI đọc được. Ô tìm kiếm tìm trong mọi tài liệu của dự án.
- **Nhận:** PDF, Word, Excel, PowerPoint, CSV, TXT, MD. Mỗi tệp tối đa 30 MB trên trang web, 100 MB trong Hub Windows, và 4 triệu chữ cái. Cả dự án tối đa 20 triệu chữ cái.
- **Tài liệu mật:** thêm bằng Hub Windows và bật **Chỉ giữ trên máy này**. Tài liệu không lên VPS và không sang máy khác. Hai điều cần biết: AI bạn hỏi vẫn nhận phần nó tra được, và bản tóm tắt cuộc trò chuyện vẫn vào bộ nhớ chung.
- **Chưa đọc được:** PDF chụp từ giấy, hình vẽ, tệp có mật khẩu, và định dạng cũ .doc, .xls, .ppt (hãy lưu lại thành .docx, .xlsx, .pptx).
- **Bản mới:** thêm tệp cùng tên, bản mới thay bản cũ trên mọi máy.
- Hub chỉ giữ phần chữ, không giữ tệp gốc. Chỗ giống mật khẩu hoặc khóa được ẩn đi.

## Việc đã làm
Khi một lượt trò chuyện xong, máy gửi lên một bản tóm tắt ngắn: đã làm gì, tệp nào đã sửa, còn gì dở. AI ở máy khác đọc bản này để biết việc trước đó.
- Muốn đọc đủ cuộc trò chuyện thì mở Hub Windows trên máy ghi trong bản tóm tắt.
- Bấm dấu ba chấm rồi **Xóa bản tóm tắt** để bỏ khỏi mọi nơi. Cuộc trò chuyện trên máy vẫn giữ nguyên.

## Dự án
Mở **Cài đặt**, rồi mở **Dự án** để tạo, ẩn hoặc hiện lại dự án. Mỗi dự án có ghi nhớ và bản tóm tắt riêng.

VPS không nhận tệp mới. Dự án còn tệp từ trước thì mục này hiện "Tệp cũ" để bạn tải về hoặc xóa.

## Máy của bạn
Mở **Cài đặt**, rồi mở **Máy của bạn** để tải Hub Windows và xem máy nào đang mở.
- **Máy bị mất:** mở **Bảo mật**, tìm máy đó rồi bấm **Đăng xuất**. Máy không nhận bộ nhớ chung nữa, còn những gì đã nằm trên máy thì vẫn ở đó.

## Dung lượng
Mỗi thành viên có 2 GB, người quản trị không giới hạn. Mở **Cài đặt**, rồi mở **Dung lượng** để xem đã dùng bao nhiêu.
- **Hết chỗ:** xóa bớt tài liệu, ghi nhớ và bản tóm tắt cũ. Phần mới vẫn an toàn trên máy và tự gửi khi có chỗ.
- **Cuộc trò chuyện từ trước còn trên VPS:** không tự mất. Bấm **Xóa khỏi VPS** nếu muốn dọn. Nút này chỉ mở khi một máy đang mở của bạn đã giữ đủ các cuộc đó, và xóa rồi thì không lấy lại được từ VPS.
- **Dùng lại từ đầu:** bấm **Xóa sạch**. Mọi ghi nhớ, tài liệu, gợi ý, bản tóm tắt và cuộc trò chuyện mất khỏi VPS và khỏi Hub trên mọi máy của bạn, cùng với bản nháp chưa lưu, mốc hoàn tác và bản sao dự án mà Hub giữ trên máy. Không lấy lại được. Máy đang tắt tự xóa khi mở lại. Dự án, thư mục, mã nguồn và tài khoản AI vẫn giữ nguyên. Bật **Xóa cả các dự án** thì danh sách dự án cũng trống. Thư mục trên máy vẫn còn, tạo lại dự án cùng tên trong Hub là dùng tiếp được. Phiên Codex hay Claude mở từ trước vẫn còn trong ứng dụng của nó, nhưng Hub không ghi nhận phiên đó nữa, nên hãy mở phiên mới.

## Bảo mật
Mở **Cài đặt**, rồi mở **Bảo mật**. Thấy nơi đăng nhập lạ thì bấm **Đổi** để đổi mật khẩu ngay, mọi nơi sẽ bị đăng xuất.

Bật xác minh hai bước:
1. Bấm **Bật**, rồi quét mã bằng ứng dụng xác thực trên điện thoại. Không quét được thì mở **Không quét được?**.
2. Nhập 6 chữ số trên điện thoại, rồi bấm **Bật xác minh**. Mọi nơi khác phải đăng nhập lại, kể cả các máy đang kết nối.
3. Bấm **Sao chép** hoặc **Tải tệp** để cất mã khôi phục ngoài điện thoại, rồi bấm **Tôi đã lưu mã**.

Mất điện thoại thì bấm **Mất điện thoại?** ở bước nhập mã, rồi nhập mã khôi phục. Mã này tắt xác minh hai bước, nên hãy bật lại sau khi vào được.

## Thành viên
Chỉ người quản trị thấy mục này, và phải bật xác minh hai bước trước.
1. Mở **Cài đặt**, rồi mở **Thành viên**. Nhập email, rồi bấm **Tạo liên kết mời**.
2. Gửi liên kết cho đúng người đó. Hub không tự gửi email.

Liên kết hết hạn thì bấm **Mời lại**, gửi nhầm thì bấm **Hủy lời mời**. **Khóa** đăng xuất một người trên mọi máy nhưng giữ dữ liệu, và **Mở khóa** cho họ dùng lại. Bấm dấu ba chấm rồi **Xóa dữ liệu** để xóa hết dự án, ghi nhớ và cuộc trò chuyện của một người, tài khoản của họ vẫn còn. Mỗi dòng cho biết người đó đang dùng bao nhiêu trong 2 GB.

## Phạm vi và bảo mật
- **Mật khẩu** không rời trình duyệt. Máy chủ chỉ giữ một dấu vết để so khớp.
- **Ghi nhớ và bản tóm tắt**, cùng cuộc trò chuyện và tệp còn lại từ trước, được mã hóa trên ổ đĩa, mỗi người một khóa riêng.
- **Máy chủ vẫn đọc được nội dung khi làm việc**, để hiện trên trang và tìm kiếm. Người nắm VPS và khóa của nó cũng đọc được, nên đây không phải mã hóa đầu cuối.
- **Phiên đăng nhập của các AI** nằm trên máy đã đăng nhập. Tài khoản AI từng đăng nhập trên VPS vẫn được giữ ở đó nhưng không còn dùng tới.
- **Máy chủ thấy** email, tên máy, thời gian và dung lượng. Những thứ này không mã hóa.
- **AI trên máy nhận** tin nhắn, phần trò chuyện và ghi nhớ liên quan, cùng tệp trong dự án. Nội dung đó đi tới hãng của AI bạn dùng.
- **Khóa và mật khẩu** Hub nhận ra trong tin nhắn thì được che trước khi lưu. Hub không nhận ra được hết, nên đừng dán mật khẩu vào tin nhắn.
- **Bản tóm tắt** lấy từ câu hỏi và câu trả lời, nên có thể nhắc lại điều bạn đã viết. Không muốn để trên VPS thì xóa bản tóm tắt đó.
- **Người khác trong Hub** không thấy ghi nhớ, bản tóm tắt và dự án của bạn.
- **Chưa có** đơn vị độc lập nào kiểm tra bảo mật của hệ thống.

## Vận hành
Phần này dành cho người quản lý VPS. Lệnh chạy từ thư mục mã nguồn trên Windows.
- **Dịch vụ:** `finora-https` (Caddy) nhận TCP 443 và chuyển vào `finora-web` ở `127.0.0.1:47840`. `finora-engine` chạy AI và kiểm thử ở `127.0.0.1:47841`, có khóa riêng.
- **Cổng:** không mở 478xx ra ngoài. Trên Oracle chỉ thêm TCP đích 443, stateful, nên đặt ở nhóm bảo mật gắn riêng với VNIC của VPS.
- **Cloudflare và chứng chỉ:** bản ghi A `memory` phải để chế độ `DNS only`, bật proxy thì chứng chỉ không cấp và gia hạn được. Caddy tự gia hạn qua cổng 443 (TLS-ALPN-01), không cần cổng 80.
- **Chuẩn bị:** cần Node.js 24 và PowerShell 7. Chạy `npm.cmd ci --ignore-scripts`, `npm.cmd test` và `npm.cmd run test:web`. Bộ cài `Cai-Hub-Windows.exe` lấy Node.js từ chính máy này, nên máy phải có đúng bản ghi trong `ops/Build-Setup.ps1`.
- **Triển khai:** `pwsh -NoProfile -File ops\web\Deploy-Web.ps1 -Folder <thư mục có hai tệp đăng nhập VPS>`. Không dùng `ops/Deploy.ps1`, tệp đó của Hub cá nhân.
- **Lần đầu:** thêm `-AdminEmail <email>` vào lệnh trên. Xong thì mở `ops/web/Kich-hoat-Finora.cmd` trên cùng tài khoản Windows để kích hoạt quản trị viên.
- **Báo `FINORA_BUSY`:** đang có AI chạy và máy chủ chưa đổi gì. Đợi xong rồi chạy lại, không ép khởi động lại.
- **Tự quay lại:** kiểm tra sau triển khai không đạt thì máy chủ về lại bản trước. Bản chỉ đổi trang web không ngắt AI đang chạy.
- **Quay lại bằng tay:** đợi hết AI đang chạy, trỏ `/opt/finora-web/current` về một thư mục trong `/opt/finora-web/releases`. Sau đó khởi động lại cả ba dịch vụ.
- **Phần mềm AI và tìm theo ý:** cập nhật AI ở **Cài đặt**, mục **Máy chủ**. `ops/web/model.sh` cài mô hình tìm theo ý vào `/opt/finora-web/model`.
- **Chế độ chỉ giữ bộ nhớ:** `enterprise/start.mjs` bật `memoryOnly`. Dịch vụ web từ chối cuộc trò chuyện, tệp và lệnh chạy AI, kể cả từ Hub Windows bản cũ.
- **Ổ đĩa:** khi VPS còn dưới 4 GB (hoặc 2% với ổ nhỏ) thì không ai ghi thêm được, kể cả người quản trị.
- **Dữ liệu:** `/var/lib/finora-web` (`web.db` và `rooms`) và `/var/lib/finora-engine`. Khóa ở `/etc/finora-web`, chứng chỉ ở `/var/lib/finora-https`.
- **Bản sao tự động:** `web.db` mỗi ngày một bản, giữ 14 bản, và một bản trước mỗi lần triển khai ở `/var/backups/finora-web`. Bộ nhớ của mỗi người có bản sao theo ngày, giữ tối đa 30 bản. Bản sao cũ nhường chỗ khi một thành viên sắp hết 2 GB.
- **Bản sao phải tự làm:** `finora-engine` không có bản sao tự động, và mọi bản sao đều nằm trên cùng VPS. Hãy chép dữ liệu và khóa ra nơi khác, rồi thử khôi phục ngoại tuyến.
- **Khóa:** không đổi khóa khi cập nhật, vì dữ liệu cũ sẽ không mở được. Không đưa khóa hay liên kết mời vào Git.
