# Hướng dẫn dùng Hub
- [Phần 1](#phần-1-trang-web-trong-năm-phút): dùng trang web, dành cho mọi người.
- [Phần 2](#phần-2-đồng-bộ-tệp-bằng-hub-windows): giữ cùng một bộ tệp trên các máy Windows.
- [Phần 3](#phần-3-hub-cá-nhân-trên-windows): bản cũ chạy riêng trên máy, chỉ dành cho người đang dùng nó.

## Phần 1. Trang web trong năm phút
1. Mở liên kết mời được gửi riêng cho bạn. Tạo mật khẩu từ 10 ký tự rồi bấm **Kích hoạt tài khoản**.
2. Bấm **Cài đặt**, mở **Tài khoản AI** rồi chọn AI bạn đang có, ví dụ Codex với gói ChatGPT.
3. Đóng cài đặt, viết việc cần làm vào ô tin nhắn rồi bấm **Gửi**. Hub tự chọn AI phụ trách.
4. AI muốn sửa tệp thì Hub hỏi bạn. Đọc danh sách tệp, rồi bấm **Duyệt và làm** hoặc **Không làm**.
5. Bấm **Xem thay đổi** để xem kết quả. Không ưng thì bấm **Hoàn tác**.

Lần sau mở [memory.finora.io.vn](https://memory.finora.io.vn) và đăng nhập bằng email cùng mật khẩu. Cần xem lại cách làm thì mở **Cài đặt**, rồi mở **Hướng dẫn** ngay trên trang. Cách dùng đầy đủ nằm ở [Finora trên web](FINORA-WEB.vi.md).

## Phần 2. Đồng bộ tệp bằng Hub Windows
Hub Windows giữ một thư mục giống nhau trên các máy của bạn và trên VPS. AI làm việc được ngay trên từng máy, còn VPS giữ bộ nhớ chung.

### Cài trên một máy
Mỗi máy chỉ làm một lần, và chỉ làm trên máy của riêng bạn.
1. Cài Node.js 24 từ [nodejs.org](https://nodejs.org).
2. Trên trang web, mở **Cài đặt**, mở **Đồng bộ** rồi bấm **Tải Hub Windows**. Đã có máy khác thì bấm **Thêm máy** trước.
3. Giải nén vào một thư mục cố định, ví dụ `D:\Hub`. Đừng xóa hay dời thư mục này về sau.
4. Mở `Finora-Windows.cmd` trong thư mục đó. Trang "Đồng bộ máy này" hiện ra trong trình duyệt.
5. Bấm **Chọn thư mục** và chọn một thư mục trống, rồi bấm **Đồng bộ**.
6. Trang web mở ra, đăng nhập nếu được hỏi. Kiểm tra đúng tên máy, rồi bấm **Cho phép**.

Xong thì trang Hub Windows hiện "Đồng bộ máy này". Từ đó Hub tự chạy cùng Windows, muốn mở lại thì tìm Hub Windows trong menu Start.
- **Thư mục đã có tệp:** Hub không nhận. Hãy chọn thư mục trống, rồi chép tệp vào sau.
- **Kết nối chưa xong:** quay lại trang Hub Windows và bấm **Đồng bộ** lần nữa. Mỗi lượt cho phép chỉ có hiệu lực 2 phút.
- **Windows không mở được tệp:** kiểm tra đã cài Node.js 24, rồi mở lại `Finora-Windows.cmd`.

### Dùng hằng ngày
1. Chép tệp vào thư mục con mang tên dự án. Thư mục con mới có tệp sẽ thành dự án mới.
2. Đợi khoảng 10 giây, hoặc bấm **Đồng bộ ngay**. Hub báo "Mọi thứ đã khớp" khi các bên giống nhau.

- **Tệp nằm ngoài thư mục con** không được đồng bộ. Đổi tên thư mục của dự án thì Hub coi là dự án mới.
- **Giới hạn:** mỗi tệp đến 400 KB, mỗi dự án đến 600 tệp và 3 MB.
- **Ở lại trên máy:** ảnh, PDF, tệp Office, CSV, thư mục có tên bắt đầu bằng dấu chấm và tệp có thể chứa mật khẩu. AI chạy ngay trên máy này đọc được tệp Word, Excel, PowerPoint và CSV khi bạn nhắc đúng tên tệp trong câu hỏi. AI trên web và máy khác không thấy chúng.
- **Xóa một tệp** thì các máy khác cũng xóa theo. Hub giữ một bản trên máy trước khi xóa hay thay.

### Khi Hub cần bạn quyết định
- **Một tệp đổi ở cả hai nơi:** bấm **Xem và chọn**, so hai bản rồi bấm **Dùng bản trên máy này** hoặc **Dùng bản trên VPS**.
- **Xóa hoặc đổi hơn 25 tệp cùng lúc:** Hub dừng lại và hỏi. Bấm **Lấy lại bản từ VPS** nếu bạn không cố ý xóa.
- **Mất thư mục của một dự án:** bấm **Tạo lại và lấy tệp về**. Không cần nữa thì bấm **Bỏ khỏi máy này**.
- **Muốn lấy lại bản cũ:** mở **Cài đặt**, **Đồng bộ**, bấm dấu ba chấm của dự án rồi chọn **Bản đã lưu**. Bấm **Khôi phục** ở bản cần lấy.
- **Đang ngoại tuyến:** cứ làm tiếp, Hub đồng bộ khi có mạng lại.

### Dùng AI ngay trên máy
Mọi thao tác giống trang web. Khác ở chỗ AI chạy trên PC hoặc laptop của bạn.

1. Ở trang Hub Windows, bấm **Trò chuyện với AI trên máy này**.
2. Mở **Cài đặt**, **Tài khoản AI**, chọn AI và đăng nhập. Mỗi máy đăng nhập một lần, phiên đăng nhập chỉ nằm ở máy đó.
3. Nhắn tin. AI đọc thư mục của dự án. Muốn sửa tệp thì Hub hỏi trước, bấm **Duyệt và làm** nếu đồng ý.
4. Codex sửa và chạy thử trong một bản nháp. Xong thì bấm **Xem thay đổi**, rồi chọn **Lưu** hoặc **Bỏ**. Bấm **Lưu** thì tệp gốc mới đổi, và vẫn **Hoàn tác** được.

Trò chuyện, Ghi nhớ và tệp tự sang VPS và các máy khác. Sang laptop thì mở Hub Windows ở đó và nhắn tiếp trong cùng cuộc trò chuyện.

- **Codex** đăng nhập trên trang ChatGPT trong trình duyệt, xong là Hub tự nhận. Trang không mở được thì vào **Cách khác**, chọn **Mã đăng nhập** hoặc **Access Token**.
- **Nhiều tài khoản Codex:** bấm **Kết nối tài khoản** cho từng tài khoản. Trước mỗi lần, đổi sang tài khoản đó trên chatgpt.com.
- **Tài khoản đã có ở máy khác** hiện sẵn tên trong mục **Chưa đăng nhập trên máy này**. Bấm **Đăng nhập** một lần là dùng được. Chỉ tên tài khoản được đồng bộ, phiên đăng nhập thì không.
- **Chưa có chương trình AI trên máy:** mở **Cài đặt**, **Công cụ AI trên máy** rồi bấm **Cài**.
- **Nhiều tài khoản Antigravity:** tài khoản đầu tiên dùng luôn tài khoản Google đang đăng nhập trong Antigravity trên máy. Từ tài khoản thứ hai, bấm **Kết nối tài khoản** rồi chọn đúng tài khoản trên trang Google.
- **Hoàn tác** một lần sửa tệp ở đúng máy đã chạy lượt đó.
- **Tắt máy giữa lượt** thì lượt đó dừng. Việc cần chạy lâu: mở **Dự án & tệp**, đổi **Nơi AI làm việc** sang **VPS**.
- **Quyền của AI:** AI làm trên một bản sao của dự án, và Hub chỉ ghi tệp sau khi bạn duyệt. Chương trình AI vẫn chạy bằng tài khoản Windows của bạn, nên có thể đọc tệp khác trên máy. Muốn tách hẳn thì để VPS làm.

### Mở thẳng Codex, Claude Code hoặc Antigravity
1. Ở trang Hub Windows, bật **Cho AI mở trực tiếp đọc bộ nhớ chung**. Bật riêng trên từng máy.
2. Mở AI trong thư mục của dự án, nằm trong thư mục đồng bộ. AI tự đọc quy tắc, ghi nhớ và các cuộc trò chuyện gần đây của dự án đó.
3. Bật thêm **Lưu hội thoại trên máy này** để những gì bạn nói với AI đó sang được máy khác.

- Hub đặt một thư mục ẩn `.hub` trong từng dự án, và thêm một đoạn ngắn vào tệp hướng dẫn chung của từng AI. Tắt công tắc, dừng đồng bộ hoặc ngắt kết nối thì Hub gỡ sạch cả hai.
- Nội dung trong `.hub` là chữ thường, ai dùng được máy đều đọc được. Thư mục này không lên VPS và không vào git.

### Các lựa chọn khác trên máy
- **Lưu hội thoại trên máy này** chép tin mới của Codex, Claude Code và Antigravity vào Hub. Cuộc trò chuyện của Codex và Claude Code mở trong thư mục dự án nào thì vào dự án đó. Còn lại, gồm cả Antigravity, vào dự án bạn chọn. Bấm **Chọn ứng dụng và nơi lưu** để đổi. Tin nói trong lúc công tắc tắt không được chép, kể cả khi bật lại.
- **Nhận việc từ web** cho AI trên máy này đọc thư mục dự án để trả lời câu hỏi gửi từ web. AI không sửa tệp, và mục này tắt sẵn.
- **Tắt một dự án trên máy:** mở **Cài đặt**, **Đồng bộ**, bấm dấu ba chấm của dự án rồi chọn **Tắt trên máy này**.
- **Đổi thư mục hoặc dừng hẳn:** bấm dấu ba chấm cạnh thư mục đồng bộ, rồi chọn **Đổi thư mục** hoặc **Dừng đồng bộ trên máy này**.
- **Thôi dùng máy này:** bấm **Ngắt kết nối máy này**, rồi bấm **Ngắt kết nối**. Tệp vẫn nằm trong thư mục.
- **Cập nhật:** Hub tự cập nhật khi trang có bản mới, lúc không có AI nào đang làm việc. Ngày của bản đang dùng nằm cuối trang Hub Windows. Hub báo chưa tự cập nhật được thì tải gói mới, giải nén ra thư mục khác rồi mở `Finora-Windows.cmd`, không cần cho phép lại.

## Phần 3. Hub cá nhân trên Windows
Đây là bản có trước trang web, có tài khoản và dữ liệu riêng, nối thẳng tới VPS của chủ. Người mới nên dùng phần 1 và phần 2.

### Mở Hub
1. Cài Node.js 24, rồi giải nén gói Windows vào một thư mục cố định.
2. Mở `Open-Hub.vbs` trong thư mục `ops`. Hub mở tại `http://127.0.0.1:47830`, chỉ dùng được trên máy này.
3. Thấy "Mở Hub từ máy này" thì mở lại bằng `Open-Hub.vbs`, vì địa chỉ gõ tay không tự vào được.

Máy mới sẽ hiện trang "Kết nối máy này":
- **Có tệp kết nối hoặc tệp mời:** chọn **Dùng tệp kết nối**, chọn tệp, nhập mật khẩu rồi mở Hub.
- **Có khóa của VPS:** chọn **Dùng khóa VPS**, chọn thư mục có khóa rồi bấm **Kiểm tra VPS**. Chọn dữ liệu muốn dùng, rồi bấm **Ghép máy này**.

### Tài khoản và thành viên
1. Mở **Cài đặt**, rồi mở **Tài khoản và thành viên**. Nhập email và mật khẩu, rồi bấm **Tạo tài khoản**.
2. Bấm **Mời người**, nhập email rồi bấm **Tải tệp mời**. Gửi tệp đó cùng gói Windows cho đúng người, tệp có hạn 24 giờ.

### Tệp và việc
1. Mở **Cài đặt**, rồi mở **Đồng bộ**. Bấm **Chọn thư mục** cho dự án đang mở.
2. Bấm **Chọn tệp để đồng bộ**, xem danh sách rồi bấm nút đồng bộ. Tắt **Gồm cả tệp mới tạo sau này** nếu chỉ muốn đúng các tệp đã chọn.
3. Muốn AI sửa tệp, bấm **Cách làm** dưới ô tin nhắn rồi bật **Cho Codex sửa tệp trong thư mục**. Hub vẫn hỏi trước, bấm **Duyệt và chạy** nếu đồng ý.

- **Thêm máy của bạn:** bấm **Thêm máy**, đặt mật khẩu cho máy mới rồi bấm **Tải tệp**. Mở tệp đó trên máy mới.
- **AI trên máy:** mở **Công cụ AI trên máy** để cài, cập nhật và đăng nhập.
- **Hội thoại từ ứng dụng khác:** mở **Hội thoại trên máy này** và bật từng ứng dụng. Với ChatGPT hay Claude trên trình duyệt, bấm **Cài tiện ích**.
- **Laptop có dữ liệu riêng:** mở **Tài khoản và thành viên**, bấm **Xem trước** để gộp vào dữ liệu chung. Hub sao lưu trước khi gộp.

### Sao lưu và khôi phục
1. Mở **Cài đặt**, rồi mở **Sao lưu và khởi động**.
2. Ở dòng **Khôi phục qua VPS**, bấm **Thiết lập**. Nhập mật khẩu quản trị, đặt mật khẩu khôi phục rồi bấm **Bật khôi phục**.
3. Cất mật khẩu khôi phục và khóa VPS ở nơi khác, không để chung trên máy này.

- **Bản sao trên máy này** có mỗi ngày, giữ 30 bản. Bấm **Sao lưu ngay** để làm mới bản của hôm nay.
- **Mất máy:** trên máy mới, chọn **Dùng khóa VPS** rồi chọn khôi phục dữ liệu chung. Cần khóa VPS và mật khẩu khôi phục.
- **Dữ liệu trên máy** nằm ở `%LOCALAPPDATA%\AI-Memory-Hub`. Đừng gửi thư mục này cho ai, vì có khóa mở toàn bộ dữ liệu.
