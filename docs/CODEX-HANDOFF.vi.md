# Bàn giao AI Memory Hub 2.0 từ laptop sang PC Windows

Cập nhật ngày 22/12/2026. Mốc trước là `6827120`, khi dự án chủ yếu dùng Hybrid cục bộ. Bản này bổ sung Finora Web, tiện ích Windows, nhóm Agent và quy trình duyệt thay đổi. Các chỉ dẫn cũ về việc chưa mở web công khai và chưa thử AI thật đã hết hiệu lực.

## Prompt cho phiên Codex trên PC

Sao chép nguyên khối sau vào Codex khi đã mở đúng repo trên PC.

```text
Tiếp tục phát triển AI Memory Hub 2.0 trên PC chính của mình. Giao tiếp bằng tiếng Việt. Đọc toàn bộ docs/CODEX-HANDOFF.vi.md, sau đó đọc README.md, docs/FINORA-WEB.vi.md, docs/HUONG-DAN.vi.md, docs/NGHIEM-THU.vi.md và hướng dẫn của repo nếu có. Khi tài liệu khác nhau, kiểm tra mã ở HEAD và phân biệt Finora Web với Hub Windows cũ.

Kiểm tra trạng thái Git, nhánh và commit trước khi sửa. Bảo toàn mọi thay đổi, hồ sơ, khóa và kho dữ liệu trên PC. Nếu PC còn ở mốc cũ và cây làm việc sạch, cập nhật main bằng fast-forward. Nếu có nhánh riêng hoặc lịch sử phân kỳ, báo rõ và dùng bản sao riêng để kiểm tra. Không reset, clean, ép push, tự gộp kho hay khởi tạo lại tài khoản.

Ưu tiên trải nghiệm trên https://memory.finora.io.vn, giữ nguyên Phòng làm việc đa Agent. Nhân viên dùng email và mật khẩu. Tất cả thao tác của người dùng cần thực hiện được qua giao diện. Giữ lựa chọn theo tên tài khoản, biểu tượng, model, suy luận, Fast, hạn mức và phân quyền theo dự án. Phối hợp với Gemini qua Antigravity để phản biện và kiểm thử bằng dữ liệu mẫu khi công cụ sẵn sàng. Phân biệt rõ kết quả thật và mô phỏng.

Hãy chủ động kiểm tra bản vừa pull, build và chạy các bộ thử an toàn. Tiếp theo ưu tiên xác minh PC và laptop đồng bộ hai chiều, xử lý mất mạng, xung đột, đổi kho, quyền trên máy đích và độ ổn định của Làm việc nhóm. Tái hiện lỗi, sửa trong repo, thêm kiểm thử hồi quy rồi báo bằng chứng. Giữ luồng nhóm tự lập kế hoạch, xin duyệt một lần cho phạm vi cụ thể, sửa bản nháp, chạy kiểm thử, phản biện rồi mới lưu. Không bắt người dùng chuyển sang Giao từng việc.

Không hỏi lại những lựa chọn đã chốt. Chỉ dùng dữ liệu và quyền đã cấp cho công việc hiện tại. Không tự mở nguồn thu nhận, đọc hội thoại thật, gọi tài khoản trả phí, sử dụng lại phê duyệt QA cũ, sửa dữ liệu thật, thay cấu hình dịch vụ, triển khai lên VPS hay push khi chưa có yêu cầu tương ứng. Không yêu cầu gửi mật khẩu, token, khóa hoặc tệp kết nối qua chat. Không cần triển khai lại để đổi máy.
```

## Những gì chuyển theo Git

- Repo `thanhtuyen662002/AI-Memory-Hub`, nhánh `main`. Mã nguồn, tài liệu, cấu hình build và kiểm thử được chuyển cùng nhau. Trên PC, kiểm tra `git status --short --branch`, `git remote -v` tại máy và `git log -1 --oneline`. Không đưa URL chứa thông tin xác thực vào báo cáo. Nếu đang ở `main` sạch và đúng remote, dùng `git pull --ff-only origin main`.
- Git không mang theo `.local`, gói build, cơ sở dữ liệu, model tải về, hồ sơ Windows, khóa, phiên trình duyệt hoặc kết nối SSH. Giữ nguyên các thư mục dữ liệu PC. Pull mã không tự đăng nhập, hợp nhất hay sao chép kho.
- Bản web đã chạy tại [memory.finora.io.vn](https://memory.finora.io.vn/). Trình duyệt trên PC có thể dùng ngay. Chỉ cần khởi động lại tiến trình Windows khi thực sự cần dùng mã cục bộ mới, sau khi lưu công việc và kiểm tra không có lượt chạy.

## Ba cách dùng cần phân biệt

| Nơi làm việc | Mở bằng | Dữ liệu và quyền |
| --- | --- | --- |
| Finora Web | Trang HTTPS, đăng nhập tài khoản đã kích hoạt | Hội thoại và dự án theo tài khoản. Dùng cùng tài khoản trên hai máy để tiếp tục làm việc. Không phân phát SSH cho nhân viên. |
| Máy Windows ghép với Finora | Đồng bộ tệp → Tải Hub Windows, mở `Finora-Windows.cmd`, chọn một thư mục trống, bấm Đồng bộ rồi Cho phép trên web | Dùng CLI hoặc thư mục cục bộ khi cần. Máy đích phải đang chạy, đã cấp quyền thư mục và duyệt việc có quyền ghi hoặc kiểm thử. Có thể thu hồi phiên. |
| Hub Windows độc lập trước đây | `Open-Hub.vbs`, trình duyệt cục bộ tại `127.0.0.1:47830` | Có khóa kho và cơ chế đồng bộ riêng. Bảo toàn hồ sơ cũ. Xem hướng dẫn ghép trực tiếp, khôi phục, đổi kho và hợp nhất trong `docs/HUONG-DAN.vi.md`. |

**Kho cũ trên PC và kho laptop.** Nếu cần dùng chung kho cũ, chủ kho đang mở được kho chính có thể bật khôi phục qua giao diện. SSH chỉ cho phép kết nối, không tự giải mã kho. Hợp nhất thực hiện trên laptop có cả hồ sơ riêng và hồ sơ kho chính được ghép trực tiếp. Xem trước, sao lưu và kiểm tra trùng lặp, xung đột trước khi xác nhận. Không có bước tự động đưa kho cũ sang kho Finora Web. Giữ nguồn thu nhận trên PC ở trạng thái người dùng đã chọn.

**Tiện ích đăng nhập Codex.** `Finora-Codex.exe` là tiện ích một tệp cho bước đăng nhập trên Windows, tách biệt với hai trình khởi chạy trên. Bản này chưa ký số. Không tắt bảo vệ Windows. Tùy quyền workspace có thể dùng Device Code, Codex Access Token hoặc tiện ích đăng nhập trình duyệt. Tôn trọng chính sách ChatGPT Business. Không dùng chung thông tin xác thực và không tự chuyển sang API tính phí.

## Chức năng hiện hành

- Sau đăng nhập mở Phòng làm việc của Hub 2.0. Tài khoản có lời mời, mật khẩu tối thiểu 10 ký tự, xác minh hai bước, thu hồi phiên, ghi chú cá nhân và chia sẻ bản sao có chủ đích. Quản trị thành viên cần xác minh hai bước.
- Mỗi người có các hồ sơ AI riêng. Có thể dùng nhiều tài khoản cùng hãng trong một chat. Đổi tên ở Trung tâm Hybrid → Tài khoản AI. Trong Dự án → AI cho bản VPS, hồ sơ sẵn sàng mặc định được bật và có thể tắt riêng. Chọn theo `@` để khóa đúng hồ sơ. Tên có biểu tượng được giữ và tô nổi bật. Vòng hạn mức theo dữ liệu nhà cung cấp hỗ trợ rê chuột và chạm.
- Cấu hình model, mức suy luận và Fast tùy tài khoản, dự án và nhà cung cấp. Mặc định người phân công chọn model và mức suy luận theo độ khó, có thể tắt trong Model và suy luận. Phân biệt cấu hình yêu cầu với model thực tế được báo về. Gần đây → … cho phép đổi tên, xóa chat. Khi bị gián đoạn, kiểm tra Hoạt động VPS trước khi đối soát. Không chạy lại bước ghi chỉ vì mất phản hồi.
- Trình duyệt tự cập nhật hội thoại và ghi chú. Trên trình duyệt, tệp dự án VPS cần so sánh và xác nhận trong Trung tâm Hybrid → Đồng bộ tệp. Hub Windows của Finora dùng một thư mục đồng bộ chung cho mọi dự án (`agent/root.mjs`), xem `docs/FINORA-WEB.vi.md`. Hub Windows độc lập vẫn bật theo từng dự án. Bản sao chia sẻ cũng không tự cập nhật theo bản gốc.

## Đồng bộ thư mục hai chiều (22/12/2026, đã triển khai lên VPS)

- Mã ở `agent/mirror.mjs`, giao diện ở `src/mirror.tsx`. Trạng thái lưu trong `mirror.json` của hồ sơ Windows. Mỗi tệp giữ mã băm của lần gần nhất hai bên giống nhau. Chỉ chép khi đúng một bên đổi.
- Hai bên cùng đổi, tệp bị xóa, lần đầu khác nội dung hoặc hơn 25 tệp đã đồng bộ cùng đổi thì chờ người dùng. Không tự lan truyền việc xóa và không xóa tệp trên đĩa. Luôn lưu bản mã hóa trước khi ghi. Bản tự lưu chỉ bị dọn khi vừa nằm ngoài 200 bản mới nhất vừa quá 30 ngày.
- Hub Windows quét mỗi 10 giây khi đã mở khóa và không có lượt chạy trên máy. Lượt VPS đồng bộ trước và từ chối chạy nếu còn tệp chờ chọn.
- Web hiển thị số tệp và số tệp cần chọn của từng máy. Phần này cần triển khai `server/bridge.mjs` mới có dữ liệu. Máy chủ cũ bỏ qua trường mới, đồng bộ tệp vẫn chạy.
- Quyền chạy của một cuộc trò chuyện được xếp theo số thứ tự trên máy chủ thay cho đồng hồ từng máy. Trước đó, một máy chạy nhanh 5 phút có thể làm hội thoại bị khóa mà không đối soát được.
- Mất mạng tới 90 giây khi VPS đang chạy không còn làm hỏng lượt. Hub không gửi lại lệnh bắt đầu. Nếu bấm Dừng ngay sau khi VPS đã lưu, Hub báo đúng là đã lưu.

## Ghi nhớ đăng nhập (22/12/2026)

- Người dùng tự chọn khi đăng nhập. Phiên ghi nhớ kéo dài 30 ngày và lưu ở bảng riêng `remembered`, không đổi bảng `sessions` để bản web cũ vẫn chạy được nếu phải quay lui.
- Trình duyệt giữ khóa kho đã mã hóa trong `localStorage`, máy chủ giữ chìa mở. Không lưu mật khẩu, không gửi bản khóa đã mã hóa đó lên máy chủ. Bài thử ở `tests/remember-ui.mjs` và `tests/enterprise.test.mjs`.

## Làm việc nhóm đã triển khai

1. Trên web chọn Oracle VPS, mở **Làm việc nhóm**, chọn 2–4 tài khoản khác nhau. Người đầu tiên là trưởng nhóm. Hoặc nhập tên qua gợi ý `@` rồi chọn chế độ nhóm. Mặc định chỉ thảo luận.
2. Khi nhóm có Codex, bật **Tự phân công, sửa và kiểm thử**. Ví dụ trong dự án mẫu có sẵn mã và bài thử, chọn Mochi trước Mây rồi gửi “Sửa hàm sum để cộng đúng hai số. Giữ nguyên bài kiểm thử và kiểm tra cả số âm.” Không dùng dự án thật làm mẫu.
3. Trưởng nhóm lập kế hoạch chỉ đọc. Nếu nhóm có API tính phí, Hub xin phép riêng trước khi gọi. Kế hoạch chọn một Codex soạn sửa đổi và tất cả thành viên khác phản biện. Người dùng xem dự án, phiên bản, người sửa, người phản biện, tối đa 12 đường dẫn, quyền thử lại rồi **Duyệt và chạy** hoặc **Dừng**. Thời hạn chờ duyệt 5 phút.
4. Các Agent chỉ đọc hệ thống tệp. Hub áp thay đổi dạng đoạn cũ và đoạn mới lên bản nháp khi đường dẫn được duyệt và đoạn cũ khớp duy nhất. Không xóa tệp, không sửa kiểm thử có sẵn hay cấu hình gói được bảo vệ. Giới hạn từ số thành viên cộng một đến 8 lượt AI. Nếu đủ số thành viên cộng hai, cho phép sửa lỗi kiểm thử và chạy lại tối đa một lần.
5. Chạy `node --test` trong môi trường cách ly không mạng. Cần ít nhất một bài đạt, không có bài lỗi, bị bỏ qua, bị hủy hoặc chờ làm. Người phản biện đọc thay đổi và kết quả. Chỉ lưu bản đã kiểm thử khi mọi người đồng ý, phiên bản gốc còn đúng và chưa bị hủy. Phản hồi sai định dạng, mất phiên hoặc thiếu kết luận đều phải giữ nguyên bản gốc. Chưa hỗ trợ tùy ý chạy lệnh do AI đề xuất.

## Bản đồ mã

| Phần | Nơi bắt đầu |
| --- | --- |
| Web, xác thực, phiên, phòng từng người | `enterprise/app.jsx`, `enterprise/service.mjs`, `enterprise/http.mjs`, `enterprise/rooms.mjs`, `enterprise/build.mjs` |
| Giao diện chat, chọn Agent, cấu hình, hạn mức | `src/work.tsx`, `src/mentions.mjs`, `src/agent-tags.tsx`, `src/hybrid.tsx`, `src/models.tsx`, `src/crew.tsx`, `src/layout.css` |
| Điều phối, quyền, đồng bộ và lịch sử | `agent/hub.mjs`, `agent/hybrid.mjs`, `agent/planner.mjs`, `agent/log.mjs`, `server/ledger.mjs` |
| Phòng làm việc chung, trợ lý phụ, nhắn khi đang chạy | `server/crew.mjs`, `server/codex-live.mjs`, `agent/crew-work.mjs` |
| Kế hoạch nhóm, duyệt, chạy và lưu | `agent/team-plan.mjs`, `agent/team-work.mjs`, `server/team-build.mjs`, `server/engine.mjs`, `server/sandbox.mjs`, `server/files.mjs` |
| Hồ sơ AI, đăng nhập và tiện ích Windows | `server/profile-routing.mjs`, `server/browser-login.mjs`, `server/codex-token.mjs`, `agent/models.mjs`, `windows/codex/`, `ops/Build-Codex.ps1` |
| Phục hồi và chuyển kho cũ | `agent/direct.mjs`, `agent/vault-recovery.mjs`, `agent/vault-switch.mjs`, `agent/merge-plan.mjs`, `agent/merge.mjs` |
| Hồi quy | `tests/crew.test.mjs`, `tests/crew-ui.mjs`, `tests/team.test.mjs`, `tests/team-build.test.mjs`, `tests/account-ui.mjs`, `tests/enterprise-ui.mjs`, `tests/rooms.test.mjs`, `tests/handoff.test.mjs`, `tests/merge.test.mjs` |

## Phòng làm việc chung (22/12/2026, đã triển khai lên VPS)

- Codex trên VPS chạy bằng `codex app-server`, giữ một phiên cho mỗi người trong suốt lượt chạy. Nhờ vậy tin nhắn chen được vào lượt đang chạy. Antigravity chạy một tiến trình cho mỗi lượt.
- Trong phòng, mọi Agent chỉ đọc. Yêu cầu sửa tệp chuyển thành kế hoạch, vẫn cần người dùng duyệt, kiểm thử và phản biện độc lập.
- Các model GPT-6 cần `codex-code-mode-host`. Bộ cài CLI trước đây bỏ sót tệp này nên Codex trên VPS không dùng được công cụ đọc tệp. Bản này tự tải bổ sung đúng phiên bản và đối chiếu mã băm khi `finora-engine` khởi động.
- `HUB_SHOTS` trỏ tới một thư mục có sẵn để các bài giao diện lưu ảnh chụp.

## Kiểm tra một bản pull mới

Dành cho Codex thực hiện trong PowerShell 7 trên Windows với Node.js 24, npm và Edge. Cần OpenSSH Client khi thử chức năng Windows dùng SSH. Nếu có hồ sơ thật đang chạy, thực hiện trong bản sao sạch, dùng thư mục dữ liệu tạm riêng cho tiến trình kiểm thử. Không dừng ứng dụng đang dùng hoặc thay đổi biến môi trường toàn máy.

```powershell
git status --short --branch
git log -1 --oneline
node --version
npm.cmd ci --ignore-scripts
npm.cmd run build
npm.cmd test
npm.cmd run test:web
```

- `npm.cmd ci` tạo lại `node_modules`. Chạy trong bản sao phát triển có thể cài lại. Không bỏ qua mã lỗi từng lệnh. Khi khoanh vùng nhóm, chạy `node --test tests/team.test.mjs tests/team-build.test.mjs`.
- `test:web` dựng bản web rồi chạy kiểm thử dịch vụ và Edge với dữ liệu mẫu. Kiểm tra giao diện hẹp, phím Tab, gợi ý @, hộp duyệt, trạng thái dừng và kết quả sau tải lại. Muốn thử app Windows cục bộ có thể dùng `npm.cmd run e2e:local` khi cổng 47830 còn trống. Bộ `npm.cmd run e2e` có thể thao tác trên hồ sơ đang dùng. Không tự bật `HUB_ARM_TEST=1`.
- Kiểm tra model E5 được bỏ qua nếu không có `model_quantized.onnx`. Báo đúng trạng thái này. Bản web thông thường build được khi chưa có `.local/Finora-Codex.exe`. Nếu cần thử gói phát hành đầy đủ, xem thứ tự tạo gói và nhúng mã băm trong `ops/web/Deploy-Web.ps1`. Không chạy script triển khai để kiểm tra cục bộ.

## Kết quả thực tế tại thời điểm bàn giao

- Máy laptop đã chạy kiểm tra TypeScript, build, 110 bài Node đạt trên 111, một bài E5 bỏ qua do thiếu model. Có 18 bài riêng về kế hoạch, quyền duyệt, sửa bản nháp, kiểm thử, hủy và xung đột phiên bản. Đã thử giao diện Edge bằng hồ sơ thử, bao gồm kiểm tra bố cục 16 kích thước, axe, nhiều tài khoản và hai phiên trình duyệt. Đã sửa nút duyệt bị khuất ở chiều rộng 390 px.
- Đã phối hợp Gemini qua Antigravity. Lần thử đầu Mây chỉ mô tả bản sửa vì công cụ ghi lỗi. Đã chuyển sang cho Hub áp dụng thay đổi có cấu trúc. Lần sau hai bài kiểm thử đạt nhưng Mochi không trả kết luận đầy đủ nên Hub không lưu. Đã tách phiên Antigravity bằng `--no-server` và tắt mở rộng slash command trong bước phản biện nhóm. Chưa đủ dữ liệu để khẳng định nguyên nhân gốc của lỗi gián đoạn.
- Lượt thật cuối dùng hai tài khoản Mây (Codex) và Mochi (Antigravity) qua bộ máy xử lý trên VPS, trong dự án QA riêng. Mochi lập kế hoạch, Mây đổi `a - b` thành `a + b` trong `sum.mjs`. Hai bài kiểm thử số dương và âm đạt, Mochi đồng ý. Đã đọc lại tệp lưu trên VPS, đối chiếu mã phiên bản khớp bản kiểm thử và xác nhận `sum.test.mjs` không đổi. Đã dọn cả hai tệp mẫu. Phê duyệt này đã sử dụng xong.
- Phân biệt bài thử giao diện mô phỏng với lượt chạy thật. Lượt thật dùng dịch vụ xử lý nội bộ và phiên Hub QA tách riêng, chưa phải một lượt bấm xuyên suốt bằng tài khoản sản xuất trên trình duyệt của người dùng. Chưa xác minh hai máy vật lý cùng lúc.
- Phiên bản web đang chạy từ 22/12/2026 là `/opt/finora-web/releases/20261222081419`, dựng từ commit `2cbc818`. Bản ngay trước đó là `20261222074539`. Ba dịch vụ `finora-web`, `finora-engine`, `finora-https` hoạt động. `app.js` và `app.css` qua HTTPS trả 200 và khớp bản dựng. Không suy đoán phiên bản này vẫn là mới nhất khi tiếp tục.

- Khi gọi Gemini phản biện trên PC, model mặc định của `agy` nhiều lần dừng im lặng sau khi đọc tệp dù còn hạn mức. Cách đã chạy được: thêm `--no-server --disable-slash-commands --model gemini-4-hydrogen-medium` và đưa mã nguồn vào thẳng yêu cầu. Mã thoát 0 không có nghĩa là đã có câu trả lời.
- Kiểm tra trên PC ngày 22/12/2026 được ghi ở đầu `docs/NGHIEM-THU.vi.md`.

## Ưu tiên tiếp theo trên PC

1. Kiểm tra bản pull sạch. Xác minh đăng nhập web bình thường khi được cấp phiên. Thử từ PC sang laptop và ngược lại bằng dự án mẫu. Theo dõi tạo chat, đổi tên, đóng mở lại, phản hồi, xung đột phiên bản và tránh gửi lặp khi kết nối lại. Nếu thiếu máy thứ hai, dùng hai phiên trình duyệt và nêu giới hạn.
2. Xác minh quyền theo dự án, đổi tên hoặc tắt một tài khoản khi chờ duyệt, duyệt trễ, dừng, lỗi CLI, tệp thay đổi sau duyệt và mất mạng sát thời điểm lưu. Quan sát chi phí và độ trễ từng bước. Không tự gửi lại yêu cầu chưa rõ kết quả, không cho phép bỏ qua phản biện. Khi cần dùng tài khoản thật, xác nhận phạm vi, dự án mẫu và chi phí trước.
3. Kiểm tra giao nhận việc với máy Windows đã ghép. Thử thu hồi quyền thư mục, hai máy sửa trùng, tắt một máy rồi kết nối lại. Kiểm tra cả điều hướng trực tiếp `#hybrid`, tải lại khi đã khóa và mở từ nút. Phiên PC cũ từng ghi nhận một lần hết thời gian chờ, cần tái hiện trước khi kết luận.
4. Thử đồng bộ thư mục hai chiều trên PC và laptop thật bằng dự án mẫu, rồi mới dùng cho dự án chính. Cân nhắc nhận biết đổi nhánh Git. Hub Windows của Finora chỉ kết nối một lần và dùng một thư mục chung, cần xác nhận thêm giữa PC, laptop thật và sau khi khởi động lại máy. Không nhầm đồng bộ hội thoại với quyền sửa thư mục PC. Nếu cần ngôn ngữ hoặc bộ kiểm thử khác Node.js, thiết kế danh sách lệnh được phép và giao diện duyệt trước.

## Vận hành và giới hạn

- Dịch vụ Finora công khai qua HTTPS cổng 443. Giữ dịch vụ web nội bộ, engine và hệ thống Hybrid cũ ở phạm vi riêng. Không sửa DNS, tường lửa, khóa hay dịch vụ cũ chỉ để đổi máy.
- Quy trình web ở `ops/web/`. Khi có yêu cầu cập nhật, kiểm tra không có lượt chạy, bảo toàn dữ liệu và khả năng quay lui, không dùng lại tham số khởi tạo quản trị viên. `ops/Deploy.ps1` thuộc hệ thống Hybrid cũ. Đọc phần vận hành trong `docs/FINORA-WEB.vi.md` trước khi đụng tới hạ tầng.
- Không commit bất kỳ khóa, mật khẩu, thông tin mời, token, tệp .aimh, .aimember, cơ sở dữ liệu hay gói cài đặt nào. Không gửi dữ liệu thật cho mô hình phản biện. Bản sao tại chỗ trên VPS chưa bảo vệ trước sự cố mất toàn bộ VPS.
