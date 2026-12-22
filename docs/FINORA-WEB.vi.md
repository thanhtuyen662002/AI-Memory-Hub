# Finora trên web
Trang [memory.finora.io.vn](https://memory.finora.io.vn) là phòng làm việc chung với nhiều AI. Muốn các máy có cùng tệp, xem thêm [hướng dẫn cho Windows](HUONG-DAN.vi.md#phần-2-đồng-bộ-tệp-bằng-hub-windows).

[Bắt đầu](#bắt-đầu) · [Làm việc với AI](#làm-việc-với-ai) · [Duyệt và hoàn tác](#duyệt-kết-quả-hoàn-tác) · [Ghi nhớ](#ghi-nhớ) · [Dự án và tệp](#dự-án-và-tệp) · [Đồng bộ](#đồng-bộ-với-máy-tính) · [Tài khoản AI](#tài-khoản-ai) · [Bảo mật](#bảo-mật) · [Thành viên](#thành-viên) · [Phạm vi](#phạm-vi-và-bảo-mật) · [Vận hành](#vận-hành)

## Bắt đầu
1. Mở liên kết mời mà người quản trị gửi riêng cho bạn. Liên kết dùng một lần, trong 24 giờ, hết hạn thì xin liên kết mới.
2. Nhập mật khẩu từ 10 ký tự hai lần, rồi bấm **Kích hoạt tài khoản**. Hãy cất mật khẩu cẩn thận, vì không ai đặt lại được khi bạn quên.
3. Bấm **Cài đặt**, mở **Tài khoản AI** rồi kết nối AI bạn đang có. Các bước nằm ở phần [Tài khoản AI](#tài-khoản-ai).

Trên máy của riêng bạn, chọn **Ghi nhớ đăng nhập trên máy này** để chỉ phải đăng nhập lại sau 30 ngày không dùng. Không chọn thì trang tự khóa sau 30 phút không dùng và đăng xuất sau 12 giờ.

## Làm việc với AI
1. Chọn dự án ở góc trên bên trái, rồi bấm **Cuộc trò chuyện mới**.
2. Viết việc cần làm vào ô tin nhắn, rồi bấm **Gửi**.
3. Hub chọn một AI phụ trách, và AI đó tự gọi thêm AI khác khi cần. Bạn thấy từng AI đang làm gì ngay phía trên ô tin nhắn.
- **Tự chọn AI:** gõ `@` rồi chọn tên, tối đa 4 AI. AI đầu tiên phụ trách.
- **Nhắn thêm khi AI đang làm:** cứ viết và gửi, tin đến người phụ trách. Muốn nhắn riêng một AI thì bấm vào tên của AI đó.
- **Dừng lại:** bấm **Dừng**. Muốn chạy lại thì bấm **Gửi lại**.
- **Đính kèm:** bấm **Đính kèm tệp văn bản**, mỗi tin một tệp `.txt`, `.md` hoặc `.csv` đến 60 KB. Tệp lớn hơn thì đưa vào [dự án](#dự-án-và-tệp), riêng `.csv` thì chia thành nhiều tệp nhỏ hơn.
- **Đổi model:** bấm **Model tự động** dưới ô tin nhắn. Để nguyên thì người phụ trách tự chọn model hợp với từng việc.
- **Tìm lại:** gõ vào **Tìm cuộc trò chuyện**. Chưa thấy thì bấm **Tìm trong mọi dự án**.
- **Đổi tên hoặc xóa:** bấm **Tùy chọn cuộc trò chuyện** ở đầu trang. Xóa thì cuộc đó mất trên mọi máy, còn điều đã ghi nhớ vẫn giữ.
- **Tính phí:** Hub hỏi trước khi dùng tài khoản tốn tiền. Chỉ bấm **Gửi và chấp nhận phí** nếu bạn đồng ý.
- **Giới hạn:** mỗi tin dùng tối đa 10 lượt AI với một AI, 12 với hai AI và 16 với ba hoặc bốn AI. Mỗi người chạy được 3 việc cùng lúc, cả VPS chạy được 4.

## Duyệt, kết quả, hoàn tác
AI chỉ được đọc tệp. Muốn sửa, Hub hỏi bạn trước.
1. Đọc thẻ hỏi: AI nào sửa, tệp nào, để làm gì.
2. Bấm **Duyệt và làm** nếu đồng ý, hoặc **Không làm**. Muốn khác đi thì nhắn tiếp, kế hoạch cũ sẽ được thay.
3. Chờ các AI viết, chạy kiểm thử và soát lại. Hub chỉ lưu khi kiểm thử đạt và người soát đồng ý.
4. Khi thấy "Đã lưu", bấm **Xem thay đổi** để so bản cũ và bản mới.
5. Không ưng thì bấm **Hoàn tác**, rồi bấm **Hoàn tác** lần nữa để xác nhận.
- **Tệp đã đổi sau khi AI lập kế hoạch:** bấm **Lập lại kế hoạch**.
- **Kết quả chưa đạt:** dự án chưa đổi gì, bản đang làm được giữ làm bản nháp. Chọn **Làm tiếp**, **Xem bản nháp** hoặc **Bỏ**.
- **Hoàn tác được bao xa:** mỗi dự án giữ 5 lần lưu và 3 bản nháp gần nhất.
- **Giới hạn:** mỗi lần duyệt sửa tối đa 20 tệp. Chỉ tài khoản Codex sửa được tệp, và AI không xóa hay đổi tên tệp.

## Ghi nhớ
Ghi nhớ là điều mọi AI trong dự án cần biết, ví dụ quy định của công ty.
1. Bấm **Mở Ghi nhớ** ở góc trên bên phải, rồi bấm **Thêm ghi nhớ**.
2. Viết điều cần nhớ, rồi bấm **Lưu**. Bật **Luôn áp dụng** nếu mọi tin nhắn đều cần điều này.
- **Cách nhanh hơn:** viết trong tin nhắn "Hãy nhớ giao hàng miễn phí từ 500 nghìn". Muốn giữ một câu trả lời, bấm hình dấu trang dưới câu đó.
- **Sửa hoặc bỏ:** bấm **Tùy chọn ghi nhớ** để **Sửa**, **Dùng cho mọi dự án** hoặc **Bỏ ghi nhớ**. Lỡ bỏ thì bấm **Hoàn tác**, hoặc mở mục "Đã bỏ" rồi bấm **Dùng lại**.

## Dự án và tệp
1. Mở **Cài đặt**, rồi mở **Dự án & tệp**.
2. Bấm **Dự án mới**, đặt tên rồi bấm **Tạo dự án**. Mỗi dự án có tệp, cuộc trò chuyện và ghi nhớ riêng.
3. Bấm **Tải lên**, rồi chọn **Chọn tệp** hoặc **Chọn cả thư mục**.
4. Xem danh sách tệp, rồi bấm nút tải lên. Tệp bị bỏ lại luôn có lý do đi kèm.

Dự án nhận mã nguồn và tệp văn bản: mỗi tệp đến 400 KB, mỗi dự án đến 600 tệp và 3 MB. Ảnh, PDF, tệp Office, CSV, thư mục có tên bắt đầu bằng dấu chấm và tệp có thể chứa mật khẩu không được nhận.
- **Lấy về máy:** bấm **Tải xuống tất cả**, hoặc chọn vài tệp rồi bấm **Tải xuống**.
- **Cất dự án không dùng:** bấm **Ẩn dự án này**. Tệp vẫn còn, và **Hiện lại** đưa dự án trở về.
- **Nơi AI làm việc** thường để VPS. Chọn máy của bạn thì AI trên máy đó chỉ trả lời câu hỏi, không sửa tệp.

Đưa cuộc trò chuyện cũ từ ChatGPT, Claude hoặc Gemini vào Hub:
1. Mở **Cài đặt**, rồi mở **Nhập hội thoại**. Chưa có tệp thì xem **Cách lấy tệp xuất**.
2. Chọn dự án nhận, thả tệp vào trang rồi bấm nút thêm vào dự án. Chỉ có chữ được đưa vào, không có ảnh.
3. Nhầm tệp thì bấm **Hoàn tác** ngay sau đó.

## Đồng bộ với máy tính
Hub Windows giữ một thư mục giống nhau trên các máy và trên VPS. Cách cài nằm ở [hướng dẫn cho Windows](HUONG-DAN.vi.md#phần-2-đồng-bộ-tệp-bằng-hub-windows).
- **Xem từng máy:** mở **Cài đặt**, rồi mở **Đồng bộ**. Máy đang bật tự đồng bộ khoảng 10 giây một lần, bấm **Đồng bộ ngay** nếu cần gấp.
- **Có tệp cần bạn chọn:** mở Hub Windows trên chính máy đó.
- **Máy bị mất:** mở **Bảo mật**, tìm máy đó rồi bấm **Đăng xuất**. Máy ngừng đồng bộ, còn tệp đã nằm trên máy thì vẫn ở đó.

## Tài khoản AI
Mở **Cài đặt**, rồi mở **Tài khoản AI**. Đã có tài khoản thì bấm **Kết nối tài khoản** để thêm.
1. Chọn **Codex** nếu bạn có gói ChatGPT. Bấm **Sao chép mã và mở trang**, dán mã vào trang ChatGPT rồi xác nhận.
2. Chọn **Antigravity** nếu bạn dùng tài khoản Google. Bấm **Mở trang Google**, chép mã Google đưa vào **Mã từ Google** rồi bấm **Hoàn tất đăng nhập**.
3. Chọn **Claude Code** hoặc **Gemini** nếu bạn có khóa API, tính phí theo lượt. Dán khóa rồi bấm **Kết nối**.
4. Đặt **Tên gọi**, rồi bấm **Xong**. Từ nay gõ `@` và tên đó để gọi AI này.

Trang ChatGPT không nhận mã thì mở **Cách khác**:
- **Access Token** dành cho ChatGPT Business. Tạo token ở [trang của OpenAI](https://chatgpt.com/admin/access-tokens), dán vào Hub rồi bấm **Kết nối**.
- **Đăng nhập qua máy Windows này** cần tải và mở `Finora-Codex.exe`. Tệp chưa có chữ ký số, nếu Windows chặn thì hãy dùng cách khác.

Sau khi kết nối:
- **Theo từng dự án:** bật hoặc tắt **Dùng trong dự án này**, và chọn model riêng.
- **Tài khoản ngừng chạy:** bấm **Đăng nhập lại** hoặc **Thay token** ngay trên dòng đó.
- **Dự phòng khi hết hạn mức** mặc định là không dùng. Tài khoản dự phòng tính phí, và chỉ chạy khi các tài khoản khác đã hết mà bạn không gọi tên ai.
- **Bỏ một tài khoản:** bấm dấu ba chấm, chọn **Gỡ khỏi VPS** rồi bấm **Gỡ tài khoản**. Đã dùng token thì thu hồi token đó ở trang của OpenAI.

## Bảo mật
Mở **Cài đặt**, rồi mở **Bảo mật**. Thấy nơi đăng nhập lạ thì bấm **Đổi** để đổi mật khẩu ngay, mọi nơi sẽ bị đăng xuất.

Bật xác minh hai bước:
1. Bấm **Bật**, rồi quét mã bằng ứng dụng xác thực trên điện thoại. Không quét được thì mở **Không quét được?**.
2. Nhập 6 chữ số trên điện thoại, rồi bấm **Bật xác minh**. Mọi nơi khác phải đăng nhập lại, kể cả các máy đang đồng bộ.
3. Bấm **Sao chép** hoặc **Tải tệp** để cất mã khôi phục ngoài điện thoại, rồi bấm **Tôi đã lưu mã**.

Mất điện thoại thì bấm **Mất điện thoại?** ở bước nhập mã, rồi nhập mã khôi phục. Mã này tắt xác minh hai bước, nên hãy bật lại sau khi vào được.

## Thành viên
Chỉ người quản trị thấy mục này, và phải bật xác minh hai bước trước.
1. Mở **Cài đặt**, rồi mở **Thành viên**. Nhập email, rồi bấm **Tạo liên kết mời**.
2. Gửi liên kết cho đúng người đó. Hub không tự gửi email.

Liên kết hết hạn thì bấm **Mời lại**, gửi nhầm thì bấm **Hủy lời mời**. **Khóa** đăng xuất một người, dừng AI và đồng bộ của họ nhưng giữ dữ liệu, và **Mở khóa** cho họ dùng lại.

## Phạm vi và bảo mật
- **Mật khẩu** không rời trình duyệt. Máy chủ chỉ giữ một dấu vết để so khớp.
- **Cuộc trò chuyện, ghi nhớ, tệp dự án và khóa API** được mã hóa trên ổ đĩa, mỗi người một khóa riêng.
- **Máy chủ vẫn đọc được nội dung khi làm việc**, vì AI cần đọc để trả lời. Người nắm VPS và khóa của nó cũng đọc được, nên đây không phải mã hóa đầu cuối.
- **Phiên đăng nhập của các AI** nằm trên VPS, chỉ dịch vụ chạy AI và người quản trị VPS đọc được.
- **Máy chủ thấy** email, tên máy, thời gian và dung lượng. Những thứ này không mã hóa.
- **AI nhận** tin nhắn, phần trò chuyện và ghi nhớ liên quan, cùng tệp trong dự án. Nội dung đó đi tới hãng của AI bạn dùng.
- **Khóa và mật khẩu** Hub nhận ra trong tin nhắn thì được che trước khi lưu. Hub không nhận ra được hết, nên đừng dán mật khẩu vào tin nhắn.
- **Người khác trong Hub** không thấy cuộc trò chuyện, dự án và tài khoản AI của bạn. Mỗi người có 256 MB cho cuộc trò chuyện.
- **Chưa có** đơn vị độc lập nào kiểm tra bảo mật của hệ thống.

## Vận hành
Phần này dành cho người quản lý VPS. Lệnh chạy từ thư mục mã nguồn trên Windows.
- **Dịch vụ:** `finora-https` (Caddy) nhận TCP 443 và chuyển vào `finora-web` ở `127.0.0.1:47840`. `finora-engine` chạy AI và kiểm thử ở `127.0.0.1:47841`, có khóa riêng.
- **Cổng:** không mở 478xx ra ngoài. Trên Oracle chỉ thêm TCP đích 443, stateful, nên đặt ở nhóm bảo mật gắn riêng với VNIC của VPS.
- **Cloudflare và chứng chỉ:** bản ghi A `memory` phải để chế độ `DNS only`, bật proxy thì chứng chỉ không cấp và gia hạn được. Caddy tự gia hạn qua cổng 443 (TLS-ALPN-01), không cần cổng 80.
- **Chuẩn bị:** cần Node.js 24 và PowerShell 7. Chạy `npm.cmd ci --ignore-scripts`, `npm.cmd test` và `npm.cmd run test:web`.
- **Triển khai:** `pwsh -NoProfile -File ops\web\Deploy-Web.ps1 -Folder <thư mục có hai tệp đăng nhập VPS>`. Không dùng `ops/Deploy.ps1`, tệp đó của Hub cá nhân.
- **Lần đầu:** thêm `-AdminEmail <email>` vào lệnh trên. Xong thì mở `ops/web/Kich-hoat-Finora.cmd` trên cùng tài khoản Windows để kích hoạt quản trị viên.
- **Báo `FINORA_BUSY`:** đang có AI chạy và máy chủ chưa đổi gì. Đợi xong rồi chạy lại, không ép khởi động lại.
- **Tự quay lại:** kiểm tra sau triển khai không đạt thì máy chủ về lại bản trước. Bản chỉ đổi trang web không ngắt AI đang chạy.
- **Quay lại bằng tay:** đợi hết AI đang chạy, trỏ `/opt/finora-web/current` về một thư mục trong `/opt/finora-web/releases`. Sau đó khởi động lại cả ba dịch vụ.
- **Phần mềm AI và tìm theo ý:** cập nhật AI ở **Cài đặt**, mục **Máy chủ**. `ops/web/model.sh` cài mô hình tìm theo ý vào `/opt/finora-web/model`.
- **Dữ liệu:** `/var/lib/finora-web` (`web.db` và `rooms`) và `/var/lib/finora-engine`. Khóa ở `/etc/finora-web`, chứng chỉ ở `/var/lib/finora-https`.
- **Bản sao tự động:** `web.db` mỗi ngày một bản, giữ 14 bản, và một bản trước mỗi lần triển khai ở `/var/backups/finora-web`. Mỗi phòng làm việc giữ 30 bản theo ngày.
- **Bản sao phải tự làm:** `finora-engine` không có bản sao tự động, và mọi bản sao đều nằm trên cùng VPS. Hãy chép dữ liệu và khóa ra nơi khác, rồi thử khôi phục ngoại tuyến.
- **Khóa:** không đổi khóa khi cập nhật, vì dữ liệu cũ sẽ không mở được. Không đưa khóa hay liên kết mời vào Git.
