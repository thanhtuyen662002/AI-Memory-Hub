# Bàn giao AI Memory Hub 2.0

Tài liệu dành cho người hoặc AI phát triển tiếp dự án. Hệ thống hoạt động thế nào nằm trong [ARCHITECTURE.vi.md](ARCHITECTURE.vi.md). Các mục có ngày ghi lại kết quả của ngày đó, tên màn hình trong đó có thể đã đổi.

## Prompt cho phiên Codex trên PC

Sao chép nguyên khối sau vào Codex khi đã mở đúng repo trên PC.

```text
Tiếp tục phát triển AI Memory Hub 2.0 trên PC chính của mình. Giao tiếp bằng tiếng Việt. Đọc toàn bộ docs/CODEX-HANDOFF.vi.md, sau đó đọc docs/ARCHITECTURE.vi.md, README.md, docs/FINORA-WEB.vi.md, docs/HUONG-DAN.vi.md, docs/NGHIEM-THU.vi.md và hướng dẫn của repo nếu có. Khi tài liệu khác nhau, kiểm tra mã ở HEAD và phân biệt Finora Web, Hub Windows đã ghép và Hub cá nhân có trước.

Kiểm tra trạng thái Git, nhánh và commit trước khi sửa. Bảo toàn mọi thay đổi, hồ sơ, khóa và dữ liệu trên PC. Nếu PC còn ở mốc cũ và cây làm việc sạch, cập nhật main bằng fast-forward. Nếu có nhánh riêng hoặc lịch sử phân kỳ, báo rõ và dùng bản sao riêng để kiểm tra. Không reset, clean, ép push, tự gộp dữ liệu hay khởi tạo lại tài khoản.

Ưu tiên trải nghiệm trên https://memory.finora.io.vn. Chỉ có hai nơi: Phòng làm việc nhiều AI và hộp Cài đặt. Không thêm màn hình mới. Mọi việc cần ít bước, mỗi nút phải có tác dụng. Nhân viên dùng email và mật khẩu. Tất cả thao tác của người dùng cần thực hiện được qua giao diện. Giữ lựa chọn theo tên tài khoản, biểu tượng, model, suy luận, Fast, hạn mức và quyền theo dự án. Phối hợp với Gemini qua Antigravity để phản biện và kiểm thử bằng dữ liệu mẫu khi công cụ sẵn sàng. Phân biệt rõ kết quả thật và mô phỏng.

Hãy chủ động kiểm tra bản vừa pull, build và chạy các bộ thử an toàn. Tái hiện lỗi, sửa trong repo, thêm kiểm thử hồi quy rồi báo bằng chứng. Khi sửa tệp dự án của người dùng, giữ đúng thứ tự: kế hoạch nêu tên tệp, duyệt một lần, viết bản nháp, chạy kiểm thử, phản biện rồi mới lưu. Không bỏ qua duyệt hay phản biện. Đọc mục "Thiết kế lại giao diện và luồng làm việc" trước khi đổi giao diện, và mục "Không được xóa" trước khi bỏ một thao tác hay một tệp.

Không hỏi lại những lựa chọn đã chốt trong tài liệu này. Chỉ dùng dữ liệu và quyền đã cấp cho công việc hiện tại. Không tự mở nguồn thu nhận, đọc hội thoại thật, gọi tài khoản trả phí, sử dụng lại phê duyệt QA cũ, sửa dữ liệu thật, thay cấu hình dịch vụ, triển khai lên VPS hay push khi chưa có yêu cầu tương ứng. Không yêu cầu gửi mật khẩu, token, khóa hoặc tệp kết nối qua chat. Không cần triển khai lại để đổi máy.
```

## Những gì chuyển theo Git

- Repo `thanhtuyen662002/AI-Memory-Hub`, nhánh `main`. Mã nguồn, tài liệu, cấu hình build và kiểm thử được chuyển cùng nhau. Trên PC, kiểm tra `git status --short --branch`, `git remote -v` tại máy và `git log -1 --oneline`. Không đưa URL chứa thông tin xác thực vào báo cáo. Nếu đang ở `main` sạch và đúng remote, dùng `git pull --ff-only origin main`.
- Git không mang theo `.local`, gói build, cơ sở dữ liệu, model tải về, hồ sơ Windows, khóa, phiên trình duyệt hoặc kết nối SSH. Giữ nguyên các thư mục dữ liệu PC. Pull mã không tự đăng nhập, hợp nhất hay sao chép kho.
- Bản web đang chạy tại [memory.finora.io.vn](https://memory.finora.io.vn/). Trình duyệt trên PC dùng được ngay. Chỉ mở lại Hub trên máy khi cần dùng mã mới, sau khi lưu công việc và kiểm tra không có lượt chạy.

## Ba cách dùng cần phân biệt

| Nơi làm việc | Mở bằng | Dữ liệu và quyền |
| --- | --- | --- |
| Finora Web | Trang HTTPS, đăng nhập tài khoản đã kích hoạt | Cuộc trò chuyện và dự án theo tài khoản. Dùng cùng tài khoản trên hai máy để tiếp tục làm việc. Không phân phát SSH cho nhân viên. |
| Hub Windows, máy đã ghép với Finora | Trên web mở Cài đặt → Đồng bộ → Thêm máy, tải và mở `Cai-Hub-Windows.exe`. Chọn một thư mục trống, bấm Đồng bộ rồi Cho phép trên web. | Một thư mục đồng bộ cho mọi dự án. Đăng nhập AI, nhắn tin, duyệt và hoàn tác như trên web, nhưng AI chạy trên máy đó. VPS giữ bộ nhớ chung. Việc gửi từ web tới máy này chỉ để hỏi, và chỉ chạy khi máy đã bật "Nhận việc từ web". Ngắt kết nối được từ web hoặc tại máy. |
| Hub cá nhân, có trước Finora Web | `Open-Hub.vbs`, trang cục bộ tại `127.0.0.1:47830` | Có khóa, tài khoản và dữ liệu riêng, nối VPS bằng SSH. Bảo toàn hồ sơ cũ. Cách ghép trực tiếp, khôi phục, đổi Hub và hợp nhất nằm trong `docs/HUONG-DAN.vi.md`. |

**Hub cá nhân trên PC và laptop.** Muốn dùng chung dữ liệu, chủ của Hub chính bật khôi phục qua giao diện. SSH chỉ cho phép kết nối, không tự giải mã dữ liệu. Hợp nhất thực hiện trên laptop có cả hồ sơ riêng và hồ sơ chính được ghép trực tiếp. Xem trước, sao lưu và kiểm tra trùng lặp trước khi xác nhận. Không có bước tự động đưa dữ liệu của Hub cá nhân sang Finora Web.

**Tiện ích đăng nhập Codex.** `Finora-Codex.exe` là tiện ích một tệp cho bước đăng nhập trên Windows, tách biệt với hai trình khởi chạy trên. Tệp này chưa ký số. Không tắt bảo vệ Windows. Tùy quyền workspace có thể dùng Device Code, Codex Access Token hoặc tiện ích đăng nhập trình duyệt. Tôn trọng chính sách ChatGPT Business. Không dùng chung thông tin xác thực và không tự chuyển sang API tính phí.

## Chức năng hiện hành

- **Phòng làm việc** mở ngay sau khi đăng nhập. Bên trái là dự án và cuộc trò chuyện, giữa là cuộc trò chuyện đang mở, bên phải là "Ghi nhớ". Mọi thứ khác nằm trong hộp **Cài đặt**: Tài khoản AI, Dự án & tệp, Đồng bộ, Nhập hội thoại, Giao diện, Bảo mật, Thành viên (quản trị viên) và Máy chủ. Trên máy Windows có thêm Hội thoại trên máy này, Công cụ AI trên máy, Sao lưu và khởi động.
- **Tài khoản web** cần lời mời. Mật khẩu tối thiểu 10 ký tự. Có xác minh hai bước, danh sách nơi đang đăng nhập và sáng, tối theo lựa chọn của người dùng. Quản lý thành viên cần xác minh hai bước.
- **Tài khoản AI.** Mỗi người nối tài khoản riêng, có thể nhiều tài khoản cùng hãng. Đổi tên và biểu tượng, xem hạn mức, bật hoặc tắt theo dự án trong Cài đặt → Tài khoản AI. Gọi tên bằng `@` thì đúng tài khoản đó làm, Hub không tự thay bằng tài khoản khác.
- **Model và mức suy luận.** Mặc định người phân công tự chọn theo độ khó. Người dùng tắt hoặc chọn riêng ngay ở khung soạn tin. Tốc độ "Nhanh" (Fast) chỉ có ở Codex.
- **Cuộc trò chuyện** đổi tên, xóa, tìm kiếm được. Trang tự nhận phần mới. Lượt bị gián đoạn không tự chạy lại. Engine khởi động lại thì lượt đang dở kết thúc với thông báo rõ và bản nháp được giữ.
- **Tệp dự án trên VPS** thêm, tải lên và xem trong Cài đặt → Dự án & tệp. Trên máy Windows, tệp đi qua thư mục đồng bộ (`agent/root.mjs`). Hub cá nhân còn bật đồng bộ theo từng dự án có thư mục riêng.

## Đồng bộ thư mục hai chiều

- Mã ở `agent/mirror.mjs` và `agent/root.mjs`. Giao diện ở `src/settings-sync.tsx` và `src/sync-choices.tsx`. Trạng thái lưu trong `mirror.json` của hồ sơ Windows. Mỗi tệp giữ mã băm của lần gần nhất hai bên giống nhau. Chỉ chép khi đúng một bên đổi.
- Hai bên cùng đổi thì chờ người dùng chọn. Hơn 25 tệp chung cùng đổi ở một bên, hoặc cả thư mục bị làm trống, thì Hub giữ lại và hỏi trước.
- Việc xóa truyền đi trong thư mục đồng bộ khi bên kia chưa sửa tệp đó. Dự án có thư mục riêng của Hub cá nhân thì không tự truyền việc xóa. Luôn lưu bản mã hóa trước khi ghi đè hoặc xóa. Bản tự lưu chỉ bị dọn khi vừa nằm ngoài 200 bản mới nhất vừa quá 30 ngày.
- Hub trên máy so tệp mỗi 10 giây. Một lượt chạy trên máy chỉ tạm dừng dự án đang dùng. Tệp chờ chọn chỉ chặn việc sửa tệp, không chặn câu hỏi.
- Web hiện trạng thái đồng bộ của từng máy, cả máy đang tắt. "Đồng bộ ngay" trên web đợi các máy hỏi lại, tối đa 25 giây.
- Quyền chạy của một cuộc trò chuyện được xếp theo số thứ tự trên máy chủ, không theo đồng hồ từng máy.
- Mất mạng ngắn khi VPS đang chạy không làm hỏng lượt. Hub không gửi lại lệnh bắt đầu. Nếu bấm Dừng ngay sau khi VPS đã lưu, Hub báo đúng là đã lưu.

## Ghi nhớ đăng nhập (22/12/2026)

- Người dùng tự chọn khi đăng nhập. Phiên ghi nhớ kéo dài 30 ngày và lưu ở bảng riêng `remembered`, không đổi bảng `sessions` để bản web cũ vẫn chạy được nếu phải quay lui.
- Trình duyệt giữ khóa dữ liệu đã mã hóa trong `localStorage`, máy chủ giữ chìa mở. Không lưu mật khẩu, không gửi bản khóa đã mã hóa đó lên máy chủ. Bài thử ở `tests/remember-ui.mjs` và `tests/enterprise.test.mjs`.

## Phòng nhiều AI

- Gõ `@` để gọi tối đa 4 AI. Người đầu tiên phụ trách. Không gọi ai thì Hub giữ người phụ trách của tin trước, hoặc chọn một tài khoản đang rảnh và còn trên 20% hạn mức.
- Trong phòng, mọi AI chỉ đọc. Các AI bắt đầu cùng lúc, trừ khi câu của người dùng nói rõ ai làm sau ai (`server/order.mjs`). Chúng nhắn cho nhau và gọi thêm trợ lý. Người dùng nhắn được cho bất kỳ AI nào đang làm.
- Người phụ trách luôn đọc hết câu trả lời của các AI khác trước khi kết luận. Tin gửi riêng cho một AI được trả lời riêng.
- Codex trên VPS chạy bằng `codex app-server` nên tin nhắn chen được vào lượt đang chạy. Antigravity và Claude chạy một tiến trình cho mỗi lượt. Gemini chạy qua API.
- Sau câu trả lời, phiên Codex của người phụ trách được giữ 10 phút (`server/warm.mjs`), tối đa 3 phiên trên cả engine. Phiên chỉ dùng lại cho đúng người, dự án, cuộc trò chuyện và lần đăng nhập đó, khi tệp không đổi và không quy tắc nào bị bỏ.
- Các model GPT-6 cần `codex-code-mode-host`. `server/arm.mjs` tải bổ sung đúng phiên bản và đối chiếu mã băm khi `finora-engine` khởi động.

## Sửa tệp

1. Người dùng yêu cầu trong cuộc trò chuyện. AI phụ trách đọc dự án rồi gửi kế hoạch: tối đa 4 phần, 20 tệp, nêu người viết và người phản biện. Chỉ tài khoản Codex viết.
2. Thẻ duyệt hiện đúng tên tệp. Người dùng bấm **Duyệt và làm** hoặc không duyệt. Kế hoạch chờ không giới hạn thời gian. Nếu tệp đã đổi, Hub không cho chạy kế hoạch cũ.
3. AI không ghi trực tiếp. Hub áp đoạn sửa vào bản nháp khi đường dẫn đã được duyệt và đoạn cũ khớp duy nhất. Không xóa, không đổi tên tệp. `package.json` và bài kiểm thử sẵn có chỉ sửa được khi kế hoạch nêu tên chúng, và thẻ duyệt ghi rõ điều đó. Tệp khóa phiên bản không sửa được.
4. Hub chạy `node --test` trên bản gốc và bản nháp trong vùng cách ly không có mạng. Chỉ lỗi mới chặn việc lưu. Dự án không có bài chạy được thì kết quả ghi rõ là chưa kiểm thử.
5. Người phản biện đọc thay đổi. AI sửa lại khi còn lượt. Khi một bài sẵn có đang hỏng, các bài kiểm thử cũ bị khóa trong lúc sửa lại.
6. Hub lưu khi mọi điều kiện đạt và dự án chưa đổi. Không đạt thì tệp gốc giữ nguyên và có bản nháp để làm tiếp. Mỗi dự án giữ 5 lần lưu để hoàn tác và 3 bản nháp.

## Bản đồ mã

| Phần | Nơi bắt đầu |
| --- | --- |
| Web, đăng nhập, phiên, dữ liệu từng người | `enterprise/app.jsx`, `enterprise/login.jsx`, `enterprise/security.jsx`, `enterprise/members.jsx`, `enterprise/service.mjs`, `enterprise/http.mjs`, `enterprise/rooms.mjs`, `enterprise/build.mjs` |
| Phòng làm việc | `src/room.tsx`, `src/room-state.ts`, `src/feed.tsx`, `src/live.tsx`, `src/composer.tsx`, `src/sidebar.tsx`, `src/panel.tsx`, `src/people.tsx`, `src/models.tsx` |
| Cài đặt | `src/settings.tsx`, `src/settings-accounts.tsx`, `src/settings-connect.tsx`, `src/settings-files.tsx`, `src/settings-upload.tsx`, `src/settings-sync.tsx`, `src/settings-import.tsx`, `src/settings-server.tsx` |
| Trang chỉ có trên máy Windows | `src/local.tsx`, `src/home.tsx`, `src/settings-local.tsx`, `src/sources.tsx`, `src/accounts.tsx` |
| Nút, hộp thoại, màu và cỡ chữ dùng chung | `src/ui.tsx`, `src/ui.css`, `src/theme.css` |
| Dữ liệu, lịch sử, Ghi nhớ | `agent/hub.mjs`, `agent/log.mjs`, `agent/watch.mjs`, `agent/memory.mjs`, `agent/secrets.mjs`, `server/ledger.mjs` |
| Chạy một lượt | `agent/crew-work.mjs`, `agent/vps-run.mjs`, `agent/hybrid.mjs`, `agent/planner.mjs`, `agent/runner.mjs`, `server/engine.mjs` |
| Phòng nhiều AI | `server/room.mjs`, `server/brief.mjs`, `server/crew.mjs`, `server/order.mjs`, `server/reply.mjs`, `server/codex-live.mjs`, `server/warm.mjs` |
| Kế hoạch, duyệt, viết, kiểm thử, lưu | `agent/team-plan.mjs`, `agent/approval.mjs`, `agent/team-work.mjs`, `server/team-build.mjs`, `server/draft.mjs`, `server/saves.mjs`, `server/sandbox.mjs`, `server/files.mjs` |
| Tài khoản AI, đăng nhập và tiện ích Windows | `server/profile-routing.mjs`, `server/browser-login.mjs`, `server/codex-token.mjs`, `server/arm.mjs`, `agent/models.mjs`, `src/sign-in.ts`, `windows/codex/`, `ops/Build-Codex.ps1` |
| Hub Windows và đồng bộ thư mục | `agent/finora.mjs`, `agent/keep.mjs`, `agent/root.mjs`, `agent/mirror.mjs`, `agent/look.mjs` |
| AI chạy trên Hub Windows, và AI mở trực tiếp | `agent/desk.mjs`, `agent/desk-box.mjs`, `agent/desk-run.mjs`, `agent/share.mjs`. Bài thử: `tests/desk.test.mjs`, `tests/share.test.mjs`, `tests/desk-ui.mjs` |
| Phục hồi và hợp nhất Hub cá nhân | `agent/direct.mjs`, `agent/vault-recovery.mjs`, `agent/vault-switch.mjs`, `agent/merge-plan.mjs`, `agent/merge.mjs` |
| Kiểm thử | `tests/*.test.mjs` cho mã, các tệp `tests/*-ui.mjs` cho giao diện. Dòng đầu nhiều tệp ghi việc của nó. |

## Thiết kế lại giao diện và luồng làm việc

Bản web trước có nhiều màn hình chồng nhau: Trung tâm Hybrid, cây kiến thức, Kho cá nhân, Nhóm, Chia sẻ. Đợt thiết kế lại đưa mọi thứ về Phòng làm việc và hộp Cài đặt, để mỗi việc cần ít bước và các AI làm nhanh hơn, đúng hơn. Các quyết định dưới đây vẫn còn hiệu lực.

### Chủ dự án đã chốt

- Chỉ có hai nơi là Phòng làm việc và hộp Cài đặt. Không có tab phía trên. Hạ tầng nằm trong Cài đặt.
- Giữ phòng làm việc nhiều AI. Người phân công chọn model và mức suy luận cho từng việc và gọi thêm trợ lý. Các AI nhắn trực tiếp cho nhau. Chủ dự án nhắn được cho bất kỳ AI nào đang làm.
- Sửa tệp cần một lần duyệt cho đúng các tệp đã nêu. Sau đó viết, kiểm thử, phản biện, đạt hết mới lưu. Không bỏ qua duyệt hay phản biện.
- Mỗi máy có một thư mục đồng bộ và một nút.
- Tài khoản, biểu tượng, model, mức suy luận, Fast, hạn mức và quyền theo dự án đều chọn được trên giao diện.
- Giao diện dùng nút, hộp chọn và hộp thoại của riêng Hub, có sáng và tối. Mỗi nút và mỗi chi tiết phải có tác dụng.

### Đã quyết trong lúc làm

- "Ghi nhớ" thay cho cây kiến thức, danh mục và bình chọn. "Kho cá nhân", "Nhóm" và "Chia sẻ" không còn trên giao diện. Dữ liệu cũ của chúng trên máy chủ được giữ nguyên.
- Chỉ câu do chính người dùng nói được lưu thẳng vào Ghi nhớ. Gợi ý lấy từ câu trả lời của AI hoặc từ tệp nhập phải chờ người dùng đồng ý. Ghi nhớ đã bỏ lấy lại được.
- Kiểm thử của bản nháp được so với bản gốc. Chỉ lỗi mới phát sinh chặn việc lưu. Dự án không có bài kiểm thử vẫn sửa được sau khi phản biện, và kết quả ghi rõ là chưa kiểm thử.
- Một người phản biện là đủ. Chỉ có một tài khoản thì một phiên khác phản biện và kết quả ghi rõ điều đó.
- Chỉ tài khoản Codex viết tệp. AI không xóa và không đổi tên tệp.
- Việc gửi sang máy khác chỉ để hỏi. Muốn sửa tệp thì làm trên VPS rồi đồng bộ về máy.
- Đánh dấu cho chạy kiểm thử ở máy này không phải là đồng ý ở máy khác. Máy nhận việc hỏi lại tại chỗ.
- Bộ lọc khóa và mật khẩu bớt chặn nhầm mã thường và nhận ra nhiều dạng khóa hơn. Tệp mã có tên như `auth.ts` được nhận khi nội dung không có khóa. Tệp bị giữ lại được liệt kê kèm lý do.
- Phòng chỉ đọc không bao giờ bị từ chối vì đồng bộ đang dở. Tệp chờ chọn chỉ chặn việc sửa tệp.
- Thao tác nhạy cảm hỏi mật khẩu ngay tại chỗ. Đổi mật khẩu thì đăng xuất ở mọi nơi. Chưa có cách đặt lại mật khẩu đã quên.
- Phiên Codex của người phụ trách được giữ 10 phút để câu hỏi tiếp theo bắt đầu ngay.
- Hai model `gpt-6.2-astra` và `gpt-6.1-sol` không còn trong danh sách để AI tự chọn. Người dùng vẫn chọn được.
- Claude được làm tới 20 bước trong một lượt. Với khóa API trả phí, một lượt có thể tốn hơn trước.
- Tài khoản "Dự phòng khi hết hạn mức", kể cả loại trả phí, chỉ trả lời khi không ai được gọi tên và mọi tài khoản khác đều hết hạn mức. Kết quả ghi rõ điều đó.
- Đổi hoặc dừng thư mục đồng bộ thì "Nhận việc từ web" cũng tắt. Người dùng phải bật lại.
- Tắt "Lưu hội thoại" rồi bật lại thì những gì nói trong lúc tắt không được chép vào Hub.
- "Đồng bộ ngay" trên web đợi các máy hỏi lại, tối đa 25 giây. Chỉ gỡ được máy đang tắt khỏi danh sách.
- Chỉ quản trị viên đã bật xác minh hai bước cập nhật được các chương trình AI trên VPS.
- Cửa sổ của tiện ích trình duyệt được làm gọn. Ai đang dùng cần tải lại tiện ích một lần.

### Quy ước trong mã

- Chỉ `agent/approval.mjs` biết định dạng của dòng kế hoạch chờ duyệt. Nơi khác dùng hàm `pending` và `card` của tệp này.
- Trang gửi `hub: 2` khi hỏi `info` của engine. Không có trường đó, engine trả lời như bản trước để Hub Windows đã cài vẫn đọc được.
- Lỗi từ engine mang các trường `kind`, `stale` và `account`. Không viết điều kiện dựa trên câu tiếng Việt.
- Tin người dùng nhắn khi AI đang làm giữ khung riêng trong cuộc trò chuyện. Câu trả lời gửi riêng sau kết luận mang `told: true`.
- Câu trả lời đến muộn của một AI luôn được đọc trước khi kết luận. Giữ `tests/crew.test.mjs` đạt khi sửa `server/crew.mjs`.
- Lệnh bắt đầu chỉ gửi một lần. Việc mà engine không còn biết sau khi khởi động lại kết thúc với `lost`. Làm tiếp bản nháp chỉ trong các tệp đã duyệt.
- Sửa một ghi nhớ tạo dòng mới có `replaces`. Dòng cũ không bị sửa.
- Lần nhập hội thoại hoàn tác được, tối đa 1.000 cuộc trò chuyện một lần. Cuộc đã xóa không tự nhập lại vào cùng dự án.
- Trang chờ tin mới bằng một yêu cầu giữ lâu. Yêu cầu đó không được tính là đang bận.
- Sáng hay tối lưu trong một cookie `hub-theme`, để mọi trang của Hub trên cùng máy trông giống nhau.
- Tất cả tệp kiểu nằm chung một trang. Một lớp CSS chỉ được mở đầu bộ chọn trong một tệp.
- Màu và cỡ chữ chỉ khai báo ở `src/theme.css`. Nút và ô chọn chỉ lấy từ `src/ui.tsx`.

### Không được giảm

Duyệt được kiểm tra lại sau khi bấm. Sửa chỉ trong tệp đã duyệt, thay đoạn khớp duy nhất. Bài kiểm thử cũ bị khóa khi sửa lại một bài đang hỏng. Người viết song song không chung tệp. Quyền chạy theo cuộc trò chuyện. Phòng chỉ đọc. Mã truy cập không nằm trong dòng lệnh. Nội dung lưu và hiện ra được che khóa. Câu trả lời không hiện ảnh hay HTML thô. Quyền nhận việc chỉ bật tại máy nhận. Hai bản tệp khác nhau không bị ghi đè. Thay đổi hơn 25 tệp phải hỏi. Có bản mã hóa trước khi ghi đè hoặc xóa. Ghép máy một lần. Mật khẩu không rời trình duyệt. Có nhật ký bảo mật, CSP không cho mã viết trong trang, bản sao hằng ngày.

### Không được xóa

Trang mới không gọi các thao tác sau, nhưng nơi khác còn dùng.

- **Hub Windows đã cài trên máy:** `enroll`, `sync`, `status`, `hybrid`, `logout`, `pulse`, `devices`, `enqueue`, `respond`, `reply`, `withdraw`, `teamSend`, `teamDelete`, `teamList`. `start` kiểu một AI, kiểu `sequence` và kiểu `crew` có `plans`. `poll` không kèm `wait` hay `version`. Hai trường `info.jobs` và `blocked`.
- **Tab web cũ còn mở, dữ liệu "Nhóm" và "Chia sẻ":** `tree`, `branch`, `share`, `feedback`, `review`, `checkpoint`, `reject`, `teamImport`. Ở cổng web là `sync`, `write`, `team`, `share`, `dismiss`.
- **MCP, hook và tiện ích trình duyệt** (`agent/mcp.mjs`, `agent/hook.mjs`, `agent/native.mjs`): `context`, `request`, `status`, `propose`, `webstate`, `webcapture`, `capture`.
- **Tệp dễ tưởng là thừa:** `src/panes.tsx`, `src/agent-tags.tsx`, `src/catalog.ts`, `src/mentions.mjs`.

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

- `npm.cmd ci` tạo lại `node_modules`. Chạy trong bản sao phát triển có thể cài lại. Không bỏ qua mã lỗi từng lệnh. Khi khoanh vùng nhóm, chạy `node tests/run.mjs tests/team.test.mjs tests/team-build.test.mjs`. `tests/run.mjs` đặt mọi tệp tạm vào một thư mục và xóa thư mục đó khi xong, nên hãy dùng nó thay cho `node --test`.
- `npm.cmd run test:web` dựng bản web vào `.local/enterprise` rồi chạy kiểm thử dịch vụ và Edge với dữ liệu mẫu.
- `npm.cmd run e2e:local` thử các trang trên máy Windows bằng Edge. `npm.cmd run e2e` build trước rồi chạy cùng bộ đó. Cả hai dùng hồ sơ tạm, cổng ngẫu nhiên và máy chủ mẫu, không nối vào Hub đang mở. Thêm tên một bộ để chạy riêng, ví dụ `node tests/run.mjs tests/local.mjs mirror-ui`.
- `tests/hybrid-ui.mjs` chỉ gọi engine thật khi `HUB_ARM_TEST=1`. `tests/local.mjs` tự bỏ biến này. Không tự bật.
- `HUB_SHOTS` trỏ tới một thư mục có sẵn để các bài giao diện lưu ảnh chụp.
- Kiểm tra model E5 được bỏ qua nếu không có `model_quantized.onnx`. Báo đúng trạng thái này. Bản web thông thường build được khi chưa có `.local/Finora-Codex.exe`. Nếu cần thử gói phát hành đầy đủ, xem thứ tự tạo gói và nhúng mã băm trong `ops/web/Deploy-Web.ps1`. Không chạy script triển khai để kiểm tra cục bộ.

## Kết quả thực tế tại thời điểm bàn giao

- Máy laptop đã chạy kiểm tra TypeScript, build, 110 bài Node đạt trên 111, một bài E5 bỏ qua do thiếu model. Có 18 bài riêng về kế hoạch, quyền duyệt, sửa bản nháp, kiểm thử, hủy và xung đột phiên bản. Đã thử giao diện Edge bằng hồ sơ thử, bao gồm kiểm tra bố cục 16 kích thước, axe, nhiều tài khoản và hai phiên trình duyệt. Đã sửa nút duyệt bị khuất ở chiều rộng 390 px.
- Đã phối hợp Gemini qua Antigravity. Lần thử đầu Mây chỉ mô tả bản sửa vì công cụ ghi lỗi. Đã chuyển sang cho Hub áp dụng thay đổi có cấu trúc. Lần sau hai bài kiểm thử đạt nhưng Mochi không trả kết luận đầy đủ nên Hub không lưu. Đã tách phiên Antigravity bằng `--no-server` và tắt mở rộng slash command trong bước phản biện nhóm. Chưa đủ dữ liệu để khẳng định nguyên nhân gốc của lỗi gián đoạn.
- Lượt thật cuối dùng hai tài khoản Mây (Codex) và Mochi (Antigravity) qua bộ máy xử lý trên VPS, trong dự án QA riêng. Mochi lập kế hoạch, Mây đổi `a - b` thành `a + b` trong `sum.mjs`. Hai bài kiểm thử số dương và âm đạt, Mochi đồng ý. Đã đọc lại tệp lưu trên VPS, đối chiếu mã phiên bản khớp bản kiểm thử và xác nhận `sum.test.mjs` không đổi. Đã dọn cả hai tệp mẫu. Phê duyệt này đã sử dụng xong.
- Phân biệt bài thử giao diện mô phỏng với lượt chạy thật. Lượt thật dùng dịch vụ xử lý nội bộ và phiên Hub QA tách riêng, chưa phải một lượt bấm xuyên suốt bằng tài khoản sản xuất trên trình duyệt của người dùng. Chưa xác minh hai máy vật lý cùng lúc.
- Phiên bản web đang chạy từ 23/12/2026 là `/opt/finora-web/releases/20261223131852` (tên thư mục theo giờ UTC), dựng từ commit `5f450c8`. Bản ngay trước đó là `20261223115257`, và bản trước khi thiết kế lại là `20261222081419`. Ba dịch vụ `finora-web`, `finora-engine`, `finora-https` hoạt động. `app.js`, `app.css` và gói Hub Windows khớp bản dựng. Không suy đoán phiên bản này vẫn là mới nhất khi tiếp tục.

- Gói Hub Windows được ký lúc triển khai bằng khóa SSH của VPS. Chạy `Deploy-Web.ps1` là đủ, không tự đóng gói tay rồi chép lên trang.
- Khi gọi Gemini phản biện trên PC, model mặc định của `agy` nhiều lần dừng im lặng sau khi đọc tệp dù còn hạn mức. Cách đã chạy được: thêm `--no-server --disable-slash-commands --model gemini-4-hydrogen-medium` và đưa mã nguồn vào thẳng yêu cầu. Mã thoát 0 không có nghĩa là đã có câu trả lời.
- Kiểm tra trên PC ngày 22/12/2026 được ghi ở đầu `docs/NGHIEM-THU.vi.md`.

## Còn cần xác minh

Hướng dẫn trên trang nằm ở `src/guide-words.ts`. Đổi tên nút hay cách làm thì sửa cả tệp này; `tests/guide.test.mjs` báo lỗi khi một tên nút không còn trên trang.

Lượt thử với AI thật ngày 23/12/2026 nằm trong [NGHIEM-THU.vi.md](NGHIEM-THU.vi.md). Còn hai việc:

- Antigravity không được chạy lệnh khi làm việc không có người bấm duyệt. Nó thử chạy thì bị từ chối và dừng mà không trả lời. Không mở quyền đó. Hub gửi sẵn tệp khi phản biện và khi trò chuyện trong dự án nhỏ (tới 30.000 ký tự), kèm lời dặn không chạy lệnh. Mỗi trường hợp mới thử một lần với AI thật, cả hai đều trả lời ngay lần đầu. Dự án lớn hơn chỉ có lời dặn, chưa thử với AI thật.
- Chưa đồng bộ giữa hai máy thật bằng gói Hub Windows mới. AI chạy trên Hub Windows và AI mở trực tiếp mới thử bằng AI giả, chưa đăng nhập tài khoản thật nào trên Windows.

1. PC và laptop thật cùng lúc: tạo cuộc trò chuyện, đổi tên, đồng bộ thư mục hai chiều, sửa trùng một tệp, tắt một máy rồi kết nối lại. Dùng dự án mẫu trước. Thiếu máy thứ hai thì dùng hai phiên trình duyệt và nêu giới hạn.
2. AI thật trong phòng có cả Codex và Antigravity, tin nhắn chen giữa lượt, một yêu cầu sửa tệp rồi duyệt và hoàn tác. Các lượt này dùng hạn mức, nên hỏi chủ dự án trước.
3. Phiên Codex giữ 10 phút với tài khoản thật: đo thời gian bắt đầu của câu hỏi nối tiếp.
4. Nếu cần ngôn ngữ hoặc bộ kiểm thử khác Node.js, thiết kế danh sách lệnh được phép và cách duyệt trước.

## Vận hành và giới hạn

- Dịch vụ Finora công khai qua HTTPS cổng 443. Giữ dịch vụ web nội bộ, engine và hệ thống của Hub cá nhân ở phạm vi riêng. Không sửa DNS, tường lửa, khóa hay dịch vụ cũ chỉ để đổi máy.
- Quy trình web ở `ops/web/`. Khi có yêu cầu cập nhật, kiểm tra không có lượt chạy, bảo toàn dữ liệu và khả năng quay lui, không dùng lại tham số khởi tạo quản trị viên. `ops/Deploy.ps1` thuộc hệ thống của Hub cá nhân, không dùng cho Finora Web. Đọc phần vận hành trong `docs/FINORA-WEB.vi.md` trước khi đụng tới hạ tầng.
- Không commit bất kỳ khóa, mật khẩu, thông tin mời, token, tệp .aimh, .aimember, cơ sở dữ liệu hay gói cài đặt nào. Không gửi dữ liệu thật cho mô hình phản biện. Bản sao tại chỗ trên VPS chưa bảo vệ trước sự cố mất toàn bộ VPS.

### Triển khai và quay lại bản trước

Chỉ chạy khi có yêu cầu phát hành. Chạy từ thư mục gốc của một bản sao sạch.

1. `npm.cmd ci --ignore-scripts` cài đúng các gói trong `package-lock.json` và không chạy mã cài đặt của chúng.
2. `pwsh -NoProfile -File ops\web\Deploy-Web.ps1 -Folder <thư mục chứa thông tin đăng nhập VPS>` dựng giao diện, gói Hub Windows, tiện ích đăng nhập Codex và bản web, rồi gửi lên VPS. Không thêm `-AdminEmail`, tham số này chỉ dành cho lần cài đầu tiên.
3. Trên VPS, `ops/web/install.sh` sao lưu dữ liệu đăng nhập, đặt bản mới vào một thư mục riêng rồi mới chuyển sang. Bản có `engine.mjs` mới phải đợi mọi lượt chạy kết thúc. Khi báo `FINORA_BUSY` thì đợi rồi chạy lại, không ép. Bản chỉ đổi trang web không ngắt các AI đang làm. Dịch vụ không lên được thì script tự trở về bản trước.

**Quay lại.** Bản phát hành trước đợt thiết kế lại là commit `0a8f0d6`. Không triển khai thẳng commit này: bộ lọc tệp của nó từ chối những tệp mà bản hiện tại đã nhận, ví dụ `src/auth.ts` hay `.eslintrc.json`, và nó thiếu bộ lọc khóa mới. Nhánh `rollback-2.0` là commit đó cộng ba tệp mới `server/files.mjs`, `agent/log.mjs` và `agent/secrets.mjs`, nên đọc được dữ liệu của bản này. Để quay lại, tạo một bản sao sạch của nhánh `rollback-2.0`, chạy bước 1 và bước 2 ở trên. Không sửa dữ liệu trên VPS bằng tay.
