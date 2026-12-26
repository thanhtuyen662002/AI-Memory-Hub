# Hướng dẫn dùng Hub
- [Phần 1](#phần-1-bắt-đầu-trong-năm-phút): bắt đầu, dành cho mọi người.
- [Phần 2](#phần-2-hub-windows): cài và dùng Hub Windows, nơi AI làm việc.
- [Phần 3](#phần-3-hub-cá-nhân-trên-windows): bản cũ chạy riêng trên máy, chỉ dành cho người đang dùng nó.

## Phần 1. Bắt đầu trong năm phút
1. Mở liên kết mời được gửi riêng cho bạn. Tạo mật khẩu từ 10 ký tự rồi bấm **Kích hoạt tài khoản**.
2. [Cài Hub Windows](#cài-trên-một-máy) trên máy của bạn.
3. Trong Hub Windows, mở **Cài đặt**, mở **Tài khoản AI** rồi đăng nhập AI bạn đang có, ví dụ Codex với gói ChatGPT.
4. Bấm **Mở phòng trò chuyện**, viết việc cần làm rồi bấm **Gửi**. Hub tự chọn AI phụ trách.
5. AI muốn sửa tệp thì Hub hỏi bạn. Đọc danh sách tệp, rồi bấm **Duyệt và làm** hoặc **Không làm**. Xong thì chọn **Lưu** hoặc **Bỏ**.

Trang [memory.finora.io.vn](https://memory.finora.io.vn) giữ bộ nhớ chung giữa các máy: ghi nhớ và bản tóm tắt của từng cuộc trò chuyện. Cách dùng trang nằm ở [Finora trên web](FINORA-WEB.vi.md). Cần xem lại cách làm thì mở **Cài đặt**, rồi mở **Hướng dẫn**.

## Phần 2. Hub Windows
AI chạy ngay trên PC hoặc laptop của bạn. Cuộc trò chuyện và mã nguồn ở lại trên máy đó, chỉ ghi nhớ và bản tóm tắt được dùng chung.

### Cài trên một máy
Mỗi máy chỉ làm một lần, và chỉ làm trên máy của riêng bạn.
1. Trên trang web, mở **Cài đặt**, mở **Máy của bạn** rồi bấm **Tải Hub Windows**. Đã có máy khác thì bấm **Thêm máy** trước.
2. Mở tệp `Cai-Hub-Windows.exe` vừa tải. Hub tự cài, tạo biểu tượng ở màn hình chính và menu Start, rồi mở trang "Kết nối máy này" trong trình duyệt.
3. Bấm **Chọn thư mục** và chọn một thư mục trống cho các dự án, rồi bấm **Kết nối máy này**.
4. Trang web mở ra, đăng nhập nếu được hỏi. Kiểm tra đúng tên máy, rồi bấm **Cho phép**.

Từ đó Hub tự chạy cùng Windows, muốn mở lại thì bấm biểu tượng Hub Windows ở màn hình chính hoặc trong menu Start.
- **Thư mục đã có tệp:** bước này chỉ nhận thư mục trống. Dự án đã có mã nguồn thì chọn ở bước sau.
- **Kết nối chưa xong:** quay lại trang Hub Windows và bấm **Kết nối máy này** lần nữa. Mỗi lượt cho phép chỉ có hiệu lực 2 phút.
- **Windows báo "Windows đã bảo vệ PC của bạn":** bấm **Thông tin thêm** rồi **Vẫn chạy**. Báo như vậy vì tệp chưa mua chữ ký của Microsoft.
- **Máy đã có Hub bản cũ:** mở tệp cài là được. Dữ liệu và đăng nhập giữ nguyên, thư mục Hub cũ đã giải nén không còn dùng tới.
- **Gỡ cài đặt:** mở Cài đặt của Windows, vào Ứng dụng, chọn Hub Windows. Dự án, cuộc trò chuyện và đăng nhập vẫn còn trên máy.

### Chọn thư mục cho dự án
1. Mở **Cài đặt**, rồi mở **Thư mục & máy**.
2. Dự án đã có mã nguồn: bấm **Chọn thư mục**, chọn thư mục đang chứa mã nguồn đó. Dự án đã có thư mục thì bấm dấu ba chấm, chọn **Chọn thư mục khác**.
3. Dự án mới: tạo một thư mục con trong thư mục dự án và bỏ tệp vào. Hub tự thêm dự án.

- **Hub không chép tệp giữa PC và laptop.** Dùng GitHub để đưa mã nguồn sang máy khác, rồi chọn thư mục đó trên từng máy.
- **Bỏ liên kết** chỉ làm Hub thôi dùng thư mục. Tệp giữ nguyên.

### Trò chuyện với AI
1. Bấm **Mở phòng trò chuyện**, chọn dự án rồi nhắn tin. AI đọc thư mục của dự án.
2. Muốn sửa tệp thì Hub hỏi trước, bấm **Duyệt và làm** nếu đồng ý.
3. AI sửa và chạy thử trong một bản nháp. Xong thì bấm **Xem thay đổi**, rồi chọn **Lưu** hoặc **Bỏ**. Bấm **Lưu** thì tệp gốc mới đổi, và vẫn **Hoàn tác** được.

- **Codex** đăng nhập trên trang ChatGPT trong trình duyệt, xong là Hub tự nhận. Trang không mở được thì vào **Cách khác**, chọn **Mã đăng nhập** hoặc **Access Token**.
- **Nhiều tài khoản Codex:** bấm **Kết nối tài khoản** cho từng tài khoản. Trước mỗi lần, đổi sang tài khoản đó trên chatgpt.com.
- **Tài khoản đã có ở máy khác** hiện sẵn tên trong mục **Chưa đăng nhập trên máy này**. Bấm **Đăng nhập** một lần là dùng được. Chỉ tên tài khoản được đồng bộ, phiên đăng nhập thì không.
- **Chưa có chương trình AI trên máy:** mở **Cài đặt**, **Công cụ AI trên máy** rồi bấm **Cài**.
- **Nhiều tài khoản Antigravity:** tài khoản đầu tiên dùng luôn tài khoản Google đang đăng nhập trong Antigravity trên máy. Từ tài khoản thứ hai, bấm **Kết nối tài khoản** rồi chọn đúng tài khoản trên trang Google.
- **Sang máy khác:** AI ở đó đã biết ghi nhớ và bản tóm tắt của việc trước. Muốn đọc đủ từng câu thì mở lại máy đã trò chuyện.
- **Thẻ việc** trong bảng **Ghi nhớ** cho biết việc dài đã xong gì, còn gì. Việc làm dở trên máy khác thì mở **Việc đã làm trên máy khác**, bấm dấu ba chấm rồi chọn **Làm tiếp ở máy này**.
- **Tệp này do ai sửa?** Bấm tên tệp dưới kết quả, hoặc mở **Cài đặt**, **Dự án & tệp**, nhóm **Tệp AI đã sửa**. Hub cho biết lượt, tài khoản, model, kết quả kiểm thử, commit và thư mục. Với một ghi nhớ thì chọn **Xem nguồn gốc** trong dấu ba chấm. Đường dẫn và phiên chỉ nằm trên máy đó.
- **Mất mạng:** vẫn mở được Hub và đọc lại cuộc trò chuyện. Ghi nhớ và bản tóm tắt tự gửi khi có mạng lại.
- **Hoàn tác** một lần sửa tệp ở đúng máy đã chạy lượt đó. **Tắt máy giữa lượt** thì lượt đó dừng.
- **Quyền của AI:** AI làm trên một bản sao của dự án, và Hub chỉ ghi tệp sau khi bạn duyệt. Chương trình AI vẫn chạy bằng tài khoản Windows của bạn, nên có thể đọc tệp khác trên máy.

### Tài liệu của dự án
1. Trong phòng trò chuyện, bấm **Mở Ghi nhớ** ở góc trên bên phải, rồi chọn **Tài liệu**.
2. Tài liệu mật của công ty thì bật **Chỉ giữ trên máy này** trước.
3. Bấm **Thêm tài liệu** hoặc kéo tệp thả vào. AI tự tra khi làm việc.

Chi tiết nằm ở phần [Tài liệu](FINORA-WEB.vi.md#tài-liệu).

### Mở thẳng Codex, Claude Code hoặc Antigravity
1. Ở trang Hub Windows, bật **Cho AI mở trực tiếp đọc bộ nhớ chung**. Bật riêng trên từng máy.
2. Mở AI trong thư mục của dự án. AI tự đọc quy tắc, ghi nhớ, tài liệu, bản tóm tắt từ máy khác và các cuộc trò chuyện gần đây trên máy này.
3. Bật thêm **Lưu hội thoại trên máy này** để những gì bạn nói với AI đó cũng vào Hub.

- Hub đặt một thư mục ẩn `.hub` trong từng dự án, và thêm một đoạn ngắn vào tệp hướng dẫn chung của từng AI. Tắt công tắc hoặc ngắt kết nối thì Hub gỡ sạch cả hai.
- AI đó cũng tìm được trong toàn bộ bộ nhớ của dự án: mọi ghi nhớ nằm ở `.hub/notes.md`, mọi việc đã làm nằm ở `.hub/done.md`.
- Nội dung trong `.hub` là chữ thường, ai dùng được máy đều đọc được. Thư mục này không lên VPS và không vào git.

### Các lựa chọn khác trên máy
- **Lưu hội thoại trên máy này** chép tin mới của Codex, Claude Code và Antigravity vào Hub. Cuộc trò chuyện mở trong thư mục dự án nào thì vào dự án đó. Phiên mở ngoài các thư mục dự án và phiên do chương trình khác tự gọi AI được bỏ qua, để bộ nhớ không đầy rác. Muốn lưu cả hai thì bấm **Chọn ứng dụng và nơi lưu**, rồi bật **Lưu cả phiên tự động và phiên ngoài dự án**. Ứng dụng Antigravity có cửa sổ riêng không cho biết thư mục, nên cuộc trò chuyện ở đó vào dự án bạn chọn. Tin nói trong lúc công tắc tắt không được chép, kể cả khi bật lại.
- **Tìm bộ nhớ theo ý nghĩa** giúp AI trong Hub tìm được điều đã ghi, cả khi bạn hỏi bằng từ khác. Hub tự tải khoảng 145 MB, một lần cho mỗi máy, rồi chạy ngay trên máy đó. Lúc tìm, nó dùng khoảng 600 MB RAM và tự trả lại sau 3 phút không dùng. Máy yếu thì tắt công tắc này: Hub xóa phần đã tải, bộ nhớ vẫn còn đủ.
- **Dung lượng:** mở **Cài đặt**, rồi mở **Dung lượng** để xem Hub và từng tài khoản AI chiếm bao nhiêu chỗ. Mỗi ngày Hub tự xóa phiên cũ của AI quá 30 ngày và bản sao dự án không dùng quá 14 ngày. Bấm **Dọn** để xóa ngay. Bản nháp chưa lưu không tự mất. Codex, Claude Code và Antigravity cài riêng trên Windows chỉ được đo, Hub không dọn.
- **Đổi chỗ lưu Hub:** trong **Dung lượng**, nhóm **Chỗ lưu**, bấm **Đổi chỗ** rồi chọn ổ hoặc thư mục. Hub chép chương trình và dữ liệu vào một thư mục **Hub Windows** ở đó, so lại từng tệp rồi mới chuyển sang dùng. Mất điện giữa chừng thì Hub vẫn dùng bản cũ. Bản cũ chỉ bị xóa khi bạn bấm **Xóa bản cũ**. Tên thư mục bên trong là tiếng Anh không dấu để mọi công cụ đọc được: `App` là chương trình, `Data` là dữ liệu của Hub, `Projects` là mã nguồn của bạn.
- **Gộp thư mục dự án vào Hub:** cũng trong nhóm **Chỗ lưu**, bấm **Gộp vào Hub** cạnh thư mục dự án. Hub dời cả thư mục vào `Hub Windows\Projects`, không bỏ tệp nào, và không tự dọn thư mục này. Chỉ gộp được khi hai nơi cùng ổ đĩa và Hub đã đổi chỗ lưu. Dự án nối riêng ở nơi khác giữ nguyên chỗ.
- **Xóa cả nhóm:** trong danh sách cuộc trò chuyện, bấm nút thùng rác cạnh **Từ ứng dụng khác**. Các cuộc đó mất trong Hub trên mọi máy, bản gốc trong ứng dụng kia vẫn còn.
- **Đưa cuộc trò chuyện cũ** từ ChatGPT, Claude hoặc Gemini vào ở **Cài đặt**, mục **Nhập hội thoại**.
- **Đổi thư mục dự án:** bấm dấu ba chấm cạnh thư mục, rồi chọn **Đổi thư mục** hoặc **Không dùng thư mục này**.
- **Thôi dùng máy này:** bấm **Ngắt kết nối máy này**, rồi bấm **Ngắt kết nối**. Tệp vẫn nằm trong thư mục.
- **Cập nhật Hub Windows.** Khi đã ghi nhớ đăng nhập, Hub kiểm tra mỗi 5 phút. Vào **Cài đặt → Máy này → Cập nhật Hub** để xem phiên bản đang dùng, bản mới sau khi xác minh và lần kiểm tra gần nhất. Bấm **Kiểm tra cập nhật ngay** để kiểm tra trước lịch. Hub tự cài khi không còn việc đang chạy và tự thử lại sau 1 phút nếu đang bận. Nếu bản mới không khởi động được, Hub giữ bản cũ và báo cách xử lý.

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

## Kiểm thử game trên Hub Windows 2.1

Mở Docker Desktop ở chế độ Linux trước khi giao việc. Chọn dự án trên máy, lập bản nháp và duyệt vùng chứa mã, ảnh, âm thanh và thư mục bài thử cần dùng. Bật **Chạy lệnh trong Docker cho việc này**. Cho phép tải nếu máy chưa có ảnh Playwright của Microsoft hoặc dự án cần tải gói từ package-lock.json. Lần tải ảnh trình duyệt cần khoảng 1 GB đường truyền và vài GB đĩa. Ở mức **Tự làm**, quyền chạy Docker và tải gói được dùng tự động khi Docker sẵn sàng.

Có thể giao việc bằng lời như “Sửa nút Chơi. Chạy hub-game ở 360 × 640, chạm nút, giữ phím phải một giây, chụp trước và sau. Kiểm tra tiếng va chạm, lỗi Console và tài nguyên thiếu. Báo rõ nếu không chạy được.”

### Cách đọc kết quả

Với bản nháp được chạy Docker có index.html và lệnh vite build ở thư mục gốc, Hub tự kiểm tra bản gộp trước khi phản biện. Hub chạy tsc nếu có tsconfig và TypeScript, rồi chạy các script test và build nếu có. Chromium mở trang từ thư mục dist qua máy chủ nội bộ trong vùng chạy ngoại tuyến. Với cấu trúc khác, yêu cầu AI chỉ rõ thư mục đầu ra và dùng hub-game. Lỗi tải, lỗi JavaScript, Console error, ảnh trống hoặc sai khác vượt ngưỡng sẽ chặn lần kiểm tra. Hub có thể trả lỗi cho AI sửa và dừng sau tối đa ba lần kiểm tra bản gộp thất bại, hoặc sớm hơn khi hết lượt. Nếu hết thời gian hoặc lần chạy bị ngắt, hãy xem trạng thái kiểm thử trước khi duyệt lại.

Ảnh PNG được lưu ở phòng làm việc. Các AI viết bản nháp nhận kết quả dạng chữ, gồm tên ảnh, lỗi, số đo và vùng khác biệt. Không phải mọi tài khoản AI đều nhận được hình ảnh trực tiếp. FPS, thời gian khung hình p95 và p99, bộ nhớ JavaScript, thời gian tải và trình kết xuất là số đo của Chromium trong Docker. Màn hình nhỏ và cảm ứng mô phỏng chưa phản ánh GPU, bộ nhớ, nhiệt độ hoặc pin trên điện thoại thật.

### Tham số cho AI

Dùng hub_run với family node. Trường command là chuỗi JSON của mảng gồm "hub-game" và chuỗi JSON cấu hình. Ví dụ cấu hình bên trong

~~~json
{
  "width": 360, "height": 640, "mobile": true, "seed": 42,
  "assets": ["public/hit.wav", "public/hero.png"],
  "steps": [["shot"], ["tap",180,400], ["down","ArrowRight"], ["wait",1000], ["up","ArrowRight"]]
}
~~~

Có thể dùng click theo bộ chọn CSS, mouse, drag, tap, key, down, up, resize, reload, wait, inspect và shot. Tối đa bốn ảnh mỗi lần gồm ảnh cuối. Nếu có PNG chuẩn đã duyệt, chỉ định baseline và maxDiff (mặc định 0,01 tương ứng 1% điểm ảnh). Đặt seed để lặp lại chuỗi Math.random. Hoạt ảnh chạy theo đồng hồ thật vẫn có thể khác nhau.

Dùng zip để giải nén vào unpacked trong bản chạy tạm, tối đa 1.000 mục và 180 MB sau giải nén. Dùng assets để kiểm tra tối đa 16 tệp, mỗi tệp tối đa 24 MB. Hub đo âm lượng, đỉnh, mẫu chạm ngưỡng và khoảng thời gian của WAV, MP3, OGG mà Chromium giải mã được. Các số đo không đánh giá được cảm nhận âm thanh. Tệp giải nén, bản build và tệp tải xuống của trình duyệt không tự ghi vào dự án.

Khi nhiều AI cùng viết, hub_peers với path trống và offset 0 liệt kê thay đổi, người viết và xung đột trong vùng được phép xem. Dùng đường dẫn cụ thể để lấy đoạn trước và sau. Danh sách được cập nhật khi gọi. Muốn AI tạo bài thử mới, hãy duyệt thư mục tests/, test/ hoặc __tests__/. Vẫn cần duyệt đích danh bài thử có sẵn để sửa.

## Hub Windows 2.2 · video, âm thanh và thiết bị

Trong cấu hình hub-game, đặt record thành true để lưu video WebM không tiếng vào mục Sản phẩm AI đã tạo. Mỗi video tối đa 6 MB. Thêm bước ["swipe",180,550,140,700] để thử vuốt, ["audio"] để đo tín hiệu Web Audio tại thời điểm cần kiểm tra. Tín hiệu trong trình duyệt không chứng minh loa ngoài hoạt động. Báo cáo còn có độ sáng theo vùng, tổng thời gian CPU, bộ nhớ và tên trình kết xuất. Tổng RSS có thể đếm lặp trang nhớ dùng chung.

Mặc định ảnh và WAV ở trên máy. Khi duyệt chạy Docker trên Hub Windows, bạn có thể cho gửi ảnh cuối của mỗi lần chạy công cụ và một tệp WAV do AI chọn trong vùng duyệt đến Codex. Trường audioFile nhận đường dẫn WAV PCM16 chuẩn không kèm siêu dữ liệu, tối đa 1 MB. Chỉ bật với dữ liệu được phép gửi đến nhà cung cấp. Việc nhận nội dung còn phụ thuộc CLI và model. Các AI chỉ hỗ trợ chữ dùng số đo, thông tin tài nguyên và bản đồ sáng tối. Lúc viết song song, công cụ báo thay đổi của người khác trong vùng chung ở phản hồi kế tiếp. hub_peers giữ cả đề xuất lúc gộp để người sửa xử lý xung đột.

### Chạy riêng trên phần cứng

Hai lệnh bên dưới dành cho chủ máy với cấu hình tin cậy. AI trong Docker không được tự chạy chúng. Dùng thư mục đầu ra mới để tránh ghi đè.

* Với Edge trên Windows, chạy `node agent/desktop-qa.mjs desktop.json ket-qua-pc` trong thư mục Hub. Đặt dir trong desktop.json trỏ đến thư mục chứa index.html đã build. Dùng các bước như hub-game. Ghi hình trực tiếp trên Windows cần bộ mã hóa FFmpeg tương thích với Playwright. Báo cáo có tên GPU và mức sử dụng cao nhất giữa các engine của trình duyệt trong một mẫu bộ đếm Windows, nếu có.
* Với thiết bị hoặc máy ảo đã thiết lập Appium, chạy `node agent/mobile-qa.mjs mobile.json ket-qua-mobile` trên máy điều khiển. Appium phải nghe trên 127.0.0.1 cổng 4723. Dùng UiAutomator2 với Chrome trên Android, XCUITest với Safari trên iOS ở máy Mac đã cấu hình. Cung cấp đúng mã thiết bị và URL bản thử thiết bị truy cập được. Hub không tự đưa game lên mạng. Dùng riêng thiết bị kiểm thử. Các bước hỗ trợ tap, swipe, wait và shot. Khi kết thúc có ảnh PNG và mobile.json.

Ví dụ mobile.json

~~~json
{"platform":"Android","device":"emulator-5554","url":"http://10.0.2.2:5173/","steps":[["wait",1500],["shot"],["tap",180,550],["wait",2000],["swipe",180,550,140,700],["wait",400]]}
~~~
