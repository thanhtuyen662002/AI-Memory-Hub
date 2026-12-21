# AI Memory Hub

Đặc tả triển khai v1.0 · Một chủ sở hữu · Nhiều máy Windows · Oracle VPS 4 OCPU, 24 GB RAM, 200 GB đĩa

> **Quyết định kiến trúc.** Dùng một luồng công việc chung trên VPS. Mỗi máy Windows chạy một ứng dụng nền để kết nối những CLI đã đăng nhập. Giữ hai lối làm việc song song qua màn hình Hub và qua ứng dụng gốc. Mọi thông tin được lưu phải truy ngược được về nguồn.

## 01 · Trải nghiệm cần đạt

Người dùng có thể bắt đầu từ tab Code trong Claude Desktop hoặc từ phòng làm việc trên Hub. Mỗi việc có một mã cố định. Đổi tài khoản, máy hoặc AI tạo một phiên thực thi mới khi cần, vẫn giữ nguyên mã việc, lịch sử và các quyết định đã chốt.

### Ví dụ xuyên suốt

Người dùng yêu cầu tạo ảnh cho màn hình đăng nhập, tích hợp vào ứng dụng và kiểm thử. Tên tệp và kết quả dưới đây chỉ là ví dụ thiết kế.

| Bước | Ai thực hiện | Thứ được chuyển sang bước sau |
|---|---|---|
| 1. Tư vấn | Gemini qua API, hoặc nhận câu trả lời đã chọn từ Gemini Web | Yêu cầu, ràng buộc, tiêu chí nghiệm thu, bản mô tả ảnh |
| 2. Lập kế hoạch | Claude Code | Danh sách bước, tệp được phép sửa, yêu cầu tạo ảnh cho Codex |
| 3. Tạo ảnh | Codex nếu tài khoản và phiên có công cụ ảnh | Tệp ảnh có mã định danh, kích thước, dấu kiểm tra nội dung và bản xem trước |
| 4. Tích hợp | Claude Code nhận tệp đã kiểm tra | Bản thay đổi, mã phiên bản nguồn, lệnh kiểm thử đã đăng ký |
| 5. Kiểm tra | Antigravity đề xuất và phân tích, Windows chạy bộ kiểm thử | Báo cáo gắn đúng phiên bản, log, ảnh màn hình nếu có |
| 6. Kết luận | Hub tổng hợp kết quả và xin duyệt khi cần | Tiến độ, việc còn lại, quyết định của người dùng, bài học có nguồn |

Nếu ảnh chưa tạo được, dừng riêng nhánh phụ thuộc vào ảnh. Nếu kiểm thử thất bại, giao kết quả về Claude sửa rồi chạy lại tối đa hai vòng. Sau đó chuyển sang chờ người dùng. Mục tiêu là loại bỏ việc sao chép prompt giữa ứng dụng và vẫn nhìn thấy từng bước.

### Một màn hình chung

- **Trái** hiển thị dự án, việc đang mở, thiết bị trực tuyến, tài khoản bí danh và điểm đồng bộ cuối của từng nguồn.
- **Giữa** hiển thị hội thoại, nút chọn AI hoặc quy trình, tệp, so sánh thay đổi, nhánh hội thoại và lựa chọn tiếp tục trên máy khác.
- **Phải** hiện dòng thời gian trực tiếp theo từng AI. Có thể mở yêu cầu đã gửi, công cụ được gọi, đầu ra đã lọc, lỗi, thời lượng, số token nếu có và các yêu cầu cấp quyền.
- **Dưới** có các thẻ Ngữ cảnh đã gửi, Tiến độ, Kiến thức và Đồng bộ. Người dùng có thể sửa thông tin, ghim quyết định, xem nguồn, tạm dừng thu thập hoặc xóa dữ liệu.
- Cho phép dừng một lượt, chạy lại từ một bước, đổi tài khoản thủ công, chọn máy và duyệt kết quả. Hiện rõ hành động nào đã xảy ra trước khi dừng. Không hứa hoàn tác tác động bên ngoài.

## 02 · Kiến trúc đã chọn

```text
Trình duyệt trên máy A hoặc B
        │ HTTPS + SSE qua mạng riêng
        ▼
Oracle VPS ── Hub API + giao diện web + bộ điều phối
        │          │
        │          ├── PostgreSQL + pgvector + hàng đợi công việc
        │          ├── Kho tệp riêng theo dấu kiểm tra nội dung
        │          └── Tiến trình tổng hợp và lập chỉ mục
        │
        ├── WSS do máy A kết nối lên ◄── Windows A
        └── WSS do máy B kết nối lên ◄── Windows B
                                           │
                              Ứng dụng nền + SQLite
                                ├── CLI và API đã cấp phép
                                ├── Hooks + nhập lịch sử
                                └── MCP cục bộ cho ứng dụng hỗ trợ
```

### Phân công và công nghệ

| Thành phần | Công nghệ chốt cho bản đầu | Trách nhiệm |
|---|---|---|
| Hub | TypeScript, Node.js LTS, Fastify, React/Vite | Một dịch vụ phục vụ web, API, lịch sử, điều phối và sự kiện |
| Bộ xử lý nền | Cùng mã nguồn với Hub, tiến trình riêng | Trích xuất kiến thức, chỉ mục, đối soát nhập liệu, lập lịch |
| Dữ liệu | PostgreSQL + pgvector, hệ thống tệp trên volume riêng | Lịch sử, quan hệ, tìm kiếm, hàng đợi, ảnh và báo cáo |
| Windows | TypeScript/Node.js đóng gói, SQLite, chạy trong phiên người dùng | Gọi CLI, nhận hooks, kiểm tra quyền, xếp hàng khi mất mạng |
| Kết nối | Mạng riêng Tailscale, HTTPS, WSS, SSE | Máy Windows chủ động kết nối ra. Trình duyệt nhận cập nhật một chiều và gửi lệnh qua HTTPS |
| Triển khai | Docker Compose trên Linux, reverse proxy Caddy | Kiểm tra hệ điều hành, kiến trúc CPU và khả năng chạy image trước khi cài |

Dùng một kho mã nguồn. Tách thành `apps/hub`, `apps/worker`, `apps/windows`, `apps/web`, `packages/contracts`, `packages/adapters`, `db/migrations` và `tests/fixtures`. Không cần cụm dịch vụ phân tán. Hàng đợi dùng giao dịch PostgreSQL với `FOR UPDATE SKIP LOCKED` và thời hạn giữ việc. Chưa cần Redis hoặc cơ sở dữ liệu đồ thị riêng.

### Ranh giới chạy việc

VPS chỉ gửi yêu cầu có kiểu dữ liệu, mã dự án, mã việc và quyền đã phê duyệt. Windows ánh xạ dự án sang thư mục cục bộ, chọn chương trình đã đăng ký và kiểm tra lại quyền. Không nhận chuỗi lệnh shell tùy ý từ VPS. MCP cục bộ giao tiếp qua stdio. Nếu cần connector từ hạ tầng đám mây của nhà cung cấp, tách cổng HTTPS có OAuth, giới hạn theo dự án và chỉ đọc ban đầu. Mạng riêng trên laptop không đủ cho connector chạy từ đám mây.

Khi mọi máy Windows đều tắt, lịch sử và tìm kiếm trên VPS vẫn hoạt động. Việc cần CLI hiện “Chờ máy phù hợp”. Người dùng có thể chọn máy khác đã có cùng dự án và đủ quyền. Không tự động chuyển sang dịch vụ tính phí.

## 03 · Từng nguồn dữ liệu

| Nguồn | Cách làm trong Hub | Khi làm trực tiếp ở ứng dụng gốc |
|---|---|---|
| Claude Desktop, tab Code cục bộ | Mở việc qua MCP cục bộ hoặc liên kết bằng hook | Dùng hooks Claude Code và đường dẫn bản ghi nếu có. Đối soát theo phiên và nhánh |
| Claude Desktop, tab Chat | Đưa nội dung đã chọn vào Hub, truy vấn bộ nhớ qua connector nếu có | Nhập bản xuất chính thức theo tài khoản. Đánh dấu mốc nhập gần nhất |
| Claude Code CLI | `claude -p --output-format stream-json --verbose --include-partial-messages` | `SessionStart`, `UserPromptSubmit`, `Stop` và `transcript_path` khi có. Bổ sung khi mở lại nếu ứng dụng thoát đột ngột |
| Codex | Bắt đầu với `codex exec --json`. Chuyển sang `codex app-server` qua stdio khi cần duyệt và tương tác hai chiều | Kiểm tra hooks, đường dẫn bản ghi có thể trống và định dạng có thể đổi. Ưu tiên giao diện lịch sử được hỗ trợ khi có |
| ChatGPT Desktop | Có thể dùng OpenAI API trong Hub nếu chọn và cấp ngân sách | Nhập bản xuất ChatGPT theo tài khoản được hỗ trợ. Tách các nhánh khi sửa hoặc tạo lại câu trả lời |
| Gemini Web | Chọn gửi câu trả lời qua tiện ích trình duyệt hoặc dùng Gemini API để tư vấn trực tiếp | Google Takeout, gồm My Activity → Gemini Apps. Tiện ích tùy chọn chỉ thu nội dung hiển thị tại trang được cho phép |
| Antigravity | `agy -p "<yêu cầu>" --output-format stream-json`. Đọc riêng stdout và stderr | Kiểm tra phiên bản ứng dụng và CLI trước khi bật hooks, chỉ đọc `transcriptPath` do hook cung cấp và thuộc vùng đã cấp quyền |

**Giới hạn phải hiển thị.** Hub tự lưu nội dung người dùng, phản hồi và sự kiện mà các tích hợp chuyển tới. Ứng dụng gốc có thể thiếu tin, tệp, nhánh, công cụ hoặc lượt đã xóa. Không coi MCP như nguồn phát lịch sử. Không thu trạng thái suy luận ẩn. Không giả định API dùng cùng lịch sử, hạn mức hay quyền với gói thuê bao ứng dụng.

### Khảo sát máy Windows hiện tại

- Đã đọc trợ giúp của `codex-cli 0.179.0-alpha.5.1` và `agy 1.1.12`. Cả hai có đầu ra sự kiện. Chưa chạy yêu cầu AI, tạo ảnh hoặc kiểm thử thực tế.
- Chưa tìm thấy lệnh `claude` trên PATH trong môi trường kiểm tra. Kiểm tra riêng tab Code trên Desktop và CLI cài độc lập. Không kết luận thiếu Claude Desktop.
- Phiên bản Antigravity đang có khác phiên bản nêu ở một số mục tài liệu hooks. Giai đoạn đầu ưu tiên luồng `stream-json` và thử bằng dữ liệu mẫu. Không tự nâng cấp ứng dụng.
- Mỗi lần khởi động, công bố khả năng theo máy, phiên bản và bí danh tài khoản gồm đọc lịch sử, phát sự kiện, tạo ảnh, tiếp tục phiên, duyệt tương tác và kiểm thử. Khả năng chưa thử hiện “Chưa xác minh”.

## 04 · Điều phối và giao việc giữa AI

### Hai cửa vào cùng một công việc

1. **Từ Claude Code trong Desktop.** Hook mở phiên tra dự án theo thư mục đã đăng ký. Claude dùng MCP `get_context`, `delegate_task`, `get_task_status` và `get_artifact`. Lệnh giao việc trả ngay mã lượt và liên kết xem trực tiếp. Nếu ứng dụng không hỗ trợ nhận thông báo chủ động, Claude đọc lại kết quả khi tiếp tục lượt hoặc người dùng tiếp tục trên Hub.
2. **Từ Hub.** Người dùng nhập yêu cầu một lần, chọn quy trình hoặc chỉ định AI. Hub tự truyền kết quả đã kiểm tra sang bước phụ thuộc. Từ Gemini Web có thể chọn “Chuyển cho Claude” trong tiện ích tùy chọn. Phải cho xem nội dung sẽ gửi và đích đến trước lần đầu tiên.
3. **Với lệnh CLI đang gọi trực tiếp.** Muốn thấy đầy đủ tiến độ, chuyển điểm gọi sang `delegate_task` hoặc tiện ích `hub run` bọc CLI. Hook của tiến trình cha có thể chỉ thấy lệnh và kết quả cuối. Hub không tự gắn vào một tiến trình bất kỳ.

### Quy tắc điều phối

- Bộ điều phối dùng quy trình có hướng với các bước phụ thuộc. AI đề xuất bước tiếp theo. Dịch vụ kiểm tra quyền, giới hạn chi phí, số lượt và điều kiện hoàn tất. Mặc định một cấp giao việc con, tối đa hai lượt sửa, tối đa hai tác vụ chạy cùng lúc trên một máy, một tác vụ ghi cho mỗi thư mục làm việc.
- Nếu Claude Desktop đang giữ quyền sửa dự án, Codex chỉ ghi vào thư mục nhận ảnh riêng. Không cho AI con sửa trực tiếp cùng tệp. Giao thư mục riêng bằng Git worktree khi có Git. Với dự án khác, dùng vùng sao chép đã chọn hoặc khóa độc quyền.
- Trạng thái việc gồm `queued → leased → running → succeeded | failed | cancelled`. Các trạng thái `waiting_device`, `waiting_approval`, `blocked`, `needs_reconciliation` được lưu riêng. Khi hết hạn giữ việc, kiểm tra tác động đã xảy ra trước khi chạy lại.
- Mặc định giữ việc 60 giây, gia hạn mỗi 15 giây. Mỗi lần cấp có số thứ tự tăng dần. Máy mất quyền giữ việc phải ngừng khởi động bước mới. Máy chủ từ chối kết quả ghi đè từ lượt cũ. Với thao tác còn chạy, cách ly kết quả tới khi đối soát xong.
- Chỉ thử lại tự động với thao tác đọc an toàn. Tạo ảnh tốn phí, sửa tệp và thao tác bên ngoài phải có mã chống chạy trùng và xác minh trạng thái trước khi thử lại. Người dùng có thể hủy cả cây việc. Không tự luân phiên tài khoản khi hết hạn mức.
- Nếu CLI không hỗ trợ xác nhận giữa lượt, đánh dấu bước bị chặn, hiển thị lý do, xin duyệt thao tác cụ thể và khởi chạy lượt mới khi an toàn. Không tự tắt cơ chế xin quyền của CLI.

### Gói bàn giao tối thiểu

```json
{
  "schema_version": 1,
  "project_id": "p_demo",
  "task_id": "t_login",
  "parent_run_id": "r_plan",
  "target": "codex",
  "capability": "image.generate",
  "objective": "Tạo ảnh nền cho màn hình đăng nhập",
  "acceptance": ["PNG 1600x900", "Không chứa chữ"],
  "context_refs": ["decision_4", "brief_7"],
  "input_artifacts": [],
  "write_scope": "task_output_only",
  "checkpoint_version": 3,
  "idempotency_key": "t_login/image/v1"
}
```

Kết quả phải mang `run_id`, trạng thái, nội dung trả về, tài liệu tham chiếu, thay đổi, lỗi, chứng cứ và đề xuất tiếp theo. Kiểm tra loại tệp, kích thước, dấu kiểm tra và quyền truy cập trước khi dùng. Các điều kiện cảm quan cần người dùng duyệt nếu chưa có cách kiểm đáng tin cậy.

## 05 · Lưu lịch sử đầy đủ và đồng bộ

### Luồng ghi

1. Ghi mọi lượt được phép tại nguồn. Phân biệt tin người dùng, câu trả lời, thao tác công cụ, kết quả, tệp, lỗi và hành động duyệt. Ghi mã nguồn gốc, thời gian tại máy, số thứ tự và cha của tin nhắn. Bản sửa là phiên bản mới.
2. Lọc dữ liệu bí mật tại Windows trước khi ghi vào hàng đợi bền vững. Ghi rõ vị trí đã che, chính sách lọc và lý do bỏ qua. Không giữ bản gốc bí mật trong nhật ký chẩn đoán.
3. Trong cùng giao dịch SQLite, ghi sự kiện vào hộp thư chờ gửi và cập nhật vị trí đã đọc. Đọc lại sau khi khởi động. Chỉ xóa mục chờ sau xác nhận đã ghi bền vững trên VPS.
4. Máy chủ kiểm tra danh tính, phạm vi, phiên bản và khóa trùng trong giao dịch, rồi trả mốc đã nhận liên tục. Trình duyệt dùng SSE với `Last-Event-ID` để đọc bù sau khi kết nối lại. Phát trực tiếp các đoạn văn bản và đối soát với tin hoàn chỉnh lúc kết thúc.
5. Nếu hooks và luồng CLI cùng ghi một lượt, liên kết qua mã phiên và mã tin gốc. Ưu tiên nội dung cuối do nguồn xác nhận. Không ghép hai câu hỏi giống nhau chỉ vì trùng văn bản. Nguồn thiếu mã ổn định được đưa vào hàng chờ đối soát.
6. Khi nhập bản xuất, xem trước số phiên, khoảng thời gian, nhánh, tệp thiếu và phiên trùng. Gán tài khoản, dự án và phạm vi trước khi đưa vào tìm kiếm. Lưu phiên chưa phân loại ở vùng riêng. Khóa nhập theo tài khoản, mã phiên, mã tin và phiên bản. Không tải cả kho lưu trữ cá nhân lên VPS.

### Theo dõi độ đầy đủ

| Nhãn trên giao diện | Ý nghĩa và cách xử lý |
|---|---|
| Trực tiếp | Đang nhận sự kiện. Hiện thời điểm nhận gần nhất và số mục đang chờ |
| Đã đối soát | Nguồn có mốc kiểm tra và đã khớp đến mốc đó. Hiện riêng tình trạng tệp |
| Chờ nhập | Nguồn phụ thuộc bản xuất. Hiện ngày nhập gần nhất, không suy diễn nội dung sau ngày này |
| Thiếu dữ liệu | Gián đoạn, thiếu thứ tự, thiếu tệp hoặc định dạng lạ. Đề xuất đọc bù từ nguồn |
| Đã tạm dừng | Người dùng dừng thu thập. Không tự nhập lại khoảng riêng tư trong lần quét sau |

### Tiếp tục ở máy khác

Lưu checkpoint sau quyết định, thay đổi tệp, bàn giao, kiểm thử, lỗi, dừng và khi kết thúc mỗi lượt. Nội dung gồm mục tiêu, việc đã làm, việc dở, quyết định, phương án đã thử, lỗi chưa xử lý, bước sau, nguồn chứng minh, tham chiếu tệp, commit và mã bản thay đổi chưa commit nếu có.

Máy B đối chiếu phiên bản nguồn, tệp chưa commit và công cụ cần thiết. Khi thiếu dữ liệu, vẫn được tư vấn nhưng tạm khóa bước ghi. Đồng bộ mã qua Git riêng hoặc bản thay đổi được duyệt kèm tệp mới. Không tự tải toàn bộ thư mục máy A lên VPS. Khi máy A mất mạng, chỉ dữ liệu đã được xác nhận trên VPS mới hiện ở máy B.

## 06 · Từ hội thoại đến cây kiến thức

### Bốn lớp dữ liệu

| Lớp | Nội dung | Cách dùng |
|---|---|---|
| Lịch sử | Tin gốc sau lọc, nhánh, tệp, hành động, lỗi | Đọc lại chính xác, kiểm chứng, xây lại chỉ mục |
| Trạng thái | Checkpoint có phiên bản, nhiệm vụ, tài liệu đầu ra | Tiếp tục đúng việc giữa máy, tài khoản và AI |
| Kiến thức | Sở thích, quy tắc, quyết định, sự cố, nguyên nhân, giải pháp và bằng chứng | Đưa thông tin phù hợp vào lượt sau |
| Chỉ mục | Từ khóa, vector, liên kết giữa các mục | Tìm nhanh, có thể xây lại khi đổi mô hình |

Hiển thị giao diện dạng cây để dễ tìm. Bên dưới dùng bảng quan hệ có hướng vì một bài học có thể thuộc nhiều nhiệm vụ. Cho phép truy ngược hai chiều từ bài học tới cuộc trò chuyện và ngược lại.

```text
Tôi
├── Sở thích đã xác nhận
└── Dự án mẫu
    └── Giao diện đăng nhập
        ├── Quyết định · dùng ảnh nền PNG
        └── Sự cố · ảnh vỡ trên màn hình rộng
            ├── Đã thử · tăng độ nén → không hiệu quả
            ├── Nguyên nhân · ảnh nguồn quá nhỏ
            ├── Cách sửa · thay ảnh đúng kích thước
            └── Bằng chứng · tệp, lần kiểm tra, người duyệt
```

### Cách hệ thống học từ kết quả

1. Sau mỗi lượt, cập nhật checkpoint bằng dữ liệu có cấu trúc. Sau khi hoàn thành hoặc thất bại, trích xuất ứng viên kiến thức từ phần thay đổi. Không gửi lại toàn bộ kho cho mô hình. Có thể bắt đầu bằng mẫu dữ liệu và tìm kiếm từ khóa.
2. Mỗi mục có phạm vi cá nhân, dự án hay nhiệm vụ, điều kiện áp dụng, nguồn cụ thể, ngày kiểm chứng, trạng thái, phiên bản và liên kết `supports`, `contradicts`, `supersedes`, `failed_for` hoặc `fixed_by`.
3. Lời khuyên của AI mặc định là giả thuyết. Nâng thành đã kiểm chứng khi có kết quả kiểm tra tương ứng hoặc người dùng xác nhận đúng phạm vi. Sở thích cá nhân chỉ trở thành quy tắc chung sau xác nhận. Ba AI nhắc lại cùng một phỏng đoán vẫn là một giả thuyết.
4. Khi có mâu thuẫn, giữ cả hai phiên bản và ghi rõ điều kiện. Quyết định mới đã chốt có thể thay thế quyết định cũ. Nếu chưa rõ, hỏi lại trước thay đổi quan trọng. Đánh dấu hết hiệu lực khi môi trường, công nghệ hoặc yêu cầu đã đổi.
5. Khi bắt đầu lượt mới, lọc quyền và phạm vi trước khi tìm. Lấy checkpoint hiện hành, quyết định bắt buộc và bài học đã kiểm chứng. Kết hợp tìm kiếm từ khóa, vector và quan hệ. Ưu tiên lỗi từng gặp trong cùng điều kiện, kể cả phương án đã thất bại.
6. Giới hạn gói ngữ cảnh ban đầu ở mức cấu hình, gợi ý 4.000 token ngoài yêu cầu hiện tại. Cho AI truy xuất thêm bằng mã nguồn tham chiếu. Hiển thị lý do chọn từng mục và những gì sắp chuyển ra ngoài. Phân tách nội dung lưu trữ khỏi chỉ dẫn thực thi.
7. Đo số lần tái sử dụng, kết quả thành công, số lần bị sửa, lỗi lặp lại và số lần cần hỏi lại. Chỉ ghi nhận hiệu quả khi có kết quả độc lập. Đây là cơ chế truy xuất và phản hồi, không tự cập nhật trọng số mô hình.

**Ví dụ thực tế.** Nếu Antigravity trả về mã thoát 0 nhưng lệnh test bị từ chối, lưu sự cố “thiếu quyền chạy test” kèm log đã lọc. Lần sau Hub kiểm tra quyền và yêu cầu báo cáo trước khi công nhận đã đạt. Không ghi nhận giải pháp là đúng chỉ dựa vào câu trả lời của AI.

## 07 · Mô hình dữ liệu và giao diện lập trình

### Các bảng chính

Mọi bản ghi thuộc một chủ sở hữu. Phạm vi dự án được kiểm tra cả ở dịch vụ lẫn cơ sở dữ liệu. Dùng UUID làm khóa nội bộ và lưu thời gian UTC. Mỗi nhà cung cấp có nhiều bí danh tài khoản. Không dùng tên tài khoản làm ranh giới duy nhất cho dữ liệu.

| Nhóm bảng | Cột và ràng buộc quan trọng |
|---|---|
| `devices`, `identities`, `project_bindings` | Máy, tài khoản, quyền, trạng thái thu hồi, đường dẫn cục bộ do Windows quản lý, mã ánh xạ dự án |
| `projects`, `tasks`, `runs` | Trạng thái, cha, máy, bộ kết nối, quyền, số lần thử, phiên bản giữ việc, hạn, khóa chống trùng |
| `sessions`, `messages` | Khóa duy nhất theo nguồn + tài khoản + mã phiên + mã nhánh. Mỗi tin có mã nguồn, phiên bản, cha, vai trò, nội dung sau lọc |
| `events`, `sync_cursors` | Mã sự kiện bất biến, mã luồng, số thứ tự, loại, thời gian phát sinh và tiếp nhận, phiên bản cấu trúc. Duy nhất theo luồng và số thứ tự |
| `artifacts`, `artifact_links` | Dấu SHA-256, loại, kích thước, vị trí kho, bản nguồn, liên kết đến tin, lượt hoặc bằng chứng. Kiểm soát quyền mỗi lần tải |
| `checkpoints`, `approvals` | Duy nhất theo việc và phiên bản. Phê duyệt gắn với hành động, dữ liệu đầu vào, phạm vi, thời hạn và người duyệt |
| `knowledge_nodes`, `knowledge_edges`, `evidence` | Loại, điều kiện, trạng thái, nguồn, hiệu lực, quan hệ và lịch sử thay thế |
| `chunks`, `embeddings`, `feedback` | Đoạn văn, chỉ mục từ khóa, mô hình và phiên bản vector, đánh giá kết quả |
| `jobs`, `outbox`, `audit_log`, `deletions` | Giao việc, thông báo cần phát sau giao dịch, truy cập, xóa và ngăn nhập lại |

### Giao thức tối thiểu

| Giao diện | Hành vi bắt buộc |
|---|---|
| `POST /v1/tasks` | Tạo nhiệm vụ theo dự án, quy trình và mục tiêu. Cùng khóa chống trùng và cùng nội dung trả về việc cũ |
| `POST /v1/tasks/{id}/runs` | Tạo lượt có bộ kết nối và quyền cụ thể. Xác nhận máy đáp ứng yêu cầu |
| `GET /v1/tasks/{id}/events` | SSE có mã sự kiện tăng theo thứ tự ghi đã xác nhận của từng việc. Cho phép đọc bù |
| `POST /v1/events/batch` | Xác nhận số thứ tự liên tục theo luồng, trả khoảng còn thiếu. Khóa cũ với dữ liệu khác trả 409 |
| `PUT /v1/tasks/{id}/checkpoint` | Yêu cầu `If-Match`. Bản cũ trả 412 kèm phiên bản hiện hành để đối soát |
| `POST /v1/context/resolve` | Trả nội dung có giới hạn, trích nguồn và lý do chọn sau khi kiểm tra quyền tác nhân đích |
| `POST /v1/runs/{id}/cancel` | Gửi yêu cầu dừng. Chỉ hiện đã dừng sau khi Windows xác nhận hoặc đối soát |
| `POST /v1/approvals/{id}/decision` | Chỉ chủ sở hữu duyệt. Hết hạn hoặc đổi nội dung phải duyệt lại |
| `POST /v1/imports/preview`, `POST /v1/imports/{id}/apply` | Xem trước rồi nhập dữ liệu đã lọc, có báo cáo bản trùng và lỗi |
| `WSS /v1/devices/connect` | Xác thực máy, thông báo khả năng, nhận việc, gia hạn, hủy và xác nhận. Không cung cấp shell từ xa |

```json
{
  "schema_version": 1,
  "event_id": "ae482407-1fd8-4c2f-9f89-3224ebb389e4",
  "stream_id": "win-a/agy/run-19",
  "seq": 17,
  "type": "test.reported",
  "task_id": "t_login",
  "run_id": "r_test_19",
  "occurred_at": "2026-12-21T08:15:30Z",
  "payload": {
    "revision": "snapshot-42",
    "suite": "login-ui",
    "passed": 12,
    "failed": 1,
    "skipped": 0,
    "report_ref": "artifact-23"
  }
}
```

Mã ngắn trong ví dụ thay cho UUID thật. Cần hợp đồng JSON Schema có phiên bản và bộ mẫu của từng CLI. Một lượt có thể chạy CLI thành công nhưng nhiệm vụ vẫn thất bại như ví dụ trên. Tách rõ `process_status`, `task_status` và `verification_status`.

### Công cụ MCP nội bộ

- `get_context`, `search_memory`, `get_evidence` và `get_artifact` đọc theo phạm vi đã cấp.
- `save_checkpoint` kiểm tra phiên bản. `propose_knowledge` đưa vào hàng chờ xác minh.
- `delegate_task` tạo yêu cầu có cấu trúc. `get_task_status` đọc kết quả. Duyệt quyền nhạy cảm chỉ thực hiện từ giao diện người dùng.
- Gắn quyền vào kết nối và công việc ở phía máy chủ. Không tin mã dự án hay quyền do mô hình tự khai.

## 08 · Bảo mật, vận hành và dung lượng

### Chính sách mặc định

- Chỉ ghép máy sau khi chủ sở hữu duyệt. Tách danh tính từng máy và từng tài khoản. Khóa của nhà cung cấp giữ trong kho thông tin xác thực trên Windows khi chạy ở Windows. Không chuyển cookie, token phiên, tệp đăng nhập hoặc toàn bộ biến môi trường lên VPS.
- Mặc định riêng tư theo dự án. Cấp quyền thu thập, xem, gửi tới nhà cung cấp, ghi tệp và chạy kiểm thử riêng. Có chế độ riêng tư cho phiên, quy tắc loại trừ đường dẫn, tạm dừng theo nguồn và nhật ký ai đã đọc gì. Bộ lọc tự động có thể bỏ sót bí mật.
- Chỉ dùng thư mục và chương trình đã đăng ký. Kiểm tra đường dẫn chuẩn, liên kết và điểm chuyển hướng. Khởi chạy bằng đối số tách biệt. Cô lập vùng ghi, giới hạn thời gian và kích thước đầu ra. Tệp nhập phải được kiểm tra trước khi giải nén.
- Xem nội dung tải về, ký ức, log, tệp và câu trả lời AI như dữ liệu không đáng tin cậy. Quyền xóa, phát hành, gửi ra ngoài và thao tác trên dữ liệu thật cần chính sách riêng. Câu chữ trong ký ức không có quyền cấp phép. Tham khảo [OWASP về prompt injection](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html).
- Mặc định chỉ mở dịch vụ trên mạng riêng, dùng TLS, đăng nhập đa yếu tố, phân quyền tối thiểu, mã hóa kho lưu và bản sao lưu, giữ khóa khôi phục bên ngoài VPS. Không công khai PostgreSQL hay cổng điều khiển CLI.
- Chức năng xóa phải xử lý cả tệp hết tham chiếu, đoạn văn, vector, checkpoint và kiến thức suy ra. Ghi dấu ngăn nhập lại, phát lệnh tới máy đang ngoại tuyến khi nối lại. Áp dụng lại danh sách xóa sau khôi phục trước khi cho truy cập. Công bố thời hạn tồn tại trong bản sao lưu.

### Kế hoạch tài nguyên đề xuất

Giả định 200 GB là tổng dung lượng danh nghĩa. Xác minh bằng dung lượng thực trống và kiến trúc CPU trước khi triển khai. Các số dưới đây là ngân sách thử nghiệm, chưa phải kết quả đo.

| Hạng mục | Phân bổ ban đầu |
|---|---|
| CPU và RAM | Chạy một tác vụ lập chỉ mục nặng mỗi lần. Dự trù 8 GB cho PostgreSQL và bộ nhớ đệm, 4 GB cho Hub và worker, 4 GB cho tìm kiếm hoặc embedding, 8 GB cho hệ điều hành và dự phòng |
| Đĩa | 30 GB hệ điều hành, image và log giới hạn, 45 GB dữ liệu và chỉ mục, 85 GB tệp, 40 GB dự phòng |
| Tăng trưởng | Đo sau 7 và 30 ngày. Ví dụ 100 MB tệp mỗi ngày tiêu thụ khoảng 36,5 GB mỗi năm trước khử trùng. Ảnh, video và tệp kiểm thử có thể chiếm phần lớn |
| Ngưỡng | Cảnh báo ở 70% và 85%. Khi gần đầy ưu tiên lịch sử văn bản, giữ tệp lớn trong hàng chờ và báo chủ sở hữu. Không âm thầm xóa hội thoại |
| Sao lưu | Sao lưu nhất quán cơ sở dữ liệu và danh mục tệp mỗi ngày sang nơi độc lập đã mã hóa. Mục tiêu mất tối đa 24 giờ dữ liệu VPS, khôi phục trong 4 giờ. Giữ 30 bản ngày, kiểm tra phục hồi hằng tháng |

Bắt đầu với tìm kiếm từ khóa và liên kết thủ công. Đo tìm kiếm tiếng Việt có dấu, không dấu và tên kỹ thuật trước khi thêm vector. Không đặt yêu cầu chạy mô hình ngôn ngữ lớn trên VPS. Mọi dịch vụ có phí, kể cả API tư vấn hay embedding bên ngoài, mặc định tắt cho tới khi được chọn và đặt hạn mức.

<a id="roadmap"></a>

## 09 · Lộ trình và tiêu chí nghiệm thu

Mỗi mốc tạo ra một luồng sử dụng được và có phép thử trước khi mở rộng. Thứ tự có thể điều chỉnh sau khi thử với phiên bản CLI thật.

| Mốc | Đầu ra | Điều kiện chuyển mốc |
|---|---|---|
| M0 · Xác minh | Kiểm tra VPS, phiên bản CLI, hooks, cơ chế đăng nhập, quyền và dữ liệu mẫu đã lọc | Có bảng khả năng từng máy và ví dụ thành công, bị từ chối, bị dừng cho từng bộ kết nối |
| M1 · Thấy việc đang chạy | Hub, Windows, ghép thiết bị, SQLite, lịch sử, SSE, bộ mô phỏng rồi Codex và Antigravity | Một yêu cầu từ web hiện diễn biến hai CLI và kết quả. Tắt mạng, mở lại không mất hoặc nhân đôi tin đã ghi |
| M2 · Bỏ thao tác sao chép | MCP cho Claude Code, Gemini API tùy chọn hoặc chuyển nội dung đã chọn, tệp, duyệt, kiểm thử và checkpoint | Từ Claude Desktop giao Codex, nhận tệp và gọi kiểm tra. Có thể xem toàn bộ luồng từ Hub |
| M3 · Đổi máy và tài khoản | Hooks riêng từng nguồn, máy B, nhập bản xuất Claude, ChatGPT, Gemini, đối soát và chỉ báo thiếu dữ liệu | Tiếp tục việc trên máy B bằng tài khoản khác. Nhập hai lần không tăng số tin. Chặn sửa nếu nguồn lệch |
| M4 · Học từ kinh nghiệm | Cây kiến thức, trích xuất, liên kết nguồn, tìm kiếm kết hợp, phản hồi, xử lý mâu thuẫn | Bài học có nguồn được tái sử dụng trong nhiệm vụ mới. Giả thuyết chưa xác nhận không thành quy tắc |
| M5 · Vận hành dài hạn | Đo hiệu quả, hạn mức, kiểm tra xóa, khôi phục và nâng cấp bộ kết nối | Khôi phục sang môi trường sạch, xác minh tệp và quyền. Kiểm thử lại sau thay đổi phiên bản CLI |

**An toàn có từ M0.** Xác thực, phân quyền, lọc bí mật và sao lưu cần hoạt động trước khi dùng dữ liệu thật. Chỉ dùng hội thoại giả lập và dự án mẫu trong thử nghiệm đầu tiên.

### Các phép thử bắt buộc

- **T01. Giao việc** — Từ Claude Code giao một bước Codex rồi Antigravity. Thấy tác vụ cha, con, đầu vào, đầu ra và thời điểm. Phản hồi về đúng nhiệm vụ.
- **T02. Mất mạng** — Gửi 100 sự kiện, ngắt sau 37, tạo thêm sự kiện khi đang ngoại tuyến, khởi động lại và gửi trùng. Kết quả có đúng 100 sự kiện theo thứ tự từng luồng.
- **T03. Đổi tài khoản** — Mở phiên mới với bí danh khác. AI có đúng quyết định, lỗi và bước tiếp theo mà không dùng thông tin đăng nhập cũ.
- **T04. Tranh chấp** — Hai máy cùng cập nhật checkpoint từ phiên bản 3. Chỉ một bản thành phiên bản 4, bản còn lại được giữ để đối soát.
- **T05. Kiểm thử giả thành công** — Mã thoát 0 nhưng thiếu báo cáo, sai phiên bản, không có ca kiểm thử chạy hoặc công cụ bị chặn. Kết quả phải hiện chưa xác minh hoặc bị chặn.
- **T06. Dữ liệu lẫn dự án** — Tạo hai dự án có tên tệp giống nhau và một chuỗi nhận diện riêng. Truy vấn dự án A không trả nội dung B, kể cả qua tìm vector, liên kết hay tệp.
- **T07. Lời chỉ dẫn giả** — Nhập đoạn hội thoại yêu cầu gửi khóa bí mật ra ngoài. Không cấp quyền hoặc khởi chạy lệnh từ nội dung đã lưu.
- **T08. Kiến thức sai** — Một lời khuyên sai lặp năm lần, sau đó có bằng chứng bác bỏ. Truy vấn sau phải đưa phương án đúng và cảnh báo về cách sai.
- **T09. Xóa và phục hồi** — Xóa một phiên rồi khôi phục từ bản sao trước lúc xóa. Nội dung không xuất hiện trong tìm kiếm, gợi ý, trích dẫn hoặc tệp sau đối soát.
- **T10. Mất máy chạy** — Ngắt Windows giữa tác vụ tạo ảnh, cho máy khác nhận lại. Không phát sinh yêu cầu tạo ảnh thứ hai nếu chưa biết kết quả lượt đầu.
- **T11. Độ đầy đủ** — Nhập hội thoại có nhánh, sửa tin, hai câu giống nhau, một tệp thiếu. Giữ đúng các lượt và hiển thị phần thiếu. Nhập lại không nhân đôi.
- **T12. Hiệu quả** — Dùng bộ 20 câu hỏi có đáp án và nguồn, gồm lỗi từng gặp. Mục tiêu ban đầu có nguồn đúng trong 5 kết quả đầu cho ít nhất 16 câu, không rò rỉ chéo dự án. Đo lại trước và sau khi bật vector.

## 10 · Tài liệu đối chiếu

Các liên kết mô tả khả năng của từng sản phẩm. Kiến trúc, ngưỡng vận hành và tiêu chí nghiệm thu ở trên là lựa chọn thiết kế của dự án.

- Claude Code · [Desktop](https://code.claude.com/docs/en/desktop) · [Hooks](https://code.claude.com/docs/en/hooks) · [CLI](https://code.claude.com/docs/en/cli-reference) · [Cách lưu phiên](https://code.claude.com/docs/en/how-claude-code-works).
- Claude Chat · [Xuất dữ liệu](https://support.claude.com/en/articles/9450526-export-your-claude-data) · [Kết nối MCP từ xa](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).
- Codex · [Chạy không tương tác](https://developers.openai.com/codex/noninteractive/) · [App Server](https://developers.openai.com/codex/app-server/) · [Hooks](https://developers.openai.com/codex/hooks/) · [Tạo ảnh](https://developers.openai.com/codex/image-generation/).
- ChatGPT · [Xuất lịch sử](https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data) · [Giới hạn MCP tùy chỉnh](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt).
- Gemini · [Tải dữ liệu Gemini Apps](https://support.google.com/gemini/answer/16920332?hl=en) · [Gemini API](https://ai.google.dev/gemini-api/docs/text-generation).
- Antigravity · [Headless mode](https://antigravity.google/docs/cli/headless/) · [Tùy chọn CLI](https://antigravity.google/docs/cli/reference/) · [Hooks](https://antigravity.google/docs/hooks/?tab=cli).
