# AI Memory Hub 2.0 trên web cho Finora

## Đăng nhập và làm việc

1. Nhận liên kết riêng từ quản trị viên. Mở trực tiếp trong trình duyệt, kiểm tra tên miền **memory.finora.io.vn**, HTTPS hợp lệ và đúng email. Liên kết có hiệu lực 24 giờ, chỉ dùng một lần. Không chuyển tiếp hoặc dán vào nhóm chat.
2. Tạo mật khẩu riêng từ 10 đến 256 ký tự. Nên dùng trình quản lý mật khẩu. Từ lần sau truy cập [trang đăng nhập](https://memory.finora.io.vn/) trên máy tính hoặc điện thoại. Tải lại trang cần đăng nhập lại.
3. **Phòng làm việc** mở ngay sau khi đăng nhập. Lần đầu, vào **Trung tâm Hybrid → Tài khoản AI**. Có thể dùng trình duyệt để xác nhận Codex và Antigravity. Claude Code và Gemini trên VPS cần API riêng. Chỉ nhập thông tin tại giao diện được chỉ định. Gõ `@` để chọn tài khoản sẵn sàng. Chỉ cần chọn **Dự án → AI cho bản VPS → Tài khoản chính** nếu muốn gọi bằng tên nhà cung cấp. Mặc định thực thi ở **Oracle VPS**. Chỉ chọn API dự phòng khi đã đồng ý với nhà cung cấp khác và chi phí.
4. Trong ô chat, chọn hai tên từ danh sách `@` và thử giao việc lần lượt, chẳng hạn `@Lan lập kế hoạch @Minh phản biện`. Theo dõi **Hoạt động**, xem **Bộ nhớ** và **Cây kiến thức**. Đăng nhập cùng tài khoản Finora trên PC và laptop để tiếp tục hội thoại. Trình duyệt đang mở tự cập nhật khoảng 2,5 giây một lần. Ghi chú trong tài khoản được đồng bộ riêng với bộ nhớ AI.
5. Vào **Trung tâm Hybrid → Đồng bộ tệp** để chọn tệp hoặc thư mục, so sánh và xác nhận từng đợt đẩy lên VPS. Duyệt quyền khi chạy kiểm thử hoặc ghi mã. Xem lại tệp thay đổi rồi tải về. Web không tự ghi đè thư mục máy tính. Chỉ chọn tệp và ngữ cảnh được phép chuyển cho AI.
6. Nhấn ảnh đại diện góc trên bên phải. Vào **Kho cá nhân → Ghi chú mới**, nhập dự án, tiêu đề và nội dung. Chọn **Lưu ghi chú** trước khi chuyển trang. Bản nháp chưa lưu có thể mất khi đóng hoặc hết phiên. Khi mất mạng, giữ trang mở và lưu lại sau khi có mạng. Các máy mở kho kiểm tra dữ liệu mới khoảng 6 giây một lần. Nếu sửa trùng phiên bản, chọn **Lưu bản sao** để đối chiếu.
7. Để chia sẻ, chọn người nhận cùng nhóm trên ghi chú đã lưu rồi **Gửi bản sao**. Người nhận vào **Nhóm → Sao chép vào kho**, kiểm tra và lưu. Bản sao độc lập, không tự cập nhật theo bản gốc. Việc khóa tài khoản không thu hồi được nội dung người nhận đã sao chép.
8. **Bảo mật** cho phép xem và thu hồi phiên khác, đổi mật khẩu hoặc bật xác minh hai bước qua ứng dụng TOTP. Sau khi quét QR và nhập mã, lưu mã khôi phục ngoại tuyến. Mã này dùng một lần cùng mật khẩu để tắt TOTP khi mất điện thoại. Đổi mật khẩu sẽ đăng xuất toàn bộ thiết bị. Hiện chưa hỗ trợ mở kho nếu quên mật khẩu.
9. Khi rời máy, bấm **Đăng xuất**. Không dùng chung hồ sơ trình duyệt. Nếu không chọn ghi nhớ, phiên hết hạn tối đa sau 12 giờ, trang tự khóa sau khoảng 30 phút không tương tác và cần đăng nhập lại khi tải lại trang.
10. Trên máy riêng, chọn **Ghi nhớ đăng nhập trên máy này** khi đăng nhập. Máy giữ đăng nhập 30 ngày, kể cả khi tải lại trang, mở thẻ mới hoặc sau khi Hub cập nhật. Không chọn trên máy dùng chung. Nếu mất máy, vào **Bảo mật → Phiên đăng nhập → Thu hồi**. Đổi mật khẩu sẽ xóa ghi nhớ trên mọi máy. Khi thêm một máy Windows sau hơn 15 phút đăng nhập, web hỏi lại mật khẩu một lần.

## Tùy chọn chạy trên Windows

Mỗi máy chỉ cần làm một lần. Máy Windows cần Node.js 24.

1. Trên web, vào **Đồng bộ tệp → Tải Hub Windows**. Giải nén vào một thư mục cố định rồi mở **Finora-Windows.cmd**.
2. Chọn một thư mục trống làm thư mục đồng bộ, hoặc dùng thư mục Hub gợi ý, rồi bấm **Đồng bộ**.
3. Trình duyệt mở trang Finora. Đăng nhập nếu cần, đối chiếu tên máy rồi bấm **Cho phép**. Không có mã phải nhập. Chỉ cho phép khi chính bạn vừa bấm Đồng bộ trên máy đó.

Lượt cho phép có hiệu lực 2 phút, dùng một lần và chỉ Hub đã yêu cầu mới dùng được. Máy nhận khóa riêng của kho làm việc Finora. Phiên được Windows mã hóa cho riêng tài khoản Windows đang dùng, tự gia hạn khi máy còn hoạt động và hết hạn nếu máy không kết nối trong 30 ngày. Đổi mật khẩu, bật xác minh hai bước, thu hồi hoặc đăng xuất đều dừng phiên này. Chỉ dùng trên máy của riêng bạn.

Hub Windows chạy ngầm. Cửa sổ lệnh chỉ hiện trong lúc mở rồi tự đóng. Lỡ đóng thẻ trình duyệt thì mở lại **Finora-Windows.cmd** để quay về đúng Hub đang chạy, không cần mã mới. Để tắt hẳn, chọn **Tài khoản và thành viên → Đăng xuất** trong Hub Windows. Khi có gói mới, giải nén vào thư mục khác rồi mở **Finora-Windows.cmd** trong đó. Hub cũ tự nhường chỗ, không cần kết nối lại. Riêng gói phát hành trước ngày 22/12/2026 thì cần đăng xuất Hub cũ trước.

Hồ sơ Windows Finora lưu riêng trong thư mục người dùng. Nếu muốn nhận việc từ web, gắn thư mục và cấp quyền trong **Trung tâm Hybrid → Thiết bị** trên máy đích. Sau đó mở **Dự án** trên web để chọn máy đó. Máy phải đang chạy. Kiểm thử và ghi tệp cần duyệt ở máy đích. Thu hồi phiên ngắt quyền truy cập tiếp theo, không xóa dữ liệu đã được sao chép. Các thiết lập tích hợp hệ thống như tự chạy khi đăng nhập và cài tiện ích cho hồ sơ Windows độc lập vẫn thuộc ứng dụng Windows cũ.

### Đồng bộ thư mục giữa các máy

Trong thư mục đồng bộ, mỗi dự án có một thư mục con. Hub khớp các thư mục này với VPS và mọi máy khác khoảng 10 giây một lần.

- Dự án tạo trên web tự có thư mục trên mọi máy. Thư mục con mới có tệp bên trong tự thành dự án. Tệp để ngay ngoài thư mục gốc không được đồng bộ, Hub sẽ nhắc.
- Xóa một tệp trên một máy sẽ xóa ở các máy khác. Trước đó Hub lưu một bản, lấy lại trong **Chi tiết → Bản đã lưu**. Nếu cả thư mục bị xóa trống hoặc hơn 25 tệp đổi cùng lúc, Hub dừng lại để bạn xác nhận.
- Khi hai máy cùng sửa một tệp, Hub giữ cả hai bản và chờ bạn chọn.
- Nếu đổi tên hoặc mất thư mục, Hub báo lỗi và không xóa gì ở nơi khác. Chọn **Tạo lại** để lấy tệp từ VPS.
- Chỉ đồng bộ mã nguồn và tệp văn bản, tối đa 400 KB mỗi tệp, 600 tệp và 3 MB mỗi dự án. Ảnh, tệp Office, thư mục có tên bắt đầu bằng dấu chấm và tệp có thể chứa khóa bí mật không được gửi.
- Thư mục đã gắn riêng cho một dự án từ trước được giữ nguyên và không tự gửi đi. Chọn **Đưa vào thư mục đồng bộ** để chuyển dự án đó vào thư mục chung.

Trang web hiển thị các máy, số tệp và số tệp cần chọn, không hiển thị đường dẫn. Xem [cách xử lý khi hai bên cùng sửa](HUONG-DAN.vi.md).

## Quản trị

Quản trị viên đầu tiên dùng **ops/web/Kich-hoat-Finora.cmd** trên đúng tài khoản Windows đã triển khai, sau khi tên miền có HTTPS hợp lệ. Công cụ nội bộ chỉ mở trang kích hoạt trong trình duyệt. Liên kết được giữ bằng DPAPI trên laptop, chỉ mã băm của mã mời được gửi lên máy chủ. Nhân viên không chạy công cụ này.

Bật xác minh hai bước trong **Bảo mật** trước khi vào **Thành viên**. Nhập email và tên nhóm, chọn **Tạo lời mời**, sao chép và gửi riêng tới đúng địa chỉ qua kênh đã xác minh. Chưa có SMTP hoặc kiểm tra hộp thư độc lập. Ai có liên kết có thể kích hoạt. Hủy ngay và mời lại nếu gửi nhầm hoặc hết hạn. Có thể khóa, mở khóa tài khoản và xem hoạt động gần đây. Khóa sẽ thu hồi phiên hiện tại. Người dùng ngoài nhóm không xuất hiện trong danh sách nhận.

## Phạm vi và bảo mật

Thanh trên cùng không còn tab, mở web là vào thẳng phòng làm việc. RAM, ổ đĩa và thời gian hoạt động của VPS nằm trong **Trung tâm Hybrid → Hạ tầng**.

Dịch vụ web dùng SQLite riêng. Mỗi người có kho ghi chú riêng, giới hạn 64 MiB bản mã. Dịch vụ web điều phối tác vụ đa Agent. Nhật ký làm việc và tệp dự án được mã hóa khi lưu, VPS có thể giải mã để xử lý. Hồ sơ nhà cung cấp tách theo người dùng. Đăng nhập Finora không tự đăng nhập nhà cung cấp. Không tự nhập lịch sử hoặc phiên riêng từ Hub Windows cũ. Cần chọn rõ dữ liệu muốn nhập qua giao diện.

Mật khẩu được xử lý tại trình duyệt bằng PBKDF2 và HKDF. Máy chủ xác minh bằng scrypt trên giá trị đăng nhập riêng. Khi ghi nhớ máy, trình duyệt chỉ giữ khóa kho đã mã hóa, không giữ mật khẩu. Chìa mở bản đó nằm trên máy chủ và chỉ trả về khi có cả cookie HttpOnly lẫn mã phiên còn hiệu lực, nên thu hồi phiên cũng vô hiệu bản lưu trên máy. Trình duyệt mã hóa khóa kho, khóa chia sẻ và từng ghi chú bằng AES-GCM. Bản chia sẻ dùng ECDH P-256. Máy chủ vẫn thấy email, nhóm, trạng thái, thiết bị, người gửi, người nhận, thời gian, kích thước và phiên bản. Máy chủ cung cấp mã JavaScript và danh bạ khóa công khai, nên phải bảo vệ máy chủ, DNS và quy trình phát hành. Chưa có xác minh khóa công khai ngoài kênh hoặc đánh giá an toàn độc lập.

## Chọn Agent và quản lý hội thoại

- Mở **Trung tâm Hybrid → Tài khoản AI → Đổi tên**. Tên dùng chung cho mọi dự án của bạn. Dùng đúng tên gợi ý khi gõ `@`, chẳng hạn `@Trưởng_nhóm` cho “Trưởng nhóm”. Các hồ sơ cũ trùng tên có hậu tố để phân biệt. Khi chọn từ danh sách, tên có biểu tượng như `@Mây ☁️` sẽ giữ biểu tượng trong ô soạn và trong tin nhắn. Thẻ hợp lệ được tô màu. Phần biểu tượng không thuộc nhiệm vụ giao cho AI.
- Trong **Dự án → AI cho bản VPS**, mỗi tài khoản sẵn sàng mặc định được bật. Bỏ chọn **Dùng trong dự án này** để loại khỏi gợi ý, phân công và dự phòng trong dự án hiện tại. Chọn model riêng ở đây nếu hai tài khoản cùng nhà cung cấp cần chạy các model khác nhau.
- Gọi một tên để giao việc. Với tài khoản không tính phí trên VPS, người được gọi tự trả lời câu đơn giản. Việc lớn hơn, người đó tự gọi tối đa 6 trợ lý chạy song song, có thể dùng chính tài khoản mình với model khác hoặc tài khoản khác đang bật trong dự án. Tài khoản API tính phí chỉ tham gia khi bạn gọi đích danh. Khi gọi đích danh, Hub dừng nếu tài khoản đó không chạy được. Với tên nhà cung cấp như `@Codex`, Hub dùng cấu hình chính và dự phòng của dự án.
- Trong **Hạn mức**, di chuột, dùng phím Tab hoặc chạm vào vòng của tài khoản để xem từng nhóm model, thời gian và mốc đặt lại mà nhà cung cấp báo. Số ở giữa là mức còn lại thấp nhất. Đỏ từ 0 đến 20%, vàng trên 20 đến 50%, xanh trên 50%. Dấu gạch ngang nghĩa là chưa có số liệu.
- Để hỏi nhanh, nhập `@Antigravity bạn nhận được tin nhắn không?`. Để yêu cầu lập kế hoạch, ghi rõ “chia việc”. Gọi nhiều tên để giữ thứ tự. Bước ghi tệp và kiểm thử vẫn cần duyệt.
- Bấm biểu tượng thanh trượt cạnh ô nhập hoặc mở **Chọn AI và quy trình → Model và suy luận**. Chọn Agent, model và các tùy chọn được hỗ trợ rồi **Lưu cấu hình**. Thiết lập trên web theo từng tài khoản và dự án, áp dụng cho lượt sau. Khi giao việc tới Windows, dùng gói Windows mới để nhận đủ tùy chọn. Tên máy đến từ lúc chọn nơi chạy. Mặc định bật **Người phân công chọn model theo độ khó**: người chia việc chọn model và mức suy luận cho từng việc. Cấu hình bạn lưu dùng cho người phụ trách và những việc không chỉ định. Tài khoản đã ghim model riêng thì giữ model đó. Tắt ô này để mọi lượt dùng đúng cấu hình đã lưu.
- **Fast** của Codex có thể dùng nhiều hạn mức hơn. Mặc định giữ cấu hình tại nơi chạy. Mở dòng dưới tên Agent để xem thông số đã yêu cầu và mã model nếu nhà cung cấp trả về. Những lượt cũ thiếu thông tin sẽ không được suy đoán.
- Chọn **…** bên cạnh hội thoại trong **Gần đây** để **Đổi tên** hoặc **Xóa cuộc trò chuyện**. Kiểm tra tiêu đề trước khi xác nhận xóa trên mọi máy. Khi đang chạy, dừng lượt trước khi xóa.
- Nếu lượt bị gián đoạn, xem **Hoạt động VPS** trước khi đối soát. Gỡ khóa không tự gửi lại lệnh. **Soạn lại yêu cầu** chỉ chép văn bản vào ô nhập. Hãy kiểm tra nơi chạy, tệp và quyền trước khi gửi.

## Trao đổi và làm việc nhóm trên web

Bấm **Làm việc nhóm** trong khung chat, chọn 2–4 tài khoản rồi bấm **Đưa nhóm vào ô chat**. Người đầu tiên là trưởng nhóm. Bạn cũng có thể gõ các tên rồi chọn cách trao đổi ngay dưới tin nhắn.

- **Giao từng việc** chia công việc theo tên, chẳng hạn `@Lan viết bản nháp @Minh phản biện`.
- **Trao đổi chung** chuyển nguyên câu hỏi và lời đáp cho người tiếp theo. Ví dụ, với `@Mây bạn có giao tiếp được với @Mochi không?`, Mochi nhận nguyên câu và lời Mây vừa gửi.
- **Trao đổi hai chiều** thêm lượt thứ ba để người mở lời đọc phản hồi và kết luận.
- **Làm việc nhóm** để người đầu tiên chia việc, chọn model và chốt kết quả. Các thành viên làm song song, nhắn thẳng cho nhau và gọi thêm trợ lý khi cần. Mỗi thành viên được chọn đều phát biểu ít nhất một lần.

Trong lúc nhóm làm việc, khung chat hiện từng người đang làm gì, dùng model nào và chờ ai. Ô nhập vẫn mở: gửi tin để nhắn người phụ trách, hoặc bấm **Nhắn** cạnh một tên (hay gõ `@` ở đầu tin) để nhắn riêng người đó. Codex nhận tin ngay trong lượt đang chạy. Antigravity nhận ở lượt kế tiếp.

Mỗi lượt có thể tiêu hạn mức của người trả lời. Mặc định nhóm dùng tối đa 8 lượt, một tài khoản tự gọi trợ lý dùng tối đa 10 lượt. Bạn chỉnh giới hạn của nhóm trước khi gửi, cao nhất 16 lượt. Mỗi tin bạn nhắn giữa chừng có thể thêm một lượt, tối đa 10. Nếu nhóm dùng API tính phí, Hub yêu cầu duyệt trước khi bắt đầu. Bạn có thể **Dừng chạy** giữa chừng. Chọn **Tiếp tục cùng nhóm** để dùng lại danh sách đó cho câu hỏi tiếp theo.

Mặc định nhóm chỉ thảo luận. Nếu nhóm có Codex, bật **Tự phân công, sửa và kiểm thử** trước khi gửi. Mọi thành viên có thể nhận yêu cầu, tệp, ngữ cảnh và phản hồi trước. Nếu có API tính phí, Hub xin phép trước khi lập kế hoạch.

Trưởng nhóm chia việc sửa thành 1 đến 4 phần cho các tài khoản Codex, mỗi tệp chỉ thuộc một phần, và giao người không sửa tệp phản biện. Các phần chạy song song. Kiểm tra dự án, thành viên, phần việc của từng người và tối đa 12 đường dẫn, rồi bấm **Duyệt và chạy** trong 5 phút hoặc **Dừng**. Mỗi lần duyệt chỉ áp dụng cho một lượt công việc trên phiên bản đó.

Codex gửi từng đoạn cần thay thế. Hub đối chiếu chính xác nội dung và đường dẫn rồi áp dụng trên bản nháp. Các Agent chỉ được đọc hệ thống tệp. Hub chạy `node --test` không có mạng. Nếu còn lượt, bản nháp được sửa lại khi kiểm thử lỗi hoặc người phản biện không đồng ý, rồi kiểm thử và phản biện lại từ đầu. Thẻ duyệt ghi rõ tổng số lượt AI. Không sửa bộ kiểm thử có sẵn, không xóa tệp.

Hub chỉ lưu khi có bài kiểm thử đạt, không lỗi hoặc bỏ qua, tất cả người phản biện đồng ý và bản gốc chưa đổi. Thay đổi nằm trong dự án trên VPS, không tự ghi đè thư mục máy cá nhân.

## Kết nối ChatGPT Business hoàn toàn trên web

1. Trong 15 phút đầu sau khi đăng nhập Finora, mở **Trung tâm Hybrid → Tài khoản AI → Thêm**. Nếu đang có biểu mẫu, chọn **Codex → Access Token** rồi đặt bí danh.
2. Nhấn **Tạo token trên ChatGPT**. Kiểm tra đúng workspace Business, tạo token cá nhân, chỉ chọn **Codex** nếu có danh sách quyền và đặt ngày hết hạn. Cần quyền tạo token và quyền Codex Local. Nếu thiếu quyền, liên hệ chủ workspace. Xem [hướng dẫn OpenAI](https://learn.chatgpt.com/docs/enterprise/access-tokens).
3. Chỉ dùng khi công ty cho phép chạy Codex trên VPS này. Dán token vào ô **Codex Access Token** ở trang Finora, xác nhận và bấm **Xác minh và kết nối**. Không gửi token qua chat, không dùng chung với đồng nghiệp. Không cần Device Code, SSH hoặc tải phần mềm.
4. Gõ `@` và chọn bí danh vừa tạo. Nếu muốn gọi bằng `@Codex`, đặt bí danh làm **Tài khoản chính** trong **Dự án → AI cho bản VPS → Codex**. Lựa chọn theo dự án. Để **Dừng và thông báo** nếu không muốn sử dụng API tính phí dự phòng. Hạn mức và chi phí phụ thuộc loại thành viên và chính sách workspace. Nếu OpenAI không cung cấp số liệu, Hub sẽ báo chưa có số liệu.
5. Trong **Tài khoản AI**, chọn **Thay token** để xác minh token mới mà vẫn giữ các lựa chọn dự án. Sau khi thay thành công hoặc **Gỡ khỏi VPS**, hãy [thu hồi token cũ trên ChatGPT](https://chatgpt.com/admin/access-tokens). Nếu nghi ngờ bị lộ, thu hồi ngay trên ChatGPT. Gỡ hồ sơ khỏi Finora không tự thu hồi token tại OpenAI.

VPS lưu token trong hồ sơ mã hóa theo người dùng. Dịch vụ chạy Codex phải giải mã khi dùng. Không lưu token ở trình duyệt hay gửi lại cho các thiết bị đồng bộ. Mỗi lần xác minh hoặc sử dụng token đều chạy với thư mục hồ sơ tạm trong bộ nhớ.

## Kết nối qua tiện ích Windows (tùy chọn)

1. Trên máy Windows 10/11 x64 tin cậy, trong 15 phút đầu sau khi đăng nhập Finora, mở **Trung tâm Hybrid → Tài khoản AI → Thêm → Codex → Tiện ích Windows** và nhập bí danh.
2. Chọn **Tải Finora-Codex.exe** và mở tệp. Tiện ích chạy trực tiếp, không cần cài đặt, quyền quản trị, Node.js hay ghép máy. Web tự đối chiếu SHA-256 trước khi lưu. Tệp hiện chưa ký số. Nếu Windows chặn tệp, không tắt bảo vệ hoặc bỏ qua chính sách của công ty.
3. Quay lại thẻ Memory Hub. Nếu bạn được phép lưu phiên trên VPS, đánh dấu xác nhận và chọn **Bắt đầu đăng nhập**. Cho phép trang Finora kết nối cục bộ nếu trình duyệt hỏi. Đối chiếu 6 ký tự trên web với cửa sổ tiện ích. Nếu khác nhau, hủy ngay. Nếu khớp, chọn **Đăng nhập với OpenAI**. Chỉ nhập mật khẩu và mã xác minh trên trang chính thức của nhà cung cấp. Chọn đúng workspace Business, rồi quay lại thẻ Finora trong 3 phút. Không chia sẻ liên kết hoặc chép URL trả về cho bất kỳ ai.
4. Khi thấy **Sẵn sàng**, gõ `@` trong chat và chọn bí danh vừa tạo. Sau đó có thể dùng hồ sơ từ thiết bị khác đăng nhập cùng tài khoản Finora. Tiện ích chỉ cần khi kết nối lại.

Tiện ích chỉ nghe tại 127.0.0.1 cổng 1455, tự đóng sau một lượt hoặc sau 5 phút chưa kết nối. Nếu cổng bận, hoàn tất lượt đăng nhập khác trước. Nếu hết hạn hoặc từ chối, mở lại tiện ích và bắt đầu lượt mới. VPS phục vụ từng lượt đăng nhập bằng trình duyệt. Phải có quyền dùng Codex qua trình duyệt và trên VPS theo chính sách của công ty. Xem [hướng dẫn đăng nhập của OpenAI](https://developers.openai.com/codex/auth/).

## Vận hành

- Cloudflare đặt bản ghi A cho memory ở chế độ DNS only. Caddy chỉ dùng TLS-ALPN-01 trên TCP 443, cần đường trực tiếp đến máy chủ để cấp và gia hạn chứng chỉ. Không bật proxy Cloudflare khi đang dùng cách xác minh này. Không cần mở cổng 80. Trên Oracle ưu tiên nhóm bảo mật gắn riêng với VNIC của VPS, chỉ thêm TCP đích 443, stateful. Tránh thay đổi danh sách bảo mật chung nếu subnet còn máy khác.
- Ba dịch vụ systemd riêng là finora-https, finora-web và finora-engine. Caddy chuyển tiếp về 127.0.0.1 cổng 47840. Engine chỉ nhận kết nối nội bộ có xác thực trên cổng 47841. Không công khai 478xx. Không dùng Deploy.ps1 của Hub Windows để cài web.
- Nếu triển khai báo `FINORA_BUSY`, dịch vụ giữ phiên bản đang chạy. Chờ các lượt hoàn tất rồi thử lại. Không ép khởi động lại để bỏ qua kiểm tra.
- Dùng Node 24, PowerShell 7, npm ci --ignore-scripts, npm run test:web và npm test. Trong lần đầu dùng ops/web/Deploy-Web.ps1 với tham số Folder và AdminEmail. Các lần cập nhật bỏ AdminEmail. Máy chủ cần runtime Node ARM64 và các tệp thực thi CLI đã cài của Hub. ops/web/model.sh cài mô hình E5 cùng ONNX Runtime sau khi đối chiếu mã băm. Phiên bản web cũ còn trong /opt/finora-web/releases. Không đưa khóa, mã mời hay tệp bootstrap vào Git.
- SQLite lưu ở /var/lib/finora-web. Dịch vụ kiểm tra mỗi giờ để sao lưu trong ngày, giữ 14 bản gần nhất trên cùng VPS. Bản sao tại chỗ không bảo vệ được khi mất VPS. Cần lưu bản sao riêng, bảo vệ riêng các khóa trong /etc/finora-web và sao lưu cả thư mục rooms cùng /var/lib/finora-engine để phục hồi kho làm việc và hồ sơ AI, kiểm tra phục hồi ngoại tuyến trước khi dùng cho dữ liệu quan trọng. Không thay khóa khi cập nhật.
