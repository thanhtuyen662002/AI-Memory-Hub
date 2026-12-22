# Bàn giao: làm lại giao diện và cách làm việc với AI

Cập nhật ngày 22/12/2026, khi chuyển từ PC sang laptop. Mã đang dở nằm ở nhánh `redesign`. Nhánh `main` và trang web đang chạy chưa đổi gì.

## Prompt cho phiên mới trên laptop

Mở Claude Code trong thư mục dự án trên laptop rồi dán nguyên khối này.

```text
Tiếp tục dự án AI Memory Hub 2.0 từ phần việc đang dở trên PC. Giao tiếp với mình bằng tiếng Việt. Dùng workflow nhiều agent cho những phần chạy song song được.

1. Lấy mã
Xem git status trước và giữ nguyên mọi thay đổi, hồ sơ, khóa, dữ liệu đang có trên laptop. Chạy git fetch origin rồi git switch redesign. Nếu thư mục này có thay đổi chưa lưu hoặc không chuyển nhánh được, đừng reset, clean hay ép: clone nhánh redesign sang một thư mục khác và làm ở đó.

2. Đọc trước khi sửa
Đọc hết docs/BAN-GIAO-LAPTOP.vi.md, rồi handoff/contract.md. Trong đó có hiện trạng, các quyết định đã chốt, việc còn lại và cách kiểm tra. Không hỏi lại điều đã chốt, không làm lại phần đã xong.

3. Việc cần hoàn thành là yêu cầu này của mình
"Bạn rà soát lại toàn bộ quy trình hiện có trên tool, tinh giảm lại cho đơn giản, dễ sử dụng đối với người dùng, không cần nhiều thao tác mà vẫn hiệu quả. Ngoài ra phần mình làm việc với các agent và các agent làm việc với nhau phải đẩy nhanh tốc độ, tăng nâng suất và độ hiệu quả cũng như là độ chính xác. Hiện tại còn rất nhiều chổ quy trình lung tung, màn hình thì nhiều mà chúng không giúp ích được gì ngoài việc làm rối. Bạn cũng check lại toàn bộ các màn hình, các nút, các chi tiết nhỏ nhất đảm bảo chúng có tác dụng và cần thiết, UI/UX cần phải được cải thiện để tăng trải nghiệm người dùng, các component không dùng mặc định mà phải được custom, ngoài ra layout phải gọn gàng, khoa học, dễ nhìn chứ không phải để bừa. Giao diện phải có sáng và tối, khi làm xong thì triển khai đẩy lên server và cả git"

4. Cách làm
Làm lần lượt theo mục "Còn lại" của tài liệu bàn giao, từ bước 1 đến bước 5. Mỗi lỗi sửa xong phải có bài kiểm thử hoặc bằng chứng chạy thật.

5. Phát hành
Chỉ khi toàn bộ kiểm thử đạt mới gộp vào main, đẩy lên git và triển khai lên VPS. Tới bước triển khai thì hỏi mình thư mục chứa hai tệp đăng nhập VPS.

Giới hạn: khi thử chỉ dùng AI giả và dữ liệu bịa, không khởi động Codex, Claude, Gemini hay Antigravity thật. Không tắt Hub Windows đang chạy. Kho git này công khai, nên không đưa lên đó khóa, mật khẩu, email, tên máy hay đường dẫn riêng của mình. Báo kết quả trung thực: phần nào đạt, phần nào chưa.
```

## Đang ở đâu

| Nơi | Trạng thái |
| --- | --- |
| `main` trên git | Vẫn là `0a8f0d6`, đúng bản trang web đang chạy |
| Trang web và VPS | Chưa triển khai gì của phần này |
| Nhánh `redesign` | Toàn bộ mã mới. Các phần đã nối với nhau và chạy được từ đầu đến cuối với AI giả |
| Thư mục `handoff/` | Bản thiết kế, hai bản giao việc, công cụ thử. Xóa trước khi gộp vào `main` |

Đã kiểm tra trên PC ngày 22/12/2026:

- Kiểm tra kiểu không có lỗi. Trang trên máy và trang web đều dựng được.
- 303 bài kiểm thử đơn vị đều đạt. Sau lần chạy đó mã chỉ đổi thêm vài dòng kiểu dáng, một câu chữ và một lệnh trong `package.json`. Phần này đã kiểm tra kiểu và dựng lại, chưa chạy lại cả bộ.
- Một ngày làm việc với AI giả trong Edge đạt cả 9 bước: hỏi, hỏi tiếp, chia việc cho nhiều AI, lập kế hoạch, duyệt rồi viết, kiểm thử, phản biện và lưu, xem thay đổi, hoàn tác, ghi nhớ, tìm.
- Hai bài màn hình `pages-ui` và `popup-ui` đạt. Các bài màn hình khác còn tìm nhãn cũ nên chưa đạt, xem bước 3.

Chưa làm:

- Chưa thử với AI thật, chưa chạy trên VPS, chưa đóng gói Windows.
- Chưa phản biện chéo trên bản hoàn chỉnh (bước 4).
- Chưa thử làm theo tài liệu này từ một bản sao mới. Hãy chạy `check.ps1` ngay sau khi cài. Nếu kết quả khác ở trên thì tìm nguyên nhân trước khi sửa tiếp.

`docs/CODEX-HANDOFF.vi.md` vẫn mô tả bản đang chạy. Danh sách tệp và phần giao diện trong đó chưa đúng với nhánh này.

Đo với cùng một kịch bản, AI giả bắt đầu viết sau 1 giây và viết xong ở giây 2,5:

| | Bản đang chạy | Nhánh `redesign` |
| --- | --- | --- |
| Tin của bạn hiện ra | 78–178 ms | 20–29 ms |
| Chữ AI viết hiện ra sau khi viết | 0,8–1,0 giây | 0,6 giây |
| Có câu trả lời | 3,6 giây | 2,7 giây |
| Phòng rảnh để nhắn tiếp | 6,3 giây | 2,7 giây |
| Số lần gọi AI cho một câu hỏi thường | 2 | 1 |

## Đã chốt, không hỏi lại

Chủ dự án đã quyết:

- Chỉ còn hai nơi: Phòng làm việc và hộp Cài đặt. Không có tab phía trên. Hạ tầng nằm trong Cài đặt.
- Giữ phòng làm việc nhiều AI. Người phân công chọn model và mức suy luận cho từng việc, gọi thêm trợ lý, các AI nhắn trực tiếp cho nhau. Chủ dự án nhắn được cho bất kỳ AI nào khi chúng đang làm.
- Sửa tệp cần một lần duyệt cho đúng các tệp đã nêu. Sau đó viết, chạy kiểm thử, phản biện, đạt hết mới lưu. Không bỏ qua duyệt hay phản biện.
- Mỗi máy một thư mục đồng bộ, một nút.
- Tài khoản, biểu tượng, model, suy luận, Fast, hạn mức và quyền theo dự án đều chọn được qua giao diện.

Phiên trên PC tự quyết trong lúc làm. Không cần hỏi lại, nhưng phải kể cho chủ dự án khi phát hành:

- Cây kiến thức, danh mục và bình chọn được thay bằng danh sách "Ghi nhớ". "Kho cá nhân", "Nhóm" và "Chia sẻ" không còn trên giao diện. Dữ liệu cũ trên máy chủ giữ nguyên.
- Kiểm thử chạy trên bản gốc trước để so sánh, chỉ lỗi mới phát sinh mới chặn việc lưu. Dự án không có bài kiểm thử vẫn sửa được nếu đã phản biện, và kết quả ghi rõ là chưa kiểm thử.
- Chỉ có một tài khoản thì phản biện bằng một phiên khác và ghi rõ điều đó. Một người phản biện là đủ.
- Chỉ tài khoản Codex viết tệp. AI không xóa, không đổi tên tệp.
- Việc gửi sang máy khác chỉ để hỏi. Muốn sửa tệp thì làm trên VPS rồi đồng bộ về máy. Bản cũ cho sửa từ xa với hai lần duyệt.
- Bộ lọc khóa và mật khẩu bớt chặn nhầm mã thường và nhận ra nhiều dạng khóa hơn. Tệp bị giữ lại được liệt kê kèm lý do.
- Thao tác nhạy cảm hỏi lại mật khẩu ngay tại chỗ, không bắt đăng nhập lại. Đổi mật khẩu thì đăng xuất ở mọi nơi. Trang chưa đặt lại được mật khẩu đã quên.
- Phiên Codex của người phụ trách được giữ 10 phút để câu hỏi tiếp theo bắt đầu ngay.
- Cửa sổ tiện ích trình duyệt được làm gọn. Ai đang dùng cần tải lại tiện ích một lần.
- Hai model cũ `gpt-6.2-astra` và `gpt-6.1-sol` không còn trong danh sách để AI tự chọn.
- Claude được làm tới 20 bước trong một lượt. Với khóa API trả phí, một lượt có thể tốn hơn trước.
- Tài khoản dự phòng trả phí chỉ trả lời khi không ai được gọi tên và mọi tài khoản khác đều hết hạn mức.
- Đổi hoặc dừng thư mục đồng bộ thì mục "Nhận việc từ web" cũng tắt, phải bật lại.
- "Đồng bộ ngay" trên web đợi các máy hỏi lại lần kế tiếp, tối đa 25 giây. Chỉ gỡ được máy đang tắt khỏi danh sách.
- Chỉ quản trị viên đã bật xác minh hai bước mới cập nhật được các chương trình AI trên VPS.

## Đã xong

- **Đăng nhập và bảo mật** (`enterprise/`): đăng nhập, kích hoạt, mã khôi phục, cho phép máy ở cả sáng và tối. Bảo mật và Thành viên là hai mục trong Cài đặt. Trang tự khóa mà không mất chữ đang gõ.
- **Phòng làm việc** (`src/room.tsx`, `feed.tsx`, `live.tsx`, `composer.tsx`, `sidebar.tsx`, `panel.tsx`): chữ hiện dần, thẻ duyệt, xem thay đổi, hoàn tác, làm tiếp bản nháp, tìm kiếm, ghi nhớ.
- **Cài đặt** (`src/settings*.tsx`): giao diện, tài khoản AI, kết nối bốn nhà cung cấp, dự án và tệp, tải lên, nhập hội thoại, đồng bộ, máy chủ.
- **Trang trên máy** (`src/home.tsx`, `sources.tsx`, `settings-local.tsx`, `accounts.tsx`): trang đầu của Hub Windows, duyệt việc từ web, hội thoại trên máy, công cụ AI, sao lưu.
- **Phòng nhiều AI trên máy chủ** (`server/crew.mjs`, `reply.mjs`, `brief.mjs`, `room.mjs`, `warm.mjs`): một câu hỏi thường chỉ gọi AI một lần, mọi người bắt đầu cùng lúc, một lỗi tạm thời không làm mất việc.
- **Sửa tệp** (`server/team-build.mjs`, `draft.mjs`, `saves.mjs`, `agent/team-plan.mjs`): nhiều người viết song song, so kiểm thử với bản gốc, phản biện, hoàn tác 5 lần lưu, giữ 3 bản nháp.
- **Dữ liệu và chạy việc** (`agent/hub.mjs`, `memory.mjs`, `watch.mjs`, `approval.mjs`, `vps-run.mjs`): trang chỉ nhận phần mới, chờ duyệt và lượt chạy sống qua lần khởi động lại, bấm hai lần không chạy hai lần.
- **Đồng bộ** (`agent/mirror.mjs`, `root.mjs`, `finora.mjs`, `keep.mjs`, `look.mjs`): ghép lại nhận ra thư mục cũ, thay đổi lớn hỏi trước, tệp bị bỏ lại có lý do, các trang nhỏ có sáng và tối.
- **16 tệp của các màn hình cũ đã xóa.** Không tệp nào khác còn dùng tới chúng.

Tám lượt đối chiếu từng phần với mã đã tìm ra các lỗi dưới đây, và chúng đã được sửa. Những điểm chưa sửa nằm ở bước 1. Phần lớn các lỗi đã sửa có bài kiểm thử ở `tests/gate.test.mjs`, `draft.test.mjs`, `run.test.mjs`, `watch.test.mjs`, `crew.test.mjs`, `team-build.test.mjs` và `sync-words.test.mjs`:

- Thư mục có ảnh hay PDF báo lỗi đồng bộ mãi. Tệp lưu đúng lúc AI đang sửa không được gửi lại. Mất một câu trả lời của máy chủ thì tệp bị coi là bị từ chối.
- Câu trả lời của trợ lý đến lúc người phụ trách đang viết thì không ai đọc. Tin nhắn cho AI chưa tới lượt bị bỏ mà không báo.
- Một đoạn của khóa có thể hiện ra khi AI trả về JSON hỏng.
- Nút Gửi lại làm mất tệp đính kèm. Bỏ một bản nháp cũ thì che mất kết quả của tin mới nhất.
- Hoàn tác bị báo lỗi khi bấm lại, số mục chờ gửi đứng yên, tiện ích thiếu biểu tượng trong gói Windows (đã sửa lệnh đóng gói, chưa đóng gói thử), và vài câu chữ còn dùng tên cũ.

## Không được xóa

Trang mới không gọi các thao tác sau, nhưng nơi khác còn dùng:

- **Hub Windows đã cài trên máy:** `enroll`, `sync`, `status`, `hybrid`, `logout`, `pulse`, `devices`, `enqueue`, `respond`, `reply`, `withdraw`, `teamSend`, `teamDelete`, `teamList`; `start` kiểu một AI, kiểu `sequence` và kiểu `crew` có `plans`; `poll` không kèm `wait` hay `version`; hai trường `info.jobs` và `blocked`.
- **Tab web cũ còn mở, dữ liệu "Nhóm" và "Chia sẻ":** `tree`, `branch`, `share`, `feedback`, `review`, `checkpoint`, `reject`, `teamImport`; `sync`, `write`, `team`, `share`, `dismiss` của cổng web.
- **MCP và hook** (`agent/mcp.mjs`, `native.mjs`, `hook.mjs`): `context`, `request`, `status`, `propose`, `webstate`, `webcapture`, `capture`.
- **Tệp vẫn được dùng:** `src/panes.tsx`, `src/agent-tags.tsx`, `src/catalog.ts`, `src/mentions.mjs`.

## Còn lại, theo thứ tự

### Bước 1. Vá các điểm còn hở

Lỗi rõ, sửa đầu tiên:

- **Bấm vào tệp trong cuộc trò chuyện chỉ thấy dòng nhãn**, ví dụ "Tệp đầu vào · gia.csv". Nút Tải xuống cũng lưu chính dòng nhãn đó. `FileView` (`src/room-dialogs.tsx:7`) đang dùng `e.text`, trong khi trang không nhận trường `data`. Truyền `call` vào như `Changes` ở `src/room.tsx:436`, gọi `call("artifact", { ref: e.id })` rồi giải mã base64 như `src/room.tsx:191`. Tải xuống lưu đúng byte gốc. Tệp không phải văn bản thì nói là không xem trước được. Đạt khi gửi một tệp csv, bấm vào tên tệp thì thấy đúng nội dung và tệp tải về giống hệt tệp gốc. Có thể thêm bước này vào `handoff/tools/again.mjs`.
- **Hub Windows của bản đang phát hành không gọi được nhóm nhiều AI** khi VPS đã lên bản mới. Hub đó đòi `crewVersion` đúng bằng 1, VPS mới trả 2, nên người dùng thấy "VPS chưa hỗ trợ phòng làm việc chung." Đã thử mã Hub cũ với engine mới và AI giả, cần đủ hai việc: engine trả 1 khi lệnh `info` không có dấu của Hub mới (`server/engine.mjs:595`, Hub mới gửi dấu ở `agent/hybrid.mjs:472`), và `read()` trong `server/room.mjs:41` nhận cả `memory` dạng danh sách. Thêm một bài gửi `start` kiểu cũ, có `crew.plans` và `context.memory` là danh sách. Nếu không sửa, phải cập nhật Hub trên cả hai máy ngay sau khi phát hành.

Người dùng sẽ thấy, nên làm:

- **Ghi nhớ đã bỏ không lấy lại được sau khi tải lại trang.** Chỉ có nút Hoàn tác trong thông báo hiện vài giây (`src/panel.tsx:25`, `agent/memory.mjs:130`). Cho Hub trả thêm khoảng 20 ghi nhớ bỏ gần nhất, trang hiện trong mục gập "Đã bỏ" với nút "Dùng lại" gọi `note {id, remove: false}`. Đạt khi bỏ, tải lại, bấm Dùng lại thì ghi nhớ về đúng dự án và giữ nguyên lựa chọn cũ.
- **Làm tiếp một bản nháp cũ khi đã có tin mới hơn thì kết quả hiện nhầm dưới tin mới nhất** và che kết quả cùng nút Hoàn tác ở đó (`exchanges` trong `src/feed.tsx`). Bỏ bản nháp đã sửa rồi. Dòng của lượt làm tiếp mang `run` là id dòng kết thúc cũ, nên gắn được vào đúng lượt. Phải nhìn trên màn hình cả lúc đang chạy.
- **Hai việc độc lập vẫn phải đợi nhau** nếu phần của người sau mở đầu bằng "kiểm tra", "đánh giá", "nhận xét": "@Mây tìm lỗi trang chủ, @Bơ kiểm tra trang thanh toán" (`comesLater` trong `server/crew.mjs:34`). Chỉ đợi khi câu có "rồi", "sau đó", "phản biện", hoặc khi phần sau không nêu việc riêng. Thêm câu này vào danh sách chạy cùng lúc trong `tests/crew.test.mjs`, các câu đang phải đợi giữ nguyên.
- **Ô soạn tin chưa nói rõ việc gửi sang máy khác chỉ để hỏi**, không sửa tệp (`src/composer.tsx`, `src/room.tsx`).
- **Đăng xuất chưa đóng phiên Codex đang được giữ.** Phiên và bản sao dự án nằm trên VPS tới 10 phút. Thao tác `rest` có sẵn ở `server/engine.mjs:624`, chưa nơi nào gọi. Gọi nó khi đăng xuất ở `enterprise/service.mjs:616`, không đợi và bỏ qua lỗi.
- **Chưa xem cảnh đổi nơi chạy sang VPS khi đang có lượt chạy trên VPS.** Hub từ chối bằng câu "Đợi các tác vụ hoàn tất." Cần xem câu đó có hiện ra và dễ hiểu không (`src/settings-files.tsx`, `agent/hybrid.mjs:665`). Cảnh máy được chọn đang tắt đã chạy bằng `settings/place.mjs`, nhưng chưa ai xem ảnh.

Nhỏ, làm khi tiện:

- Nút "Kích hoạt và mở kho" còn chữ "kho". Đổi thành "Kích hoạt tài khoản" cùng lúc ở `enterprise/login.jsx`, `tests/` và `handoff/tools/`.
- Ba chỗ trong `server/crew.mjs` chưa có bài thử riêng: tin chen vào một lượt bị hỏng, phòng đã kết thúc không mở thêm chương trình, câu gõ bằng dấu rời.
- Đưa hai tệp ở `handoff/tools/run/` vào `tests/run.test.mjs`, đổi dòng in thành `assert`.
- Tin cho máy khác đang gửi (tối đa 30 giây) chưa có nút Rút lại (`Pending` trong `src/room.tsx`, `withdraw` trong `agent/hybrid.mjs`).
- Nút "Thay trên web" của bản Windows chỉ mở trang đầu của web. Cho `openWeb` trong `src/this-pc.ts` mở thẳng `#settings/accounts`.
- Ô đổi tên tài khoản vẫn giữ tên cũ khi tên vừa bị đổi ở nơi khác, nên phải đóng rồi mở lại mới lưu được (`src/settings-accounts.tsx:244`).
- Hub cá nhân không còn ô sửa tên tài khoản của dự án (`alias`). Giá trị cũ vẫn giữ (`src/settings-local.tsx:227`).
- Trang đọc chữ "kho chính" để biết phần dữ liệu đang mở (`src/accounts.tsx:545`, `agent/vault-switch.mjs:4`). Đổi sang giá trị cố định, và bỏ chữ "kho" trong câu lỗi của `agent/gate.mjs`, `merge.mjs`, `direct.mjs`, `vault-recovery.mjs`.
- Tạo thư mục trùng tên một dự án đang ẩn thì sinh dự án thứ hai, hoặc nối được mà dự án vẫn ẩn (`discover` trong `agent/root.mjs`).
- VPS hết chỗ thì máy không gửi được cả lệnh xóa (`enterprise/rooms.mjs:360`). Ít nhất câu báo phải nói là xóa trên web.
- Hub tìm được trong mọi dự án (`search` với `all: true`), trang chưa có chỗ bấm. Thêm một dòng dưới kết quả, hoặc bỏ hẳn phần thừa ở Hub.
- Khi cập nhật, dịch vụ web đợi mọi lượt xong, tối đa 16 phút (`drain` trong `enterprise/rooms.mjs`). Lượt trên VPS không cần đợi nữa vì Hub mở lại sẽ tự lấy kết quả.
- Gói Windows: câu báo thiếu Node.js không có dấu (`Finora-Windows.cmd:3`), bốn tệp mở cùng nằm trong gói (`ops/Package-Windows.ps1:11`). Khi đóng gói, xem `tar -tf` có `extension/icon.png`.
- Máy gửi hỏng lời báo tên các tệp bị bỏ lại thì cả dự án báo lỗi đồng bộ (`tell` trong `agent/mirror.mjs`). Nên bắt riêng lỗi đó.
- So sánh tệp khi nối một thư mục chưa nêu tên tệp bị bỏ riêng và lý do (`compare` trong `agent/hybrid.mjs`).
- `agent/planner.mjs:14` còn lời khuyên chọn model riêng, trong khi phòng làm việc dùng chung bản ở `agent/models.mjs:34`.
- `tests/root.test.mjs` (dòng 44–57, 325, 352) nối thẳng vào engine và chép tay câu báo bận của bản cũ. Cho đi qua cổng web thật như `tests/gate.test.mjs`.
- Kịch bản `handoff/tools/settings/withheld.mjs` đang dừng vì tìm chữ "AI không thấy 2 tệp", còn trang ghi "2 mục". Sửa chữ trong kịch bản rồi chạy lại.
- Câu "Đã gửi tới máy đích…" ở `src/room.tsx:164` không bao giờ hiện, bỏ được. `agent/browser-login.mjs` và `Finora-Codex.cmd` không còn được trang mới gọi, nhưng hai tệp kiểm thử còn dùng, nên kiểm tra lại trước khi bỏ.
- `ops/Deploy.ps1:26` không gói `agent/team-plan.mjs` mà `server/` cần. Lỗi có từ bản trước, chỉ ảnh hưởng máy chủ cá nhân kiểu cũ.

### Bước 2. Nhìn lại mọi màn hình

- Dựng bản mới, chạy `tour.mjs` và `press.mjs`, rồi xem ảnh ở cả sáng và tối, rộng 1440, 1024, 390 và 320 px.
- Mở cả ba nơi dùng chung giao diện: trang web, Hub Windows (trang đầu `#home`) và Hub cá nhân. Kịch bản có sẵn ở `handoff/tools/pc/`. Chúng tự chặn AI thật bằng `guard.mjs`.
- Thử với dữ liệu kiểu cũ. `handoff/tools/seed.mjs` ghi sẵn các dòng theo định dạng của bản đang chạy.
- Với mỗi nút, hỏi hai câu: bấm vào có tác dụng không, và bỏ đi thì người dùng mất gì. Không trả lời được thì bỏ.

### Bước 3. Viết lại bài kiểm thử màn hình và tài liệu hướng dẫn

`handoff/tests.md` chia sẵn bảy phần cho bảy agent. Các bài đang hỏng vì tìm màn hình và nhãn đã bỏ:

- Trang web: `enterprise-ui`, `account-ui`, `remember-ui`, `panes-ui`, `crew-ui`.
- Trên máy: `browser`, `responsive`, `hybrid-ui`. Các bài `studio`, `library`, `peers-ui`, `mirror-ui`, `merge-ui`, `switch-ui`, `finora-windows-ui` chưa chạy lại với mã mới và cũng tìm tên cũ.
- Các bài trên và `web-layout.mjs:36` đợi những lớp không còn nữa: `.studio`, `.teamPick`, `.tagEditor`.
- `finora-windows-ui`: khi phiên hết hạn, Hub mới vẫn tự mở cùng Windows và chỉ bỏ tệp phiên. Bài cũ đợi điều ngược lại.

Dùng lại được: kịch bản trong `handoff/tools/settings/` và `handoff/tools/pc/` đã đi qua hầu hết các màn hình mới. Còn thiếu một bài cho Ghi nhớ và Nhập hội thoại: thêm, sửa, bỏ, hoàn tác, chọn gợi ý, nhập cùng một tệp hai lần, mở hai cửa sổ cùng lúc.

Viết lại theo giao diện mới: `docs/FINORA-WEB.vi.md`, `docs/HUONG-DAN.vi.md`, `docs/ARCHITECTURE.vi.md`, `README.md`, bảng tệp và các câu đã sai trong `docs/CODEX-HANDOFF.vi.md`. Hai tài liệu đầu còn được đóng vào gói Windows. Trong `CODEX-HANDOFF`, dòng 48 và 73 còn chỉ tới các tệp đã xóa; thêm `server/room.mjs`, `brief.mjs`, `reply.mjs`, `warm.mjs` và việc giữ phiên Codex 10 phút. Mọi đường dẫn trong tài liệu phải có thật.

### Bước 4. Phản biện chéo

`handoff/review.md` chia sẵn 12 mảng. Mỗi mảng một agent tìm lỗi, sau đó một agent khác thử bác bỏ từng lỗi. Chỉ sửa lỗi đã được xác nhận. Thêm `extension/` vào mảng `settings-ui`.

### Bước 5. Phát hành

1. Chạy lại toàn bộ: `check.ps1`, `npm.cmd run test:web`, `npm.cmd run e2e`, và `node tests/finora-windows-ui.mjs` từ PowerShell. Mọi bài phải đạt.
2. Chép `handoff/tools/vps.mjs` và `handoff/tools/release/` ra ngoài thư mục dự án để dùng ở mục 4 ngay dưới đây. Sau đó xóa `handoff/` và tài liệu này trong một commit.
3. Gộp `redesign` vào `main` bằng fast-forward và đẩy lên git. Không ép push.
4. Trong một bản sao sạch của `main`, hỏi chủ dự án thư mục chứa hai tệp đăng nhập VPS, rồi chạy ba lệnh chỉ đọc và sao lưu:

   ```powershell
   $node = "sudo -n /opt/ai-memory-hub/node/bin/node --input-type=module -"
   node <nơi đã chép>/vps.mjs <thư mục đăng nhập VPS> $node <nơi đã chép>/release/idle.mjs
   node <nơi đã chép>/vps.mjs <thư mục đăng nhập VPS> $node <nơi đã chép>/release/backup-rooms.mjs
   node <nơi đã chép>/vps.mjs <thư mục đăng nhập VPS> $node <nơi đã chép>/release/counts.mjs
   ```

   `counts.mjs` phải báo `records: 0`. Nếu khác 0 thì có ghi chú cá nhân mã hóa mà giao diện mới không còn hiện. Khi đó dừng lại và báo chủ dự án.
5. `pwsh -NoProfile -File ops\web\Deploy-Web.ps1 -Folder <thư mục đăng nhập VPS>`. Nếu báo `FINORA_BUSY` thì đợi các lượt xong rồi chạy lại, không ép.
6. So `app.js`, `app.css` và `Finora-Windows.zip` trên trang với bản vừa dựng. Xem ba dịch vụ còn chạy. Mở trang, đăng nhập đã nhớ và tải lại thật.
7. Ghi bản phát hành vào `docs/CODEX-HANDOFF.vi.md` và `docs/NGHIEM-THU.vi.md`, commit, đẩy.
8. Báo chủ dự án: PC và laptop cần cài gói Hub Windows mới một lần, tiện ích trình duyệt cần tải lại, và các lựa chọn ở mục "Đã chốt".
9. Xin chủ dự án cho thử một lượt với AI thật trên dự án mẫu, vì việc này dùng hạn mức: một câu hỏi và một câu nối tiếp trong 10 phút, một tin gọi cả Codex và Antigravity, một tin chen giữa lượt, một yêu cầu sửa một dòng rồi duyệt và hoàn tác. Chưa được đồng ý thì không chạy.

## Công cụ

Chuẩn bị trên laptop: Node.js 24, PowerShell 7, Edge, rồi `npm.cmd ci --ignore-scripts`. Chạy từ thư mục gốc của dự án. Tất cả dùng dữ liệu bịa và chỉ mở cổng trên máy này. Ảnh nằm ở `.local/pictures`, git bỏ qua thư mục đó.

Dựng bản web để thử, một lần trong mỗi cửa sổ PowerShell và sau mỗi lần sửa mã:

```powershell
$env:HUB_OUT = ".local/peek"; node enterprise/build.mjs
```

| Lệnh | Để làm gì |
| --- | --- |
| `pwsh -NoProfile -File handoff/tools/check.ps1` | Kiểm tra kiểu, dựng hai trang, chạy mọi bài kiểm thử đơn vị. Khoảng 40 giây |
| `node handoff/tools/hub.mjs .local/pictures/tour handoff/tools/tour.mjs` | Đi hết một ngày làm việc với AI giả, chụp từng bước |
| `node handoff/tools/hub.mjs .local/pictures/press handoff/tools/press.mjs` | Bấm mọi nút trong Cài đặt, báo nút không có tác dụng. `PARTS` chọn từng mục |
| `node handoff/tools/hub.mjs .local/pictures/x handoff/tools/narrow.mjs` | Cài đặt ở 320 px. Cùng cách chạy: `unsent.mjs` tin chưa gửi còn nguyên sau khi khóa, `again.mjs` gửi lại kèm tệp |
| `node handoff/tools/settings/look.mjs .local/pictures/x handoff/tools/settings/accounts.mjs` | Từng mục Cài đặt. Chạy `settings/make-exports.mjs` trước `import.mjs` và `address.mjs` |
| `node handoff/tools/pc/build.mjs` rồi `node handoff/tools/pc/home1.mjs` | Hub Windows và Hub cá nhân với một VPS giả: `home1`–`3`, `sync1`–`3`, `pc1`, `alone1`–`5`, `laptop`, `close-pc`, `close-alone` |
| `node handoff/tools/room/build.mjs` rồi `node handoff/tools/room/look.mjs .local/pictures/room handoff/tools/room/crawl.mjs` | Riêng phòng làm việc: bấm mọi nút, `flow`, `axe`, `panes`, `sizes`, `over` |
| `node handoff/tools/speed.mjs .` | Đo thời gian chờ và số lần gọi AI |
| `node handoff/tools/crew-wild.mjs 1 1500 wild` và `node handoff/tools/crew-fuzz.mjs server/crew.mjs 1500` | Phòng ngẫu nhiên. `crew-wild` phải báo `bad: 0`. `crew-fuzz` không được in dòng nào có dấu `×`; số `failed` ở đó là các phòng kết thúc vì lỗi bịa, không phải lỗi thật |
| `node --test handoff/tools/run/pc.test.mjs handoff/tools/run/real.test.mjs` | Máy gửi việc qua trang web, dịch vụ khởi động lại giữa lúc sửa tệp |
| `node handoff/tools/clash.mjs`, `node handoff/tools/parse.mjs` | Trùng tên lớp CSS giữa các tệp, lỗi cú pháp |

## Giới hạn an toàn

- Không reset, clean, ép push hay khởi tạo lại tài khoản. Không dừng Hub Windows đang chạy, không đổi biến môi trường của cả máy.
- Không đọc hội thoại thật, không dùng dự án thật làm mẫu, không gửi dữ liệu thật cho mô hình phản biện.
- Không đưa lên git khóa, mật khẩu, mã mời, tệp `.aimh`, `.aimember`, cơ sở dữ liệu, gói cài đặt, email, tên máy hay địa chỉ máy chủ.
- Không gõ mật khẩu, mã ghép máy hay mã xác minh thay chủ dự án.
- Không sửa DNS, tường lửa, khóa hay dịch vụ cũ trên VPS. Không dùng `ops/Deploy.ps1` cho trang web.
