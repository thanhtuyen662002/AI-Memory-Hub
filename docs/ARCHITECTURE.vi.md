# Kiến trúc AI Memory Hub 2.0

Tài liệu này mô tả hệ thống theo mã hiện tại. Cách dùng nằm trong [hướng dẫn web](FINORA-WEB.vi.md) và [hướng dẫn cho Windows](HUONG-DAN.vi.md). Cách phát triển tiếp nằm trong [tài liệu bàn giao](CODEX-HANDOFF.vi.md).

## VPS chỉ giữ bộ nhớ

Từ tháng 12 năm 2026, trang web và Hub Windows chạy với cờ `memoryOnly`. Các phần bên dưới nói về AI, tệp hay đồng bộ trên VPS chỉ còn đúng với Hub cá nhân, nơi cờ này tắt.

- **Lên VPS:** ghi nhớ, quyết định của người dùng về ghi nhớ, danh sách dự án, bản tóm tắt và lệnh xóa. `agent/digest.mjs` (`shareable`) là danh sách duy nhất, và cả hai đầu đều kiểm tra theo nó.
- **Ở lại máy:** mọi dòng khác của nhật ký. Chúng nhận số thứ tự 0 và không bao giờ vào hàng đợi gửi.
- **Bản tóm tắt** (`digest`): mỗi cuộc trò chuyện một bản, tối đa 1.200 ký tự. AI phụ trách tự viết phần `brief` khi kết luận; không có thì Hub ghép yêu cầu gần nhất và kết quả. Máy nói lượt cuối là máy viết. AI ở máy khác nhận ba bản mới nhất và các bản khớp câu hỏi.
- **Quyền chạy** của một cuộc trò chuyện được giữ ngay trên máy, nên trò chuyện không cần mạng tới VPS.
- **Máy cũ:** dịch vụ web từ chối cuộc trò chuyện và tệp từ Hub chưa cập nhật, kèm lời nhắc cập nhật. Hub đó vẫn tải được bản mới.
- **Dung lượng** (`enterprise/space.mjs`): 2 GB mỗi thành viên, tính cả bản sao hằng ngày; quản trị viên không giới hạn. Bản sao cũ bị bỏ trước khi báo hết chỗ. Ổ đĩa sắp đầy thì không ai ghi thêm được. Bản sao hằng ngày không chứa chỉ mục tìm theo ý.
- **Ghi hội thoại** (`agent/ingest.mjs`): Hub Windows chỉ nhận cuộc trò chuyện có người nói, trong thư mục của một dự án. Codex và Claude Code tự ghi cách chúng được mở; với Antigravity, Hub so với danh sách thư mục và các câu đã gõ của nó.
- **Dọn trên máy** (`agent/storage.mjs`): đo trong một luồng riêng, tự dọn mỗi ngày khi không có AI làm việc, và xóa kết quả, bản nháp, mốc, bản sao khi người dùng xóa sạch. Không đụng vào thư mục riêng của các AI trên Windows.
- **Dữ liệu từ trước** nằm yên trên VPS cho đến khi người dùng bấm xóa. Dịch vụ chỉ cho xóa khi một máy đang mở báo đã nhận đủ mọi dòng của các cuộc trò chuyện đó.

## Hệ thống gồm những gì

```text
Trình duyệt ──HTTPS──┐                 ┌── cơ sở dữ liệu của từng người
                     ▼                 ▼
                   Caddy ──► Dịch vụ web ──► Engine ──► Codex, Claude, Antigravity, Gemini
                     ▲       (127.0.0.1:47840)  (127.0.0.1:47841)
Hub Windows ──HTTPS──┘
  └── thư mục đồng bộ và các chương trình AI trên máy
```

| Phần | Việc của nó | Mã |
| --- | --- | --- |
| Trang web | Trang bộ nhớ (`src/memory-page.tsx`) và hộp Cài đặt. Hub Windows và Hub cá nhân dùng chung giao diện này. | `src/`, `enterprise/app.jsx` |
| Dịch vụ web `finora-web` | Đăng nhập, phiên, thành viên. Giữ Ghi nhớ và bản tóm tắt của từng người. | `enterprise/service.mjs`, `enterprise/http.mjs`, `enterprise/rooms.mjs` |
| Engine `finora-engine` | Giữ tài khoản AI và tệp còn lại từ trước. Trang web chỉ còn dùng nó để tải về hoặc xóa tệp cũ. | `server/engine.mjs` |
| `finora-https` | Caddy nhận HTTPS ở cổng 443 và chuyển vào dịch vụ web. | `ops/web/Caddyfile` |
| Hub Windows | Giữ cuộc trò chuyện và gửi bản tóm tắt. Chạy chính engine của VPS ngay trên máy, với tài khoản AI đăng nhập tại máy. | `agent/finora.mjs`, `agent/desk.mjs`, `windows/hub` |
| Hub cá nhân | Hệ thống có trước, một chủ. Trang ở `127.0.0.1:47830`, nối VPS bằng SSH, có dịch vụ và dữ liệu riêng. | `Open-Hub.vbs`, `agent/launch.mjs`, `server/index.mjs` |

Trong ba dịch vụ của bản web, chỉ Caddy nhận kết nối từ ngoài. Dịch vụ web và engine chỉ nghe tại `127.0.0.1`. Trình duyệt và Hub Windows không bao giờ gọi thẳng engine. Dịch vụ web gọi engine bằng một khóa riêng.

Dịch vụ web dùng lại phần lớn mã trong `agent/`. Khi dựng, `enterprise/build.mjs` thay các phần của máy Windows bằng `enterprise/desktop-disabled.mjs`. Vì vậy dịch vụ web không chạy được chương trình trên máy, không cài đặt gì và không mở hộp chọn thư mục.

## Các mô-đun chính

| Nhóm | Tệp và việc |
| --- | --- |
| Dữ liệu | `agent/log.mjs` ghi và mã hóa từng sự kiện. `agent/hub.mjs` nhận mọi thao tác của trang. `agent/watch.mjs` chỉ gửi phần mới. `agent/memory.mjs` giữ Ghi nhớ và chọn phần cần đưa cho AI. `server/ledger.mjs` xếp thứ tự và trao đổi sự kiện giữa các máy. |
| Chạy việc | `agent/crew-work.mjs` nhận một tin nhắn. `agent/vps-run.mjs` theo dõi một lượt đến khi có kết quả. `agent/hybrid.mjs` nói chuyện với engine. `agent/planner.mjs` và `agent/runner.mjs` chạy AI ngay trên máy. |
| Phòng nhiều AI | `server/room.mjs` chọn người và chuẩn bị tài liệu. `server/brief.mjs` viết lời dặn đầu tiên. `server/crew.mjs` chia lượt, chuyển tin giữa các AI và lấy kết luận. `server/order.mjs` quyết định ai phải đợi ai. `server/reply.mjs` tách yêu cầu gửi cho Hub ra khỏi câu trả lời. `server/codex-live.mjs` và `server/warm.mjs` giữ phiên Codex. |
| Sửa tệp | `agent/team-plan.mjs` kiểm tra kế hoạch. `agent/approval.mjs` giữ kế hoạch chờ duyệt. `agent/team-work.mjs` xử lý duyệt, bỏ, làm tiếp, hoàn tác. `server/team-build.mjs` viết, kiểm thử, phản biện. `server/draft.mjs` áp đoạn sửa. `server/saves.mjs` giữ bản cũ và bản nháp. |
| Tệp và khóa | `server/files.mjs` quyết định tệp nào được vào dự án. `agent/secrets.mjs` tìm khóa và mật khẩu. `server/sandbox.mjs` chạy AI và kiểm thử trong vùng cách ly. |
| Tài khoản AI | `server/profile-routing.mjs`, `server/browser-login.mjs`, `server/codex-token.mjs`, `agent/models.mjs`, `agent/meter.mjs`. `server/arm.mjs` cài và cập nhật các chương trình AI trên VPS. |
| Đồng bộ thư mục | `agent/root.mjs` giữ thư mục chung của máy. `agent/mirror.mjs` so và chép từng tệp. |
| Hội thoại ở nơi khác | `agent/ingest.mjs`, `agent/desktop.mjs` đọc hội thoại trên máy. `extension/`, `agent/native.mjs` nhận từ trình duyệt. `agent/mcp.mjs`, `agent/hook.mjs` nối chương trình AI với Hub cá nhân. |

## Một tin nhắn đi thế nào

1. Trang gửi tin kèm mã riêng của tin. Hub lưu tin trước khi làm gì khác. Cùng một mã không bao giờ chạy hai lần.
2. Hub giữ quyền chạy của cuộc trò chuyện để hai máy không cùng chạy. Quyền có hạn 15 phút và được gia hạn khi còn làm.
3. Hub gửi cho engine tin nhắn, lịch sử và phần Ghi nhớ liên quan. Khi tìm phần liên quan, những cụm hay gặp trong mọi câu hỏi ("đánh giá", "cải thiện", "tốc độ"…) không tính điểm, nên câu hỏi dài không kéo theo chuyện khác (`agent/words.mjs`). Lệnh bắt đầu chỉ gửi một lần. Khi mất phản hồi, Hub chỉ hỏi lại kết quả.
4. Engine chọn tài khoản. Người được gọi tên luôn được giữ đúng. Không gọi tên thì ưu tiên người phụ trách của tin trước, rồi lựa chọn của dự án, rồi tài khoản đang rảnh.
5. Các AI làm cùng lúc trong bản chỉ đọc của dự án. Chúng nhắn cho nhau, gọi thêm trợ lý và chọn model cho từng việc. Tin người dùng nhắn giữa chừng được chuyển đúng người.
6. Người phụ trách đọc hết câu trả lời của các AI khác rồi mới kết luận. Trang nhận chữ dần dần. Kết quả được lưu thành sự kiện và đến các máy khác ở lần đồng bộ sau.

Sau câu trả lời, phiên Codex của người phụ trách được giữ 10 phút. Tin tiếp theo của đúng cuộc trò chuyện đó dùng lại phiên nếu tài khoản, tệp và quy tắc không đổi. Engine giữ tối đa ba phiên như vậy. Đăng xuất, đổi mật khẩu, khóa tài khoản hay đổi tệp đều đóng phiên. Antigravity và Claude mở phiên mới cho mỗi lượt. Gemini chạy qua API.

Việc có thể chạy trên một máy Windows thay cho VPS. Gửi việc sang một máy khác từ giao diện hiện tại chỉ để hỏi. Hai máy trao đổi qua hàng đợi của dịch vụ web, và máy nhận phải tự bật quyền nhận việc.

## Một lần sửa tệp

1. **Kế hoạch.** AI đọc dự án và nêu đúng tên tệp, người viết và người phản biện. Kế hoạch có tối đa 4 phần, 20 tệp. Bản nháp trên máy Windows nhận bao nhiêu người viết cũng được, miễn mỗi người một tài khoản và còn một người khác soát. Chỉ Codex viết, trừ bản nháp trên máy Windows thì có cả Claude Code. Tệp khóa phiên bản như `package-lock.json` không bao giờ được sửa. Kế hoạch có `package.json` hoặc bài kiểm thử sẵn có thì thẻ duyệt ghi rõ.
2. **Duyệt.** Kế hoạch chờ không giới hạn thời gian. Người dùng duyệt một lần cho đúng các tệp đó. Khi bấm duyệt và khi bắt đầu, engine so lại tệp, bài kiểm thử và `package.json` với lúc lập kế hoạch. Khác thì phải lập kế hoạch mới.
3. **Viết.** Nhiều người viết song song, không ai chung tệp. AI chỉ trả về đoạn cũ và đoạn mới. Hub tự áp vào bản nháp khi đoạn cũ khớp đúng một chỗ và tệp nằm trong danh sách đã duyệt. Không có thao tác xóa hay đổi tên tệp.
4. **Kiểm thử.** Hub chạy `node --test` trên bản gốc và bản nháp trong vùng cách ly không có mạng. Chỉ lỗi mới phát sinh chặn việc lưu. Dự án không có bài chạy được thì kết quả ghi rõ là chưa kiểm thử.
5. **Phản biện.** Một tài khoản khác đọc thay đổi. Chỉ có một tài khoản thì một phiên khác làm và kết quả ghi rõ điều đó. Khi bị phản đối hoặc kiểm thử lỗi, AI sửa lại trong số lượt còn lại.
6. **Lưu.** Hub chỉ lưu khi kiểm thử và phản biện đều đạt, dự án chưa đổi và bản nháp đúng là bản đã được đọc. Không đạt thì tệp gốc giữ nguyên, phần đã viết thành bản nháp để làm tiếp.

**Tự làm** (`agent/autopilot.mjs`): chủ dự án chọn mức này cho từng dự án trên chính máy đó, mặc định tắt. Hub tự bấm Duyệt, Làm tiếp (tối đa 3 lần), Lập lại kế hoạch (tối đa 3 lần) và Lưu. AI không được thêm quyền nào: vẫn là bản nháp, kiểm thử, phản biện và 5 lần hoàn tác. Chỉ áp dụng cho tin nhắn gửi từ trang của máy đó, không cho việc do chương trình hay máy khác bắt đầu. Hub vẫn dừng để hỏi khi có tài khoản tính phí, bản sao trên 10 GB, câu lệnh SQL, tệp có mật khẩu, người soát chưa đồng ý, hoặc tệp gốc vừa đổi.

**Cài đặt lưu được mọi lúc.** Không cài đặt nào từ chối lưu vì AI đang làm. Phần lớn được ghi ngay và lượt sau đọc. Thứ mà AI đang đứng trên đó (thư mục dự án, thư mục chung, nơi chạy, quyền nhận việc từ máy khác, tên tài khoản đang dùng) được `agent/later.mjs` giữ lại, ghi xuống đĩa, hiện trên trang và tự làm khi AI xong. Riêng việc mở cửa sổ Toàn quyền, gỡ hoặc đăng xuất tài khoản đang làm, và dọn hoặc dời dữ liệu của Hub vẫn phải đợi.

**Trang cài đặt không có mục gập.** Thứ gì chọn được thì nằm sẵn trên trang (`Lines`, `Line`). Thứ cần nhiều chỗ hơn mở trong cửa sổ, từ một nút luôn nhìn thấy (`Opens` trong `src/settings-parts.tsx`).

Hub giữ 5 lần lưu gần nhất để hoàn tác và 3 bản nháp cho mỗi dự án. Không hoàn tác được khi tệp đã đổi sau lần lưu đó.

## AI chạy trên Hub Windows

Mặc định, tin gửi trong Hub Windows do AI trên chính máy đó làm. `agent/desk.mjs` kế thừa engine của VPS, nên phòng nhiều AI, kế hoạch, duyệt, kiểm thử, bản nháp và hoàn tác là một mã. Khác ở ba chỗ:

- **Tệp** đọc thẳng từ thư mục của dự án. Khi lưu, Hub ghi tất cả hoặc không ghi gì, từ chối khi tệp vừa đổi, và giữ bản cũ. Bộ đồng bộ đưa tệp mới lên VPS.
- **Khởi động AI** qua `agent/desk-box.mjs`. Windows không có `bwrap`, nên AI nhận một bản sao của dự án, thư mục người dùng riêng, biến môi trường tối thiểu và chế độ chỉ đọc của chính chương trình đó. Đây không phải lớp cách ly như trên VPS: chương trình vẫn chạy bằng tài khoản Windows của người dùng.
- **Kiểm thử** chạy qua `agent/desk-run.mjs` với cờ `--permission` của Node. Bài thử chỉ đọc, ghi được bản nháp và thư mục tạm, không mở được chương trình khác. Mạng không bị chặn.

**Bộ cài.** `ops/Build-Setup.ps1` gộp gói Windows, Node.js và chương trình mở Hub thành `Cai-Hub-Windows.exe` (mã ở `windows/hub`). Bộ cài chép vào `%LOCALAPPDATA%\Programs\Hub Windows`, không cần quyền quản trị, rồi `agent/install.mjs` tạo biểu tượng và mục gỡ cài đặt. Hub đang chạy nhường chỗ qua kênh có sẵn. Bộ cài cũ hơn bản trên máy thì không ghi đè. Node.js nằm trong thư mục `node`, tự cập nhật không đụng tới. Gói ZIP vẫn dùng cho tự cập nhật.

**Tự cập nhật.** `agent/update.mjs` hỏi trang web mỗi giờ qua phiên của máy. Mạng lỗi thì thử lại sau 1 phút, rồi 2, 4 phút, tối đa một giờ; lượt tải không nhận thêm gì trong 20 giây thì bỏ. Máy báo bản đang chạy cùng tín hiệu còn sống, nên mục Đồng bộ trên mọi máy nói được máy nào còn bản cũ. Gói chỉ được dùng khi có chữ ký của khóa SSH dùng để triển khai; khóa công khai nằm trong `agent/release.json` của gói đang chạy, khóa riêng không bao giờ ở trên VPS. Hub chạy thử gói mới ở thư mục riêng, đợi lúc không có AI làm việc, chép đè lên thư mục của mình rồi mở bản mới. Bản mới tiếp quản qua pipe, giữ địa chỉ và phiên của trang đang mở. Trong lúc đó không việc mới nào được bắt đầu; có việc chen vào trước thì Hub hoãn một phút. Chưa tiếp quản được sau khoảng 40 giây thì Hub trả lại các tệp cũ. `agent/relay.mjs` mở bản mới từ bản sao cũ và chờ nó báo đã chạy; bản mới hỏng sau khi tiếp quản thì tệp này trả bản cũ về và mở lại. Bản đã hỏng được ghi vào `update/failed.json` và không thử lại. Tệp bị chương trình khác giữ thì Hub thử lại sau một giờ. Mất điện đúng lúc chép tệp có thể để lại thư mục trộn hai bản; khi đó giải nén lại gói. Đổi khóa SSH thì phải phát hành một bản ký bằng khóa cũ có khóa mới bên trong trước.

**Danh sách tài khoản chung.** Mỗi máy báo lên VPS loại AI, tên gọi và mã nội bộ của các tài khoản đã đăng nhập (`roster`), không kèm phiên, khóa hay địa chỉ thư. Mỗi nơi hiện các tài khoản nó còn thiếu. Phiên ChatGPT và Google không được chép: phiên ChatGPT tự đổi mã khi làm mới nên hai máy dùng chung một bản sẽ làm nhau mất đăng nhập, và OpenAI dặn không làm vậy. Máy không báo trong 90 ngày thì bị bỏ khỏi danh sách.

Codex giữ phiên trong `CODEX_HOME` riêng nên có nhiều tài khoản trên một máy. Trên PC, `codex app-server` mở lượt đăng nhập `chatgpt`, nhận kết quả từ trình duyệt ở cổng 1455 (hoặc 1457) và tự lưu phiên. Antigravity giữ phiên Google trong Windows Credential Manager, một phiên cho cả máy, nên tài khoản đầu tiên dùng lại phiên đó. Các tài khoản sau chạy với `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1`, giữ phiên trong tệp ở hồ sơ riêng. Biến này có trong chương trình `agy` nhưng Google không ghi trong tài liệu, nên trước và sau mỗi lần đăng nhập như vậy Hub hỏi `agy` trong một hồ sơ trống: vẫn thấy có đăng nhập nghĩa là biến không có tác dụng, và Hub không nhận tài khoản đó. Lượt chạy, bản nháp và bản để hoàn tác nằm ở máy đã chạy; máy khác thấy cuộc trò chuyện và được chỉ tên máy đó.

**AI mở trực tiếp.** `agent/share.mjs` viết bộ nhớ của từng dự án vào `.hub/` trong thư mục dự án, và thêm một đoạn có dấu đầu, dấu cuối vào `AGENTS.md` của Codex, `CLAUDE.md` của Claude Code và `GEMINI.md` của Antigravity. Tắt sẵn, bật riêng từng máy, gỡ thì trả tệp về đúng từng ký tự. Cuộc trò chuyện ghi lại từ Codex và Claude Code vào dự án có thư mục đang mở.

## Đồng bộ

Hub Windows chỉ đồng bộ sự kiện của bộ nhớ chung. Phần thư mục dưới đây dành cho Hub cá nhân.

**Cuộc trò chuyện.** Mỗi sự kiện được mã hóa rồi gửi lên, và nhận số thứ tự từ máy chủ. Thứ tự này quyết định, không dựa vào đồng hồ từng máy. Hub Windows hỏi tin mới mỗi 6 giây.

**Thư mục.** Mỗi máy có một thư mục đồng bộ, mỗi dự án là một thư mục con. Hub Windows so với bản trên VPS mỗi 10 giây.

- Chỉ chép khi đúng một bên đổi so với lần gần nhất hai bên giống nhau. Hai bên cùng đổi thì người dùng chọn.
- Hơn 25 tệp chung cùng đổi ở một bên, hoặc cả thư mục bị làm trống, thì Hub dừng lại và hỏi trước.
- Việc xóa chỉ truyền đi trong thư mục đồng bộ, khi bên kia chưa sửa tệp đó. Hub giữ bản sao mã hóa trước khi ghi đè hoặc xóa. Bản sao tự động chỉ bị dọn khi vừa nằm ngoài 200 bản mới nhất vừa quá 30 ngày.
- Một lượt chạy trên máy chỉ tạm dừng đồng bộ của dự án đang dùng.

Thư mục có tên bắt đầu bằng dấu chấm, `.env`, thư mục tạo tự động, tệp không phải mã hay văn bản và tệp chứa khóa hoặc mật khẩu không được gửi đi. Hub liệt kê tệp bị giữ lại kèm lý do, và nói cho AI biết tên các tệp đó. Bộ lọc nhận ra dạng khóa thường gặp, không thể nhận ra mọi bí mật.

## Dữ liệu nào được mã hóa, ai đọc được

| Dữ liệu | Cách giữ | Ai đọc được |
| --- | --- | --- |
| Mật khẩu | Không rời trình duyệt. Trình duyệt dẫn xuất bằng PBKDF2-SHA-256, 600.000 vòng. Máy chủ chỉ giữ kết quả scrypt của phần dùng để đăng nhập. | Không ai. Vì vậy chưa có cách đặt lại mật khẩu đã quên. |
| Ghi chú cá nhân và bản chia sẻ của bản web trước | Mã hóa trong trình duyệt. Giao diện hiện tại không còn hiện chúng, dữ liệu vẫn giữ. | Người sở hữu và người được chia sẻ. |
| Ghi nhớ, bản tóm tắt và cuộc trò chuyện còn lại từ trước trên VPS | AES-256-GCM, khóa riêng từng người, dẫn xuất từ khóa của dịch vụ web. | Người dùng, máy Windows đã ghép của họ, dịch vụ web khi chạy và người nắm VPS cùng khóa của nó. |
| Tệp dự án, tài khoản AI trên VPS | AES-256-GCM, khóa riêng từng người, dẫn xuất từ khóa của engine. | Người dùng, engine khi chạy và người nắm VPS cùng khóa của nó. |
| Phiên đăng nhập của chương trình AI trên VPS | Tệp thường trong thư mục chỉ dịch vụ engine đọc được. | Engine và người quản trị VPS. |
| Tài khoản AI đăng nhập trên Hub Windows | Danh sách và khóa API: AES-256-GCM. Phiên đăng nhập của chương trình AI: tệp thường trong hồ sơ Windows của người dùng. Riêng phiên Google của tài khoản Antigravity đầu tiên do Windows giữ. | Tài khoản Windows đó. |
| Bộ nhớ chung cho AI mở trực tiếp, thư mục `.hub` | Tệp thường, chỉ khi người dùng bật trên máy đó. | Người dùng được máy đó. |
| Phiên của Hub Windows | Mã hóa bằng DPAPI của tài khoản Windows. | Tài khoản Windows đó. |
| Tệp trong thư mục đồng bộ | Tệp thường trên đĩa, để mở bằng mọi chương trình. | Người dùng được máy đó. |
| Email, vai trò, tên phiên và tên máy, nhật ký bảo mật, thời gian | Không mã hóa trong cơ sở dữ liệu của dịch vụ web. | Dịch vụ web và người quản trị VPS. |

Bộ nhớ trên web **không** được mã hóa đầu cuối. AI phải đọc được nội dung để làm việc, nên câu hỏi, phần lịch sử và tệp liên quan cũng đến nhà cung cấp AI đã chọn.

Hub cá nhân khác ở một điểm: khóa của cuộc trò chuyện nằm trên các máy của chủ, máy chủ chỉ giữ bản đã mã hóa. Khi chạy việc trên VPS, engine vẫn đọc được yêu cầu, ngữ cảnh và tệp của lượt đó.

## Các lớp bảo vệ

- **Đăng nhập.** Phiên thường hết sau 12 giờ, hoặc sau 30 phút không dùng. Phiên được ghi nhớ kéo dài 30 ngày và tính lại từ lần dùng cuối. Trình duyệt giữ bản khóa đã mã hóa, máy chủ giữ chìa mở, thiếu một bên thì không mở được. Đổi mật khẩu đăng xuất ở mọi nơi.
- **Thao tác nhạy cảm** cần mật khẩu trong 15 phút gần nhất, và mã xác minh nếu đã bật. Quản lý thành viên và cập nhật chương trình AI trên VPS cần quản trị viên đã bật xác minh hai bước.
- **Ghép máy.** Mã ghép dùng một lần, có hạn 2 phút và gắn với một bí mật không rời máy đó. Người dùng gỡ được máy trong Cài đặt.
- **Trang web** chỉ chạy mã của chính nó, không có mã viết thẳng trong trang. Câu trả lời của AI không hiện ảnh hay HTML thô.
- **Vùng cách ly.** AI và kiểm thử chạy trong bubblewrap. Dự án được gắn chỉ đọc. Kiểm thử không có mạng. Mã truy cập tài khoản AI không nằm trong dòng lệnh.
- **Khóa và mật khẩu** được che trong tin nhắn, câu trả lời và thông báo lỗi trước khi lưu.
- **Quyền trên máy** chỉ bật được tại chính máy đó: thư mục, nhận việc từ web, chạy kiểm thử, đọc hội thoại.

## Giới hạn

| Phần | Giới hạn |
| --- | --- |
| Một tin nhắn | 24.000 ký tự, một tệp đính kèm 60.000 ký tự. Trên máy Windows gọi tên bao nhiêu AI cũng được, trên VPS tối đa 4 |
| Một lượt trên máy Windows | Không giới hạn số lượt AI. Một AI gửi y một câu trả lời 4 lần liền thì Hub cho chốt. Mức Nhanh giữ 8 lượt |
| Một lượt trên VPS | 10 lượt AI cho một người, 12 cho hai người, 16 cho ba hoặc bốn người. Mỗi lần người dùng nhắn thêm được cộng một lượt, tối đa 10 lần |
| Người làm cùng lúc | Trên máy Windows theo **Số AI chạy cùng lúc**, mặc định không giới hạn, giãn ra khi bộ nhớ trống còn khoảng 2 GB. Trên VPS 4 người, 3 người trên một tài khoản, 6 trợ lý |
| Thời gian | 25 phút cho một phòng, 8 phút cho một câu trả lời. Phần sửa tệp mức suy luận cao được lâu hơn |
| Chạy song song | 3 lượt mỗi người, 4 lượt trên cả VPS, 2 lượt trên một máy Windows |
| Tệp dự án trên VPS | 600 tệp, 3 MB, mỗi tệp 400 KB, chỉ mã và văn bản |
| Tài khoản và máy | 30 tài khoản AI, 12 phiên không ghi nhớ và 12 máy Windows mỗi người |
| Dữ liệu trên web | 2 GB mỗi thành viên, quản trị viên không giới hạn |
| Kiểm thử | Chỉ `node --test`, tối đa 120 giây mỗi bài |

Bản sao hằng ngày giữ 14 ngày cho dữ liệu đăng nhập và 30 ngày cho cuộc trò chuyện. Các bản này nằm cùng VPS nên chưa bảo vệ khi mất cả VPS.
