# Dùng AI Memory Hub trên Windows

## Hybrid 2.0 trên Windows

Mở **AI Memory Hub** từ Desktop. Bấm tên máy trên thanh chat hoặc vào [Trung tâm Hybrid](http://127.0.0.1:47830/#hybrid). Địa chỉ này mở Hub của chính máy đang dùng. Mỗi máy Windows đã ghép tạo đường SSH riêng tới Oracle. Không mở cổng web Internet.

### Chọn nơi làm việc

1. Chọn hoặc tạo dự án ở đầu thanh bên. Trong **Hybrid → Dự án**, chọn **Gắn thư mục** và dùng hộp thoại Windows. Mục **Đổi quyền** cho phép thay đổi hoặc bỏ liên kết. Quyền gắn thư mục thuộc từng máy. Chỉ cấp quyền cho dự án tin cậy. Các CLI chạy trên máy Windows dùng quyền tài khoản Windows của bạn.
2. **Máy này** dùng AI đã cài và đăng nhập trên máy. **Oracle VPS** dùng hồ sơ AI riêng trên Oracle và bản sao tệp mà bạn duyệt. **Máy từ xa** dùng AI và thư mục của máy Windows đích. Đổi nơi chạy sẽ ảnh hưởng tới lượt tiếp theo của dự án trên máy đang thao tác.
3. Trên Oracle, vào **Tài khoản AI → Thêm**, chọn AI, đặt bí danh. Codex và Antigravity có lựa chọn đăng nhập qua trình duyệt. Mở liên kết của nhà cung cấp, hoàn tất xác nhận, nhập mã khi được yêu cầu. Chỉ nhập mật khẩu trên trang của nhà cung cấp. Claude Code và Gemini trên Oracle dùng khóa API của riêng bạn. API có thể tính phí riêng.
4. Trong **Dự án → AI cho bản VPS**, chọn hồ sơ cho từng AI. Mỗi người có thể lưu tối đa 30 hồ sơ, kể cả nhiều hồ sơ cùng hãng. Bạn đổi hồ sơ cùng hãng bằng tay. **Dự phòng khi hết hạn mức** mặc định dừng. Nếu bạn chọn API của nhà cung cấp khác, khi có tín hiệu hết hạn mức, Hub có thể chuyển cả yêu cầu và ngữ cảnh sang API đó cho bước chỉ đọc. Hub không tự chạy lại bước ghi tệp. Thẻ **Hạn mức** phụ thuộc dữ liệu nhà cung cấp trả về.
5. Gửi yêu cầu trong chat. Khi Oracle đã nhận cả quy trình, máy Windows có thể tắt. Mở lại **Hoạt động VPS → Xem kết quả** nếu phiên chat bị ngắt. Kiểm tra kết quả và tệp trước khi gửi lại. Việc còn chờ bạn xác nhận trên Windows vẫn cần máy đó mở.

### Đồng bộ thư mục hai chiều

Dùng khi muốn thư mục dự án trên PC, laptop và bản trên VPS luôn khớp nhau.

1. Gắn thư mục cho dự án, mở **Đồng bộ tệp → Thiết lập đồng bộ**. Hub chọn sẵn các tệp phù hợp. Bỏ chọn tệp không muốn gửi. Bật **Gồm cả tệp mới tạo sau này** nếu cần, rồi **Xác nhận**. Làm tương tự trên máy còn lại.
2. Khi Hub đang mở và đã mở khóa, cứ khoảng 10 giây Hub kiểm tra một lần. Nếu chỉ một bên đổi, Hub chép sang bên kia. Bản cũ trên máy được mã hóa và lưu trước khi ghi.
3. Nếu hai bên cùng đổi, hoặc một tệp bị xóa, Hub dừng ở tệp đó và hiện **Cần bạn chọn**. Bấm **Xem hai bản**, phần khác nhau được tô màu, rồi chọn bản cần giữ. Hub không bao giờ tự xóa tệp trên máy.
4. Khi hơn 25 tệp đã đồng bộ cùng đổi một lúc, chẳng hạn sau khi đổi nhánh Git, Hub tạm giữ và hỏi trước. Trước khi đổi nhánh, nên chọn **Tắt**, vì đổi nhánh với ít tệp hơn vẫn được xem là sửa tệp bình thường.
5. **Bản đã lưu** cho phép khôi phục từng tệp. Nếu tệp đang đồng bộ, các máy khác cũng nhận bản khôi phục.

Đồng bộ tạm nghỉ khi có lượt chạy trên máy này. Khi giao việc cho VPS, Hub đồng bộ trước và từ chối chạy nếu còn tệp chờ chọn. Tệp có dấu hiệu chứa khóa bí mật được liệt kê và không gửi đi.

### Làm việc với tệp trên Oracle

- Mở **Đồng bộ tệp → So sánh tệp**. Xem nội dung, đánh dấu từng tệp, chọn **Đẩy lên VPS** rồi xác nhận. Tùy chọn tự đẩy chỉ áp dụng các đường dẫn đã chọn trước mỗi lượt VPS. Để dừng, chọn **Tắt tự đẩy**.
- Sau khi AI sửa bản trên Oracle, so sánh lại và chọn **Áp dụng về máy**. Hub lưu bản sao cục bộ trước khi ghi. Nếu tệp thay đổi sau khi so sánh, hãy so sánh lại. **Gỡ khỏi VPS** giữ nguyên bản trên máy.
- Tối đa 600 tệp văn bản được hỗ trợ, 400.000 byte mỗi tệp và 3.000.000 byte mỗi dự án. Thư mục có tên bắt đầu bằng dấu chấm, liên kết và một số định dạng nhạy cảm bị chặn. Kiểm tra lại bí mật trong mã nguồn trước khi gửi. Với dự án lớn hoặc cần đủ môi trường build, chọn máy Windows có sẵn dự án.
- Oracle giữ phiên CLI theo hồ sơ và lưu khóa API có mã hóa. Máy chủ có thể đọc dữ liệu dùng cho tác vụ. Cần tin cậy người quản trị VPS. Để ngừng dùng một hồ sơ, chọn **Gỡ khỏi VPS** và thu hồi quyền tại nhà cung cấp nếu cần.

### Hợp nhất kho laptop vào kho chính

**Khi PC đang tắt**, mở **Open-Hub.vbs → Trực tiếp với VPS**, chọn thư mục kết nối rồi bấm **Kiểm tra VPS → Tạo kho riêng cho laptop**. Nếu đây là lần đăng ký đầu tiên, lưu email và mật khẩu quản trị để dùng lại trên PC. Đặt mật khẩu máy riêng. Sau khi ghép, bạn có thể làm việc trong kho laptop. Kho này chưa có lịch sử của PC.

**Khi có PC**, dùng cùng phiên bản mới trên cả hai máy. Bản mới nhận mật khẩu từ 10 ký tự. Mật khẩu dài đã đặt vẫn dùng được. Trên PC, mở đúng hồ sơ Windows cũ, đăng nhập quản trị bằng tài khoản vừa đăng ký. Bật khôi phục kho chính theo hướng dẫn bên dưới hoặc cấp quyền ghép một lần trong **Trung tâm Hybrid → Thiết bị**.

1. Trên laptop, chờ kho riêng đồng bộ xong. Vào **Tài khoản và thành viên → Ghép kho chính**. Trang ghép mở riêng. Nếu PC chưa bật khôi phục hoặc cấp quyền, đóng trang ghép để tiếp tục dùng kho laptop. Nếu trình duyệt chặn cửa sổ mới, bấm **Mở lại trang ghép**.
2. Ghép trực tiếp với cùng VPS, chọn **Khôi phục kho chính** hoặc mã máy đã cấp. Hãy đặt mật khẩu cho máy khi ghép kho chính. Sau khi ghép thành công, quay lại kho laptop, lưu bản nháp, đợi lượt đang chạy kết thúc và chọn **Mở kho chính → Xác nhận đổi kho**. Tính năng hợp nhất chỉ mở trong hồ sơ kho chính được ghép trực tiếp trên cùng laptop có kho riêng.
3. Khi đã mở kho chính, vào **Tài khoản và thành viên → Hợp nhất kho laptop**. Nhập mật khẩu máy của kho riêng laptop và mật khẩu máy dùng khi ghép kho chính. Chọn **Xem trước hợp nhất**. Không nhập mật khẩu quản trị hay mật khẩu khôi phục vào hai ô này.
4. Kiểm tra dự án đích, số hội thoại, ghi chú, tệp, mục trùng và bản xung đột. Có thể chọn **Hủy hợp nhất**. Chọn **Sao lưu và hợp nhất** trong vòng 5 phút. Hub yêu cầu xem lại nếu dữ liệu thay đổi. Cần đủ dung lượng cho bản sao hai kho và dữ liệu chuyển sang kho chính.
5. Chờ xác nhận của VPS. Khi mất mạng sau khi ghi trên laptop, giữ nguyên hồ sơ, mở kho chính và bấm **Kiểm tra đồng bộ** khi mạng trở lại. Hub tự gửi lại các mục còn chờ. Nếu báo thay đổi đồng thời trên VPS, xem trước lại để đối chiếu. Kiểm tra một hội thoại và tệp trên PC, rồi tạo một ghi chú trên mỗi máy để kiểm tra cả hai chiều.

Hub ghép dự án theo tên, giữ nhánh kiến thức, tham chiếu ghi chú và tệp đính kèm có sẵn trong nhật ký. Ghi chú đã duyệt vẫn có thể được đưa vào ngữ cảnh AI trong dự án. Hub đối chiếu mã sự kiện và số lần xuất hiện của tin nhắn web so với bản xuất cùng hội thoại. Tin nhắn giống chữ nhưng thuộc các hội thoại khác nhau có thể được giữ riêng. Khi phát hiện xung đột, Hub giữ bản chính và tách hội thoại có nhãn **[Laptop]**. Không khôi phục hội thoại đã xóa trên kho chính, không chuyển lệnh xóa từ laptop. Các lệnh chờ chỉ được lưu làm lịch sử. Khóa API, phiên đăng nhập, quyền chia sẻ, thư mục dự án và quyền thực thi không được cấp lại.

Trước khi ghi, Hub kiểm tra hai bản sao SQLite chứa nhật ký mã hóa trong `%LOCALAPPDATA%\AI-Memory-Hub\primary\merge-backups\<mã bản sao>`. Bản sao cần khóa gốc tương ứng. Không xóa hồ sơ cũ. Sau khi VPS xác nhận đầy đủ, Hub mặc định mở kho chính. PC và laptop tự đồng bộ hai chiều **trong kho chính**. Kho riêng vẫn mở được từ bảng tài khoản. Dữ liệu tạo thêm trong kho riêng chỉ chuyển khi bạn chủ động hợp nhất lần nữa.

### Khôi phục kho chính bằng mật khẩu

**Bật lần đầu trên PC có khóa kho chính.** Dùng cùng bản Hub mới trên cả hai máy. Nếu Hub cũ đang chạy nền, đóng phiên cũ trước khi mở bản mới. Giữ nguyên hồ sơ Windows đang có dữ liệu.

1. Trên PC, kiểm tra rằng Hub đã đồng bộ ít nhất một ghi chú hoặc hội thoại với VPS. Mở **Tài khoản và thành viên**. Nếu chưa có tài khoản quản trị, đăng ký ở đây rồi mở lại bảng tài khoản.
2. Chọn **Khôi phục kho chính**. Nhập mật khẩu quản trị hiện tại và đặt mật khẩu khôi phục riêng từ 10 đến 256 ký tự, có ít nhất 6 ký tự khác nhau, không thêm khoảng trắng ở hai đầu. Nên dùng mật khẩu ngẫu nhiên được lưu riêng trong trình quản lý mật khẩu. Nhập lại và bấm **Bật khôi phục**. Chờ thông báo xác minh thành công trước khi tắt PC.
3. Trên laptop, mở **Open-Hub.vbs → Trực tiếp với VPS**, chọn thư mục SSH tin cậy theo hướng dẫn bên dưới rồi bấm **Kiểm tra VPS**. Chọn **Khôi phục kho chính**. Nhập mật khẩu khôi phục và tạo mật khẩu riêng cho laptop từ 10 đến 256 ký tự. Bấm **Ghép và bật đồng bộ**. Nếu đã dùng kho riêng, chọn **Tài khoản và thành viên → Mở kho chính** trước.
4. Kiểm tra tên kho và dữ liệu đã đồng bộ. Tạo một ghi chú mẫu trên mỗi máy và chờ máy kia nhận. Hub tự gửi và nhận các thay đổi khi đang chạy và có kết nối. Khi một máy tắt, máy kia vẫn làm việc với VPS. Máy mở lại sẽ tải các thay đổi. Dữ liệu trong kho riêng, thư mục dự án, quyền chạy lệnh và lựa chọn nguồn thu nhận trên mỗi máy vẫn tách biệt.

**Nếu chưa thấy Khôi phục kho chính**, bản khóa chưa được bật hoặc không đọc được. Kiểm tra lại trên PC có khóa. Tránh chọn **Tạo kho riêng cho laptop** nếu mục tiêu là dùng chung lịch sử. Khóa SSH và mật khẩu quản trị không thể tái tạo khóa giải mã đã mất.

**Đổi mật khẩu hoặc tắt.** Mở lại mục **Khôi phục kho chính** trên PC quản trị. Xác thực mật khẩu quản trị để đổi mật khẩu khôi phục hoặc chọn **Tắt khôi phục → Xác nhận tắt khôi phục**. Nếu mất mạng khi đang lưu, chọn **Kiểm tra lại** trước khi thao tác tiếp. Tắt khôi phục xóa bản đang dùng trên VPS. Để chặn một máy đã ghép, khóa mã `may-…` tương ứng trong **Tài khoản và thành viên**. Việc thu hồi không xóa dữ liệu đã tải trên máy đó.

**Phạm vi bảo vệ.** Hub dùng scrypt với muối ngẫu nhiên và AES-256-GCM trên Windows, gắn bản khóa với khóa máy chủ SSH đã xác minh. Máy chủ lưu bản mã ở `/home/opc/.ai-memory-hub-recovery-v1` với quyền `0600`. Hub kiểm tra khóa bằng lô dữ liệu đồng bộ đầu tiên trước khi lưu bản khôi phục và trước khi hoàn tất ghép. Mật khẩu khôi phục và khóa kho rõ không được gửi lên VPS. Mỗi laptop có mã máy và khóa SSH giới hạn riêng. Việc đổi mật khẩu không thay khóa kho, không vô hiệu hóa bản cũ ai đó đã sao chép. Nếu mất quyền kiểm soát VPS, các bản sao có thể bị dò mật khẩu ngoại tuyến hoặc được đưa trở lại. Giữ riêng bản sao an toàn và khóa máy chủ tin cậy. Thay khóa SSH máy chủ sẽ cần thiết lập lại khôi phục từ máy còn mở được kho.

### Ghép trực tiếp với VPS

Chỉ dành cho chủ VPS có khóa quản trị. Dùng Windows, Node.js 24, OpenSSH Client và bản Hub mới. Không cần mở cổng web hoặc cài lại máy chủ.

1. Mở **Open-Hub.vbs → Trực tiếp với VPS**. Bấm **Chọn…** hoặc kéo thư mục VPS vào biểu tượng **Open-Hub.vbs**. Dùng thư mục cục bộ tin cậy có đúng một khóa riêng `.key` và một tệp `*VPS*.txt` theo mẫu Oracle, chứa `opc@IPv4` và hai dấu vân tay SHA256 theo thứ tự máy chủ Ed25519 rồi khóa cá nhân. Không lấy cả khóa và dấu vân tay từ nguồn lạ. Giới hạn quyền đọc thư mục cho tài khoản Windows của bạn.
2. Bấm **Kiểm tra VPS**, đối chiếu máy chủ và chọn kho. Kiểm tra không đăng ký tài khoản. Sau 5 phút, kiểm tra lại nếu chưa ghép. Chỉ nhập mật khẩu trong cửa sổ Hub cục bộ.
3. **Kho chính** có thể mở bằng mật khẩu khôi phục đã thiết lập ở trên. Nếu chỉ muốn cấp quyền ghép một lần, trên PC đã có kho, đăng nhập hoặc đăng ký quản trị viên rồi vào **Trung tâm Hybrid → Thiết bị**. Đặt mật khẩu máy từ 10 đến 256 ký tự, nhập lại và chọn **Cho phép ghép qua VPS**. Trên laptop, kiểm tra lại VPS, chọn đúng mã máy và nhập mật khẩu vừa đặt. Có thể tắt PC sau khi cấp quyền. Mỗi lần cấp dùng cho một máy trong 24 giờ. Khóa máy theo mã `may-…` trong **Tài khoản và thành viên** để thu hồi. Hết thời hạn ghép không xóa bản bọc khóa trên VPS và không làm mất quyền của máy đã ghép.
4. **Tạo kho riêng cho laptop** dùng được khi chưa có PC. Nếu chưa có quản trị viên, thao tác này đăng ký tài khoản quản trị của cả Hub sau khi bạn xác nhận. Lưu email và mật khẩu để đăng nhập trên PC sau này. Nếu đã có quản trị viên, đăng nhập tài khoản đó. Đặt mật khẩu khác cho laptop. Kho riêng dùng mã `laptop-…` và đồng bộ riêng trên VPS. Kho này không có lịch sử, cấu hình AI và dự án của kho chính. Hai kho không tự hợp nhất. Nếu việc ghép bị gián đoạn sau khi đăng ký, kiểm tra lại VPS rồi dùng tài khoản vừa tạo.
5. Bấm **Ghép và bật đồng bộ**. Hub tạo khóa SSH giới hạn cho máy mới. Không lưu khóa quản trị trong hồ sơ ghép trực tiếp. Hub tự đồng bộ kho khi chạy và thử lại khi mạng trở lại. Thu nhận từ ứng dụng AI vẫn cần bạn bật riêng từng nguồn. Đăng xuất để dừng đồng bộ.

Nếu chỉ có kho riêng laptop, **Open-Hub.vbs** mở lại kho này. Dùng mật khẩu máy đã đặt cho laptop để đăng nhập. Khi đã ghép cả hai kho, chọn **Tài khoản và thành viên → Mở kho chính → Xác nhận đổi kho** để chuyển. Mỗi lần chỉ chạy một kho. Nếu Hub đang chạy, mở lại lối tắt sẽ đưa bạn về kho đang hoạt động. Nếu Hub chưa chạy và chưa hợp nhất, **Yes** chọn kho laptop, **No** chọn kho chính. Hai hồ sơ nằm riêng trong thư mục Hub của người dùng Windows. Nếu đã ghép kho laptop, hồ sơ kho chính nằm trong thư mục con `primary`.

### Dùng nhiều máy của cùng một người

1. Đăng ký tài khoản Hub theo mục tiếp theo. Trên máy đã ghép, chọn **Hybrid → Thiết bị → Tạo tệp kết nối**. Quản trị viên tạo mật khẩu riêng cho máy mới. Thành viên dùng mật khẩu thành viên. Giữ tệp và mật khẩu ở hai nơi riêng.
2. Trên máy Windows mới có Node.js 24 và OpenSSH Client, giải nén gói Windows, mở **Open-Hub.vbs → Dùng tệp kết nối**, chọn tệp và đăng nhập. Tệp ghép máy cá nhân cho phép vào cùng kho dữ liệu. Với đồng nghiệp, luôn tạo lời mời thành viên riêng.
3. Nếu muốn nhận việc từ máy khác, trên máy đích hãy gắn thư mục cho cùng dự án rồi bật **Thiết bị → Cho phép các máy của tôi giao việc vào dự án này** và bấm **Lưu thiết bị**. Giữ Hub mở và đăng nhập. Chọn tên và đối chiếu mã máy trong **Dự án** trên máy gửi. Với việc ghi tệp, chọn rõ bước Codex và quyền sửa. Ghi tệp và chạy kiểm thử cần xác nhận trên cả hai máy. Trên máy đích, bấm **Xem yêu cầu**, đọc lại thư mục rồi chọn **Duyệt và chạy** hoặc **Dừng**. Tắt công tắc và lưu để dừng nhận việc, kể cả khi đang mất kết nối. Việc dừng không hoàn tác thay đổi đã ghi.
4. Muốn gửi kiến thức cho đồng nghiệp, dùng mục **Chia sẻ** và chọn ghi chú đã duyệt. Gỡ chia sẻ không xóa bản người nhận đã nhập. Việc ghép máy không tự bật thu nhận lịch sử. Chọn từng nguồn trên từng máy trong **Nguồn & đồng bộ**.

Nếu máy gửi chưa nhận được xác nhận, đợi kết nối trở lại và kiểm tra lịch sử ở cả hai đầu trước khi gửi lại. Hub thử đồng bộ lại và đối chiếu mã yêu cầu để tránh chạy trùng. Bấm gửi lần nữa sẽ tạo yêu cầu mới. Khi chạy trên Oracle, mở **Trung tâm Hybrid → Hoạt động VPS → Xem kết quả** để đọc lại kết quả ngay dưới lượt đã chọn. Nếu mất kết nối, bạn vẫn có thể đổi về **Máy này** hoặc **Tắt tự đẩy** trong giao diện đã mở khóa. Quy trình mới cần kết nối để giữ quyền chạy.

## Mời đồng nghiệp và đăng nhập

1. Trên máy quản trị đã kết nối, bấm biểu tượng người dùng ở góc phải → **Đăng ký quản trị viên**. Nhập email và mật khẩu từ 10 ký tự. Kho hiện có vẫn thuộc bạn. Trước khi đăng ký, máy đã ghép tiếp tục dùng cơ chế xác thực Windows cũ. Hub chưa hỗ trợ đặt lại mật khẩu qua email.
2. Trong **Thành viên công ty**, nhập email đồng nghiệp, chọn **Tải tệp mời**. Gửi riêng tệp `.aimember` qua kênh tin cậy cùng bản `AI-Memory-Hub-Windows.zip`. Email dùng làm định danh. Ai có tệp trước khi người nhận đăng ký có thể nhận lời mời. Vé đăng ký dùng một lần trong 24 giờ. Có thể hủy lời mời và tạo lại nếu chưa đăng ký.
3. Đồng nghiệp cần Windows x64, Node.js 24, Windows OpenSSH Client và kết nối SSH tới VPS. Giải nén ZIP vào thư mục riêng, mở **Open-Hub.vbs**, chọn tệp mời và tự đặt mật khẩu. Mỗi hồ sơ Windows chỉ gắn với một kho. Nếu nhiều người dùng chung PC, dùng tài khoản Windows riêng và đóng Hub ở phiên Windows cũ trước khi mở phiên mới. Trên máy thứ hai của cùng thành viên, chọn lại tệp mời gốc và bấm **Đã đăng ký? Đăng nhập**.
4. Mở **Nguồn & đồng bộ → Kết nối AI → Cài thành phần AI** trên máy mới để tải các thư viện cần cho ZIP, MCP và E5. Trong **Cây kiến thức**, chọn **Tải E5**. Đăng nhập CLI và chọn nguồn riêng trên mỗi máy.
5. Để ngừng quyền VPS, quản trị viên bấm **Khóa → Xác nhận**. Mở khóa yêu cầu đăng nhập lại. Phiên web tối đa 12 giờ. Quyền đồng bộ nền của thiết bị thành viên có hiệu lực 30 ngày và được cấp mới khi đăng nhập. Đăng xuất thành viên dừng đồng bộ của máy đó. Máy ngoại tuyến có thể giữ dữ liệu và phiên cục bộ đến khi kết nối lại. Khóa tài khoản không xóa các tệp hay bản sao đã tải xuống.

**Phạm vi riêng tư.** Hội thoại, ghi chú, cây kiến thức và khóa mã hóa tách theo tài khoản. “Dùng chung mọi dự án” chỉ chia sẻ trong cùng một kho. Mỗi thành viên dùng thuê bao AI của chính họ. Người có quyền vào hồ sơ Windows có thể truy cập các tệp và công cụ cục bộ. Giữ riêng khóa SSH quản trị, thư mục hồ sơ, bản sao và gói `.aimh`. Không dùng gói ghép máy cá nhân để mời đồng nghiệp.

## Hạn mức, phiên bản và token

- Mở **Hạn mức** ở cột phải. Trên màn hình nhỏ bấm biểu tượng sách trước. Số phần trăm biểu thị phần còn lại của tài khoản CLI trên máy, gồm cả sử dụng ngoài Hub. Dùng nút làm mới hoặc để bảng tự kiểm tra khi đang mở. Thời gian đặt lại theo giờ máy.
- Codex dùng [account/rateLimits/read](https://developers.openai.com/codex/app-server/). Antigravity dùng [agy usage](https://antigravity.google/docs/cli/reference/) và có thể trả nhiều nhóm mô hình. Hạn mức Claude & GPT trong Antigravity thuộc dịch vụ đó. Với Claude Code, Hub đọc trạng thái đăng nhập và các sự kiện hạn mức do CLI trả trong lượt chạy. Khi thiếu tỷ lệ sẽ hiện trạng thái chờ hoặc chưa rõ. Có thể đối chiếu với [thông tin hạn mức trong Claude Code](https://code.claude.com/docs/en/statusline).
- **Quản lý CLI** mở phần **Kết nối AI**. Chọn **Tải và cài** hoặc **Cập nhật**, xác nhận phiên bản rồi đợi hoàn tất. Bản riêng của Hub ưu tiên chạy trên máy này. Hub giữ nguyên ứng dụng đã cài trước. Nguồn là npm của OpenAI và Anthropic cùng [trình cập nhật Antigravity](https://antigravity.google/docs/getting-started/). Nút đăng nhập mở quy trình xác thực của nhà cung cấp.
- Bấm tổng token bên dưới câu trả lời hoặc kế hoạch để xem đầu vào, đầu ra và bộ nhớ đệm khi có. Đầu vào có thể gồm hướng dẫn, công cụ và ngữ cảnh. Một quy trình có thể gồm lượt lập kế hoạch và nhiều câu trả lời riêng. Các tổng này không phải hóa đơn hay phần trăm hạn mức. Bản nhập cũ có thể thiếu số liệu.

## Giao việc bằng tên trong chat

Gõ @ rồi chọn gợi ý bằng chuột hoặc phím mũi tên và Enter. Với một tên, câu hỏi kết thúc bằng dấu hỏi và lời chào được trả lời trực tiếp. Ghi rõ “chia việc” để giao quyền lập kế hoạch tối đa bốn bước, ví dụ `@Claude hãy chia việc để viết và kiểm tra trang đăng ký`. Dùng nhiều tên để giữ đúng thứ tự, ví dụ `@Codex đề xuất bố cục @Antigravity phản biện các điểm khó dùng`. Các tên khác gồm @Gemini và @Test. Chỉ cho phép sửa tệp hoặc chạy kiểm thử ở dự án Git tin cậy. Xem lại quyền trước khi duyệt. Nếu chưa muốn gửi dữ liệu cho AI khác, hãy chọn một bước thủ công và bỏ tên @.

## Tìm theo nghĩa và đồng bộ tự động

**Cây kiến thức → Tìm theo nghĩa** kết hợp từ khóa và [multilingual E5 small](https://huggingface.co/intfloat/multilingual-e5-small) với [trọng số ONNX](https://huggingface.co/Xenova/multilingual-e5-small) khoảng 135 MB. Chỉ mục được tạo trên từng máy và lưu mã hóa. Có thể tìm bằng cách diễn đạt khác hoặc bằng ngôn ngữ khác. Kiểm tra nguồn trước khi duyệt ghi chú. Nhánh tự gợi ý có thể sai, bấm **Chuyển nhánh** để chỉnh. Khi chưa có mô hình, Hub dùng từ khóa.

**Đồng bộ desktop thử nghiệm.** Bật từng nguồn, sau đó bật **Đọc cửa sổ** nếu muốn. ChatGPT và Claude Desktop cần ở phía trước, có nội dung ổn định và nhãn người nói đọc được bằng [Windows UI Automation](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/ui-automation-overview). Cửa sổ ẩn, phần chưa tải, ứng dụng thiếu nhãn và một số đoạn hội thoại đang phát có thể bị bỏ sót. Đổi tiêu đề hoặc nhập từ nhiều kênh có thể tạo bản trùng. Tắt tùy chọn để ngừng đọc.

**Nhận ZIP mới từ Downloads** chỉ xét tên tệp phù hợp được tạo sau khi bật. Chủ tài khoản vẫn cần yêu cầu và tải bản xuất từ [ChatGPT](https://help.openai.com/en/articles/7260999-how-do-i-export-my-chatgpt-history-and-data) hoặc [Claude](https://support.claude.com/en/articles/9450526-export-your-claude-data). Có thể đặt ZIP vào **Thư mục nhận**. Hub nhận dạng JSON hội thoại tương thích tối đa 128 MiB sau giải nén, bỏ qua tệp đính kèm và không mở ZIP có mật khẩu. Chú ý nguồn này có thể nhận bản xuất từ nhiều tài khoản cùng dùng thư mục Downloads.

## Một việc đi qua nhiều AI

1. Mở **Open-Hub.vbs** hoặc lối tắt **AI Memory Hub** trên Desktop ở thư mục gốc. Đợi trạng thái **Đã kết nối VPS**. Giao diện dùng địa chỉ `http://127.0.0.1:47830/#work` trên chính máy Windows. Sau khi khởi động lại máy, mở lại tệp này.
2. Chọn tên dự án ở góc trái. Dùng **Cá nhân** cho việc tư vấn. Với mã nguồn, tạo dự án riêng rồi bấm biểu tượng **Cài đặt dự án** cạnh tên dự án và gắn thư mục Git. Tên dự án định phạm vi kiến thức. Đường dẫn thư mục và bí danh tài khoản là thiết lập riêng trên mỗi máy.
3. Nhấn nút số bước dưới ô soạn. Có thể xếp 1–4 bước. Ở bước sau, chọn **Phản biện bước trước** hoặc **Thực hiện tiếp yêu cầu**. Bước phản biện được cung cấp yêu cầu gốc và phần cuối kết quả ngay trước nó.
4. Kiểm tra ngữ cảnh bằng nút **Bộ nhớ** dưới ô soạn. Chỉ gửi dữ liệu bạn muốn chia sẻ với những nhà cung cấp đã chọn. Có thể đính kèm văn bản tối đa 60 KB.
5. Theo dõi câu trả lời và mở **Hoạt động** để xem các sự kiện mà từng CLI công bố. Nếu cần thì dừng lượt trên máy đã bấm gửi. Việc dừng có thể để lại những thay đổi đã ghi trên đĩa.
6. Mở **Bộ nhớ** bên phải, xem nguồn của đề xuất rồi duyệt hoặc bỏ qua. Sửa **Tiến độ** để ghi rõ đã làm gì, điều gì còn vướng và việc tiếp theo. Kéo mép thanh trái hoặc phải để đổi chiều rộng, nhấp đúp vào mép để về mặc định. Hai biểu tượng ở đầu khung chat dùng để thu gọn hoặc mở lại. Trình duyệt nhớ lựa chọn này. Trên màn hình nhỏ dùng hai biểu tượng lịch sử và quyển sách ở đầu trang.

### Hai quy trình gợi ý

- **Tư vấn** · Codex thực hiện, Antigravity phản biện. Thử yêu cầu “Lập kế hoạch chuyển dự án sang laptop khác. Nêu rủi ro mất dữ liệu và kết thúc bằng một dòng Bài học.”
- **Bàn giao tệp** · Chọn repo Git tin cậy có `package.json` và bài kiểm thử Node. Chọn Codex thực hiện, Node Test chạy kiểm thử, rồi Antigravity phản biện kết quả kiểm thử. Bật quyền ghi và đọc lại thư mục lúc xác nhận. Yêu cầu Codex đặt tệp vào `hub-output/`. Hub lấy tối đa 6 tệp phù hợp trong lượt, tên ASCII đơn giản, đuôi png, jpg, jpeg, webp, txt hoặc md, mỗi tệp dưới 4.600.000 byte. Tạo ảnh cần công cụ và quyền tương ứng của AI đang dùng.

**Quyền thực thi** · Hub chỉ bật quyền ghi của Codex ở bước thực hiện đã được duyệt. Kiểm thử dùng `node --test --test-reporter=tap` và có thể thực thi mã của dự án với quyền tài khoản Windows. Chỉ duyệt thư mục tin cậy. Tùy chọn sửa lỗi cho phép tối đa hai vòng sửa và chạy lại. Xem trạng thái từng bước và báo cáo kiểm thử trước khi dùng kết quả. Phản biện AI là đánh giá bằng văn bản.

## Lấy hội thoại tự động

Mở [Nguồn & đồng bộ](http://127.0.0.1:47830/#sources) sau khi mở ứng dụng. Chọn dự án đích ở góc trái trước khi bật nguồn. Nếu muốn tách lịch sử nhiều tài khoản khỏi công việc hiện tại, tạo dự án riêng, ví dụ **Kho hội thoại**. Mỗi nguồn tự động trên một máy có một dự án đích tại một thời điểm.

1. Chọn một nguồn. Trước khi bạn bật, Hub chỉ kiểm tra danh sách tệp phù hợp. Không nguồn nào được bật sẵn.
2. Điền bí danh. Mặc định khi cấu hình mới là **Chỉ phần mới từ khi bật** cho nhật ký hoặc **Chỉ các tệp xuất mới** cho thư mục nhận. Muốn nhập cả dữ liệu cũ, chọn **Lịch sử cũ và tin nhắn mới** hoặc **Tất cả bản xuất trong thư mục nhận** trước khi bật. Chế độ chỉ phần mới bắt đầu tại cuối tệp nhật ký hiện có. Tệp mới xuất hiện được đọc từ đầu. Tiện ích web và đọc cửa sổ có phạm vi riêng.
3. Theo dõi số tệp, số tin được nhập và lần quét gần nhất. **Quét ngay** kiểm tra phần thay đổi. **Tạm dừng** giữ lịch sử đã nhập. **Tiếp tục** đọc tiếp vị trí cũ. Khi bật lại toàn bộ, giữ nguyên dự án và bí danh để đối soát tin trùng. Đổi bí danh hay dự án tạo phạm vi dữ liệu mới.
4. Vào **Máy & sao lưu**, bật **Tự chạy Hub khi đăng nhập Windows** nếu muốn nhận tin ngay cả khi chưa mở giao diện. Nếu không bật, mở Hub sau mỗi lần đăng nhập Windows. Khi mất mạng, dữ liệu đã ghi vào kho trên máy sẽ gửi lại sau khi kết nối.
5. Kiểm tra một cuộc trò chuyện trong từng ứng dụng. Số tệp phát hiện chỉ là số tệp có định dạng được nhận diện. Đối chiếu tin đầu và cuối với ứng dụng gốc trước khi xóa dữ liệu gốc.

### Claude Code, Codex và Antigravity

Bộ đọc kiểm tra định kỳ khoảng 20 giây khi Hub chạy. Claude Code dùng JSONL cấp phiên trong thư mục projects. Codex dùng sessions và archived_sessions. Antigravity dùng transcript văn bản trong brain của các bản CLI, IDE hoặc ứng dụng có xuất tệp tương thích. Hub ưu tiên transcript đầy đủ, bỏ qua nhật ký công cụ, thông điệp hệ thống và suy luận ẩn. Các tệp nhị phân, ảnh gốc, phiên không lưu trên máy hoặc nội dung đã bị ứng dụng cắt có thể thiếu. Máy dùng chung thư mục nhiều tài khoản không thể tự tách danh tính chính xác bằng bí danh.

**Giao việc qua Claude** · Vào **Nguồn & đồng bộ → Kết nối AI**, chọn **Đăng nhập Claude** và xác nhận trong trình duyệt. Với thư mục repo tin cậy đã được gắn trong **Cài đặt dự án**, chọn **Cài MCP và hook đã chọn**. Mở lại dự án và duyệt cấu hình trong ứng dụng. Việc này cập nhật .mcp.json và các tệp cấu hình hook cục bộ nếu đã chọn. Khi bật hook, chỉ nhận khi nguồn cũng bật chế độ toàn bộ lịch sử trong cùng dự án. Bộ đọc tự động vẫn chạy độc lập với hook.

Thử nhờ Claude dùng get_context và delegate_task giao cho Codex soát quy trình sao lưu. Mở liên kết chờ duyệt, chọn bước và gửi. Yêu cầu Claude đọc lại kết quả bằng get_task_status hoặc get_artifact. Công cụ propose_knowledge chỉ tạo đề xuất.

**Gemini API** · Trong **Kết nối AI**, có thể lưu khóa và tên mô hình để gọi Gemini trong quy trình. Khóa nhập ở đây được mã hóa cục bộ. Việc lưu khóa chưa xác minh quyền mô hình hay hạn mức. Phí API và quyền Gemini Web tách biệt.

### ChatGPT, Claude và Gemini trên web

1. Bật nguồn trong Hub. Vào **Tiện ích trình duyệt**, chọn Edge hoặc Chrome và nhấn **Đăng ký và mở thư mục**.
2. Trong trình duyệt, mở edge://extensions hoặc chrome://extensions, bật chế độ nhà phát triển, chọn **Load unpacked** và chọn thư mục extension mà Hub vừa mở. Tiện ích đã có ID cố định. Nếu từng nạp bản cũ, gỡ bản cũ rồi nạp thư mục hiện tại.
3. Tại chatgpt.com, claude.ai hoặc gemini.google.com, mở tiện ích và kiểm tra tên dự án, bí danh. Chọn **Tự lưu trên trang này** và cấp quyền. Tải lại các tab đã mở từ trước. Có thể chọn chỉ lưu phiên hiện tại, hoặc bôi đen một đoạn và chuyển sang bản nháp trong Hub.
4. Mỗi trang và hồ sơ trình duyệt cấp quyền riêng. Dùng hồ sơ trình duyệt khác nhau để tách các tài khoản. Khi chuyển tài khoản trong cùng hồ sơ, dừng lưu rồi chọn lại bí danh. Dấu ✓ báo đã nhận, dấu ! báo lỗi. Giữ Hub chạy và đợi xác nhận trước khi đóng trang.

Tiện ích lưu các tin đang hiển thị trong cuộc trò chuyện bạn mở, có thể gồm tin cũ. Những đoạn chưa được trang tải, tin đang phát dở, tab chưa mở và lịch sử riêng của ứng dụng desktop cần đối soát qua bản xuất. Mỗi tin web trong một lần truyền giới hạn khoảng 350 nghìn ký tự JSON. Thay đổi giao diện của nhà cung cấp có thể ảnh hưởng bộ đọc.

### Bản xuất desktop và lịch sử cũ

Vào nguồn tương ứng, nhấn **Thư mục nhận**, đặt tệp JSON hoặc JSONL đã giải nén tối đa 12 MB mỗi tệp vào đó. Chọn nhập tất cả tệp hay chỉ các tệp mới. Hub theo dõi tự động khi nguồn đang bật. Các tệp gốc trong thư mục nhận là bản xuất do bạn cung cấp và không tự được mã hóa hoặc xóa. Nếu cần xem trước, dùng **Nhập hội thoại** thay cho thư mục nhận. Chia tệp lớn theo từng hội thoại và giữ nguyên mã nguồn. Dữ liệu web và bản xuất được đối chiếu khi cùng mã hội thoại, dự án, nguồn, bí danh và văn bản. Khác mã hoặc khác bản văn có thể tạo mục riêng.

## Cây kiến thức

Mở [Cây kiến thức](http://127.0.0.1:47830/#tree) trong dự án đang dùng. Chọn nhánh để thu gọn, chọn một hội thoại để xem trích đoạn và ghi chú. Có thể tìm tiếng Việt không dấu, lọc mục chờ duyệt hoặc lọc ghi chú đang chia sẻ.

- Hub dùng nhóm từ khóa cục bộ để xếp chủ đề. **Chuyển nhánh** cho phép nhập đường dẫn như **Kỹ thuật / Giao diện / Di động** với tối đa 5 cấp. Nhánh thủ công giữ nguyên khi có tin mới cho đến khi chọn **Xếp tự động**.
- Đề xuất được rút ra từ nhãn và các cách diễn đạt như “Mình thích…”, “Đã quyết định…” hoặc “Cần tránh…”. Hãy xem nguồn và duyệt. Với nội dung chưa được nhận diện, mở tin gốc và đánh dấu để tự lưu.
- Ghi chú được duyệt mặc định nằm trong dự án. **Dùng chung mọi dự án** cần xác nhận thêm. **Chỉ dự án này** thu hồi chia sẻ, **Ngừng dùng** loại ghi chú khỏi bộ nhớ tự động. Thu hồi có hiệu lực trên máy khác khi đã đồng bộ. Lịch sử đã gửi tới AI không thể tự thu hồi.
- Việc tạm dừng nguồn không xóa nhánh hay vô hiệu hóa kiến thức đã duyệt. Xóa cuộc trò chuyện sẽ xóa cả ghi chú gắn với nó sau khi đồng bộ.

## Bộ nhớ và đồng bộ

Hub xếp hạng văn bản cục bộ bằng từ khóa, cụm từ, độ tương đồng của vectơ từ và các nhóm từ đồng nghĩa. Ngữ cảnh tự động gồm tối đa 6 ghi chú phù hợp đã duyệt, thêm tối đa 4 quy tắc gần nhất, tiến độ và trích đoạn tối đa 8 tin gần nhất của việc hiện tại. Ghi chú do bạn tạo được chấp nhận ngay. Các dòng có nhãn như **Bài học**, **Quyết định**, **Quy tắc** hay **Cần tránh** kèm dấu hai chấm có thể thành đề xuất. Phản hồi hữu ích ảnh hưởng thứ tự truy xuất.

- Mở **Đồng bộ & sao lưu** ở góc dưới. Phân biệt số phiên từ hook đang chờ nhập và số mục trong kho Windows đang chờ gửi. Nếu phiên chờ nhập không giảm, kiểm tra cấu hình, định dạng và quyền nhận của dự án. Hàng chờ tự thử lại mỗi 45 giây.
- Khi mất mạng, dữ liệu đã ghi vẫn ở Windows. Mở lại kết nối để đồng bộ. Việc chạy quy trình mới cần VPS cấp quyền giữ việc. Nếu bị gián đoạn, kiểm tra các máy cũ trước khi đối soát. Máy khác có thể cần đợi 15 phút. Kiểm tra các tệp đã tạo trước khi chạy lại.
- Khi đổi máy, đồng bộ mã nguồn riêng bằng Git và gắn lại đúng thư mục. Nếu phiên bản nguồn khác tiến độ đã ghi, Hub chặn thao tác ghi và kiểm thử của việc cũ. Kiểm tra khác biệt trước khi tiếp tục. Hub đồng bộ các tệp đã ghi trong hội thoại, không sao chép toàn bộ repo.

## Ghép bằng gói .aimh khi đã có khóa SSH riêng

Với máy cá nhân đã đăng ký tài khoản, ưu tiên tệp .aimember theo mục **Dùng nhiều máy của cùng một người** ở trên.

1. Trên máy cũ, đợi quét xong và hết hàng chờ gửi. Vào **Nguồn & đồng bộ → Máy & sao lưu**, nhập hai lần mật khẩu riêng dài ít nhất 10 ký tự và chọn **Tải gói ghép máy**.
2. Bảo quản tệp .aimh và mật khẩu ở hai nơi an toàn khác nhau. Gói chứa khóa kho, thông tin VPS, dấu nhận diện máy chủ và khóa dịch vụ. Cần có khóa SSH được cấp quyền riêng trên máy mới.
3. Máy mới cần Node.js 24 và OpenSSH. Giải nén AI-Memory-Hub-Windows.zip vào thư mục cố định và mở **Open-Hub.vbs**. Trong cửa sổ ghép máy, chọn gói .aimh, điền mật khẩu rồi bấm **Chọn tệp khóa SSH**. Nhấn **Ghép và mở Hub**.
4. Trong **Kết nối AI**, dùng **Cài thành phần AI** nếu có để tải Claude Code và thư viện MCP. Cài các ứng dụng, CLI khác và Git nếu cần. Gắn lại thư mục dự án trên máy mới. Kiểm tra một hội thoại, một tệp và một ghi chú đồng bộ về máy cũ trước khi bỏ máy cũ.

## Sao lưu và phục hồi

- Hồ sơ Windows nằm ở `%LOCALAPPDATA%\AI-Memory-Hub`. Giữ bí mật toàn bộ thư mục này, đặc biệt là `vault.key`, `start.html` và các tệp xác thực. Người có quyền đọc hồ sơ có thể giải mã dữ liệu. Mất tất cả khóa kho và gói ghép máy có thể khiến lịch sử trên VPS hết khả năng phục hồi.
- Windows và VPS mỗi bên giữ tối đa 30 bản SQLite theo ngày UTC có hoạt động đồng bộ. Bấm **Sao lưu ngay** để cập nhật bản Windows của ngày hiện tại. Nên cất riêng một bản sao và gói ghép máy được bảo vệ ở thiết bị khác. Xóa hội thoại lan đến các máy trong lần đồng bộ tiếp theo. Bản sao cũ, tệp đã tải và dữ liệu tại nhà cung cấp có vòng đời riêng.
- Để kiểm tra bản sao Windows, dùng lệnh dưới đây trong repo. Lệnh tạo thư mục mới `recovery-*` bên trong hồ sơ, có chứa bản sao khóa kho. Nó kiểm tra SQLite, áp dụng các dấu xóa còn có ở kho hiện tại và đặt lại vị trí đọc sự kiện. Giữ thư mục này riêng tư.

```powershell
$base = Join-Path $env:LOCALAPPDATA 'AI-Memory-Hub'
$copy = Get-ChildItem "$base\backups" -Filter '*.sqlite' | Sort-Object Name -Descending | Select-Object -First 1
node agent/recover.mjs $copy.FullName
```

- Dịch vụ VPS là `memory-hub-m0`. Cơ sở dữ liệu và bản sao đặt ở `/var/lib/memory-hub-m0`. Công cụ trong mã nguồn `node ops/restore-relay.mjs <snapshot> <events.db-hiện-tại> <tệp-đích-mới>` dùng để chuẩn bị bản phục hồi riêng, giữ các dấu xóa của dữ liệu hiện tại. Cần cả cơ sở dữ liệu hiện tại đọc được để đối soát. Thử trong môi trường biệt lập, xác minh các thay đổi sau ngày sao lưu và rà lại vị trí đồng bộ từng máy trước khi thay cơ sở dữ liệu đang dùng. Hai công cụ phục hồi đều không tự thay dữ liệu thật.

