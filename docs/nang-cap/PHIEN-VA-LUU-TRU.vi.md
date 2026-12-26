# Phiên làm việc, bộ nhớ và dọn dẹp: đánh giá và kế hoạch

Ngày 25/12/2026, cập nhật 26/12/2026. Cả 5 chặng đã làm xong, xem mục 8 về những chỗ làm khác bản nghiên cứu. Các mục 1 và 2 tả tình trạng trước khi làm. Số liệu đo trên một máy đang dùng, chỉ đo dung lượng và số tệp, không đọc nội dung. Phần "đọc trong mã" là hành vi của bản đang phát hành. Chặng 2 đã thử với Codex và Antigravity thật. Claude chỉ thử bằng chương trình giả.

## 1. Kết luận

1. Nền đã đúng: bộ nhớ của Hub là nguồn chính, AI nào cũng nhận được, và VPS chỉ giữ bộ nhớ dùng chung.
2. Phiên AI gần như luôn mở mới. Dự án lớn vì thế tốn hạn mức để đọc lại, và AI quên chi tiết giữa các tin.
3. Dữ liệu trên máy chưa có chỗ tập trung, chưa có lịch dọn và chưa có màn hình cho biết cái gì đang chiếm chỗ.
4. VPS đang gọn, nhưng sẽ đầy rác nếu Hub tiếp tục ghi các phiên chat chạy tự động.

## 2. Hiện trạng

### Phiên và ngữ cảnh

| AI trong Hub | Đang làm | Hệ quả |
|---|---|---|
| Codex | Một phiên cho mỗi cuộc trò chuyện, chỉ nằm trong RAM. Giữ 10 phút sau câu trả lời, tối đa 3 phiên, mỗi phiên tối đa 2 giờ | Nghỉ quá 10 phút hoặc tắt Hub là mất phiên |
| Claude, Antigravity | Mỗi lượt mở một phiên mới | Đọc lại dự án từ đầu ở mỗi lượt |

Phiên Codex còn bị bỏ khi tệp dự án đổi, khi bật công cụ, web, Git, SQL, khi gửi ảnh hoặc chạy việc dài. Đó lại chính là các trường hợp của dự án lớn.

Bù lại, mỗi phiên mới được Hub đưa: quy tắc, các lượt gần nhất (khoảng 12.000 đến 24.000 ký tự), ghi nhớ liên quan, đoạn tài liệu liên quan và tệp chứa toàn bộ cuộc trò chuyện. AI không mất trí nhớ hẳn, nhưng mất phần đã đọc và đã suy luận.

Cửa sổ toàn quyền có phiên riêng của AI. Hub không ghi lại nội dung làm trong cửa sổ đó, nên việc làm ở đây **không vào bộ nhớ chung**.

### Dữ liệu trên máy

| Nơi | Dung lượng | Ghi chú |
|---|---|---|
| Dữ liệu của Hub | khoảng 0,3 GB | Mỗi tài khoản AI có một thư mục riêng, tên là mã nên khó nhận ra. Chỗ lưu cố định trên ổ C |
| Codex của Windows | 23 GB | Có 6,9 GB bản làm việc cũ hơn 30 ngày |
| Claude của Windows | 21 GB | Phần lớn là dữ liệu của agent phụ và kết quả công cụ |
| Antigravity của Windows | 9 GB | Có 4,8 GB cũ hơn 30 ngày |
| Tệp thử nghiệm của Hub trong thư mục tạm | khoảng 14 GB | Do các bài kiểm thử để lại, không phải do Hub khi dùng bình thường |

Những chỗ Hub chưa dọn:

- Phiên của Claude và Antigravity trong thư mục tài khoản của Hub: được ghi ra đĩa nhưng Hub không bao giờ mở lại.
- Bản sao dự án dùng cho bản nháp và mốc hoàn tác: còn lại sau khi bỏ dự án.
- Kết quả lượt chạy, bản nháp, mốc hoàn tác: nút **Xóa sạch** hiện không xóa. Đây là lỗi cần sửa.

### Bộ nhớ trên VPS

- Chỉ nhận ghi nhớ, tóm tắt, tài liệu, danh sách dự án và dấu xóa. Hội thoại và mã nguồn ở lại máy.
- Mỗi cuộc trò chuyện chỉ giữ bản tóm tắt mới nhất, tìm được theo từ và theo ý nghĩa.
- Một chương trình tự động gọi Antigravity khoảng 50 lần mỗi giờ. Hub ghi mỗi lần thành một cuộc trò chuyện và gửi một tóm tắt lên VPS.
- Dấu xóa giữ mãi. Hiện chỉ khoảng 0,6 MB, nhưng chỉ có tăng.

## 3. Nên dùng lại phiên hay mở phiên mới

Không chọn hẳn một bên. Phiên AI nên được coi là **bộ đệm**, còn **thẻ việc** trong bộ nhớ chung là nguồn chính.

| Tình huống | Cách làm |
|---|---|
| Nhắn tiếp trong cùng cuộc trò chuyện, cùng tài khoản | Dùng lại phiên, kể cả sau khi tắt Hub |
| Tệp dự án đã đổi | Vẫn dùng lại, báo cho AI tệp nào đã đổi |
| Cuộc trò chuyện mới | Phiên mới |
| Đổi tài khoản, đổi AI, đổi máy | Phiên mới, bắt đầu từ thẻ việc |
| Xong một bước của việc dài | Phiên mới cho bước sau, bắt đầu từ thẻ việc |
| Phiên đã dùng khoảng hai phần ba sức chứa, hoặc sửa hỏng hai lần liền | Ghi thẻ việc rồi mở phiên mới |
| Quy tắc bị gỡ, hoặc ghi nhớ bị xóa | Phiên mới, để AI không làm theo điều đã bỏ |

Dùng lại mãi một phiên cũng không tốt: mỗi lượt phải gửi lại phần đã có, tốn hạn mức và AI dễ lẫn. Anthropic cũng cho biết việc nén ngữ cảnh một mình chưa đủ cho việc dài. Họ dùng tệp tiến độ, danh sách việc và lịch sử Git để phiên mới nối tiếp được [1].

**Thẻ việc** của mỗi cuộc trò chuyện gồm: mục tiêu, điều đã chốt, việc đã xong, việc còn lại, tệp liên quan, cách kiểm tra, lần kiểm tra gần nhất. AI phụ trách cập nhật sau mỗi lượt. Thẻ này lên VPS thay cho tóm tắt hiện nay, nên máy khác hoặc AI khác làm tiếp được.

Khả năng của từng AI theo tài liệu:

| AI | Nối lại phiên | Dọn | Đổi chỗ lưu |
|---|---|---|---|
| Codex | Có, theo mã phiên [2] | Có lệnh xóa từng phiên [2]. Không thấy mục tự dọn phiên cũ | Có, `CODEX_HOME` [3] |
| Claude | Có, theo mã phiên [4] | Tự xóa sau 30 ngày. Phiên của ứng dụng Claude trên máy tính thì giữ mãi nếu chưa đặt hạn [5] | Có, `CLAUDE_CONFIG_DIR` [6] |
| Antigravity | Có, theo mã [7]. Tài liệu không nói rõ có dùng được khi Hub gọi tự động không, cần thử | Có lệnh dọn theo tuổi và số lượng [7] | Không thấy tùy chọn. Hub vẫn tách được bằng thư mục riêng cho mỗi tài khoản, như hiện nay |

## 4. Chỗ lưu tập trung

Chủ máy chọn ổ đĩa một lần. Tên thư mục đọc được bằng mắt:

```text
Dữ liệu Hub/
  Tài khoản AI/   Codex - tên tài khoản / Claude - tên / Antigravity - tên
                  (đăng nhập và phiên của riêng tài khoản đó)
  Dự án/          tên dự án / phiên, bản nháp, mốc hoàn tác, kết quả
  Bộ nhớ/         bộ nhớ chung, tài liệu, bộ tìm theo ý nghĩa, bản sao lưu
  Tạm/            xóa được bất cứ lúc nào khi không có AI chạy
```

- Hub chuyển dữ liệu khi không có AI nào làm việc: chép, kiểm tra đủ, đổi chỗ, rồi mới hỏi xóa bản cũ. Có thể phải đăng nhập lại tài khoản nào không chấp nhận đổi chỗ.
- Mã nguồn vẫn nằm trong thư mục dự án của chủ máy.
- Hub **không tự chuyển** dữ liệu của Codex, Claude, Antigravity cài riêng trên Windows, vì các ứng dụng đó đang dùng. Hub chỉ cho xem dung lượng và dọn khi chủ máy đồng ý, bằng lệnh của chính hãng nếu có.

## 5. Quy tắc dọn

| Loại | Giữ | Cách dọn |
|---|---|---|
| Thư mục tạm của lượt chạy | Đến khi xong lượt | Tự động, và dọn lại khi mở Hub |
| Phiên AI của Hub | 30 ngày sau lần dùng cuối, hoặc theo cuộc trò chuyện | Tự động |
| Bản sao dự án | 14 ngày không dùng | Tự động, tạo lại được |
| Bản nháp chưa lưu | Đến khi chủ máy quyết định | Không tự xóa |
| Mốc hoàn tác | 5 lần gần nhất, như hiện nay | Tự động |
| Ghi nhớ, tài liệu, thẻ việc | Lâu dài | Chỉ chủ dự án xóa |
| Dấu xóa | Đến khi mọi máy đã nhận | Tự động gộp. Máy vắng quá lâu phải tải lại bộ nhớ từ VPS |

Trang **Dung lượng** trong Cài đặt cho biết từng loại chiếm bao nhiêu, thuộc dự án và tài khoản nào, có nút dọn từng phần và cho xem trước những gì sẽ mất.

Các phiên do chương trình khác tự gọi AI (nhận theo nhãn mà từng AI ghi lại, không đoán theo câu chữ) và phiên ở thư mục không thuộc dự án nào: mặc định không ghi. Chủ máy bật lại được.

## 6. Truy vết

Mỗi lượt có một dòng nối đủ: cuộc trò chuyện, máy, tài khoản AI, model, mã phiên, tệp đã đổi, kết quả kiểm tra, mã commit nếu có, và thư mục trên máy. Dòng này nằm trên máy. VPS chỉ giữ phần tóm tắt. Bấm vào một tệp hoặc một ghi nhớ sẽ thấy nó đến từ lượt nào.

## 7. Thứ tự làm

| Chặng | Nội dung | Đạt khi |
|---|---|---|
| 1. Hết rác | Bỏ qua phiên tự động và phiên ngoài dự án. **Xóa sạch** xóa cả kết quả, bản nháp, mốc và bản sao. Kiểm thử tự dọn thư mục của mình. Trang Dung lượng | 500 phiên tự động giả không tạo dòng nào trên VPS. Xóa sạch không còn tệp hội thoại nào. Chạy hết kiểm thử không để lại thư mục |
| 2. Nối lại phiên | Codex, Claude, Antigravity dùng lại phiên theo bảng ở mục 3, có hạn dọn | Tắt rồi mở Hub, nhắn tiếp vẫn đúng phiên. Tệp đổi vẫn giữ phiên. Gỡ quy tắc thì phiên mới |
| 3. Thẻ việc | Thẻ việc, tự sang phiên mới khi gần đầy, ghi lại việc trong cửa sổ toàn quyền | Việc giả 30 bước qua nhiều phiên, đổi tài khoản và máy giữa chừng, không làm lại bước đã xong |
| 4. Một chỗ lưu | Chọn ổ đĩa, tên thư mục dễ đọc, chuyển dữ liệu cũ | Mất điện giữa lúc chuyển không mất dữ liệu |
| 5. VPS và truy vết | Gộp dấu xóa, dòng truy vết cho từng lượt | Máy vắng lâu quay lại không làm sống lại dữ liệu đã xóa |

Chặng 2 cần chủ dự án cho phép gửi vài tin thử với AI thật, vì cách nối lại phiên chỉ xác nhận chắc chắn được bằng chương trình thật.

## 8. Đã làm khác với bản nghiên cứu

- **Xong một bước thì mở phiên mới** chỉ áp dụng khi phiên đã dùng từ một phần tư sức chứa. Phiên còn ngắn thì dùng tiếp, vì mở mới lúc đó chỉ tốn thêm hạn mức.
- **Thư mục trong `Dự án`** mang mã, không mang tên dự án, vì tệp ở đó được mã hóa và tên dự án cũng là điều riêng tư. Thư mục của từng thành viên và từng nhóm dữ liệu thì có tên đọc được.
- **Tên thư mục là tiếng Anh không dấu:** `App`, `Data/<email>/{Accounts, Work, Memory, Temp}`, `Data/Search` và `Projects`. Bản đầu dùng tiếng Việt, và `tar.exe` của Windows không mở được đường dẫn có dấu, nên Hub nằm trong `Dữ liệu` không tự cập nhật được. Hub cũ tự đổi tên khi rảnh, sau khi bản mới đã chạy ổn. Mỗi thư mục được tìm theo cả hai tên, nên dừng giữa chừng không mất gì.
- **`Projects` là mã nguồn của chủ dự án.** Hub không dọn và không xóa thư mục này, kể cả khi Hub chuyển đi nơi khác.
- **Dấu xóa** cũ hơn 30 ngày được VPS gộp lại còn 16 byte mỗi cuộc trò chuyện. Máy vắng lâu nhận tất cả một lần khi quay lại, nên không phải tải lại cả bộ nhớ.
- **Dòng truy vết** nằm trong sổ của máy đã làm. Máy khác thấy ghi nhớ đến từ máy nào, muốn xem lượt gốc thì mở Hub trên máy đó.
- Lượt làm trước bản này không có mã phiên, commit và thư mục trong phần truy vết.

## Nguồn

1. [Anthropic, Effective harnesses for long-running agents](https://anthropic.com/engineering/effective-harnesses-for-long-running-agents) và [Harness design for long-running apps](https://anthropic.com/engineering/harness-design-long-running-apps)
2. [Codex App Server](https://developers.openai.com/codex/app-server)
3. [Codex, biến môi trường](https://developers.openai.com/codex/environment-variables) và [bảng cấu hình](https://developers.openai.com/codex/config-reference)
4. [Claude Code, lệnh](https://code.claude.com/docs/en/cli-reference)
5. [Claude Code, bảng cài đặt](https://code.claude.com/docs/en/settings-reference)
6. [Claude Code, biến môi trường](https://code.claude.com/docs/en/env-vars)
7. [Antigravity, cuộc trò chuyện](https://antigravity.google/docs/cli/conversations.md) và [lệnh](https://antigravity.google/docs/cli-reference?app=cli)
