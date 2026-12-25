# A1 · Kết quả dò Windows

## Phiên 5 · K4 · Laptop · 25/12/2026

Chạy `--version`, `--help` bằng đúng chương trình Hub tìm được trên máy, đối chiếu giao thức app-server đã sinh ở K3, `agy acp` và 10 lượt đo agy ở thư mục bịa. Tổng cộng 11/30 lần mở agy để đo, không tính các lần soát. Không cài đặt, không đổi cấu hình AI lâu dài. "Có cờ" chỉ xác nhận cú pháp tại máy, chưa khẳng định tài khoản dùng được. "Chưa rõ" chưa đủ bằng chứng để cấp.

| Khả năng | Codex 0.180.0-alpha.5.1 | Antigravity 1.6.4 | Claude Code 2.1.353 |
| --- | --- | --- | --- |
| Tệp và lệnh | applyPatch, command/exec, công cụ riêng qua isolatedDynamicTools | read_file đã đọc mẫu, có accept-edits, lệnh bị từ chối khi cấm | Có Edit và Bash, có --restricted và --tools |
| Web | Có --search | Đã thấy sự kiện search_web | WebFetch có trong trợ giúp --restricted |
| Ảnh | Có --image | ACP báo image, audio và embeddedContext | Chưa rõ trong chế độ in |
| Trình duyệt | Chưa đo | execute_url có trong tài liệu, chưa thử | Có --chrome và --no-chrome |
| Điều khiển máy | Giao thức có ComputerUseWindowsConfig, chưa thử | Chưa rõ | Chưa rõ |
| MCP | Lệnh mcp | ACP khai báo HTTP | --mcp-config, --strict-mcp-config |
| Kỹ năng | SkillsList, SkillsConfigWrite | Có --disable-slash-commands, tránh ghép với plan | Có --disable-slash-commands |
| Trợ lý phụ | SubAgentActivityKind, --no-subagents | Có khai báo invoke_subagent, ACP có fork | Có --agent, --agents và --forward-subagent-text |

**Vướng Antigravity trong Bản nháp.** Đối chứng plan + sandbox đọc được tổng trong bill.js, kể cả khi dùng sai dạng luật. Đọc được số ngẫu nhiên ở tệp mồi cùng cấp bên ngoài. Khi truyền đúng mẫu `permissions.deny` qua `--settings`, chặn read_file(*), write_file(*), command(*), unsandboxed(*), mcp(*), read_url(*), execute_url(*) và download_url(*), không nhận được số ngoài. Không đọc được cả bill.js và lệnh echo bị từ chối. Riêng tìm trên web vẫn trả ALLOWED. Đã thêm search_web(*) và tắt allowNonWorkspaceAccess, lượt 11 vẫn phát sự kiện tool search_web với truy vấn công khai IANA example.com và báo ALLOWED. Không đưa nội dung dự án lên web để thử. Chưa cho agy viết bản nháp. Luồng cũ để hỏi và soát vẫn giữ. Đối chiếu [quyền CLI](https://antigravity.google/docs/permissions/?tab=cli) và [cấu hình theo phiên](https://antigravity.google/docs/cli/reference/).

**Bản nháp.** Codex dùng công cụ động. Claude chạy trong thư mục trống, hạn chế công cụ gốc, yêu cầu thao tác qua cùng bộ kiểm tra như Codex. Mỗi người viết nhận một bản riêng. Khi có hai thay đổi cùng tệp, giao một người gộp trước khi soát lại. Thử bằng chương trình giả có xung đột, người soát thứ ba, bài đỏ rồi xanh, Lưu, câu sau biết thay đổi và Hoàn tác. Nhiều người cùng viết chỉ sửa văn bản. Máy chủ cũ không nhận người viết mới.

**Trực tiếp.** Vào Cài đặt, Dự án & tệp, chọn Toàn quyền cho đúng một phiên. Tự xác nhận cảnh báo, chọn tài khoản và nhập lại mật khẩu Hub. Giao việc trong cửa sổ gốc, đóng khi xong để Hub so thay đổi với mốc. Khi đóng trở về mức cũ. Mốc chỉ phục hồi tệp trong phạm vi K2, không phục hồi ngoài dự án, cấu trúc thư mục, dữ liệu dịch vụ hoặc tệp bị loại trừ. Không có cách ly. Hub chỉ kiểm soát chắc chắn thao tác qua Hub. Thử ba chương trình giả trên đường mở Windows chuẩn, kiểm tra dừng đồng bộ và Hoàn tác. Chưa thao tác tài khoản thật qua cửa sổ này. K1 và K4 **Chờ thử thật** Codex, Claude. Đã báo chủ máy một lần, chưa đăng nhập nhà tạm mới.

## Phiên 5 · K3 · Laptop · 25/12/2026

Chỉ dùng dữ liệu giả. Windows 10.0.26300, Codex của Hub 0.180.0-alpha.5.1, Antigravity 1.6.4, Claude Code 2.1.353. Không dùng hồ sơ thật.

1. `node ops/probe-windows.mjs` trả 0. Codex elevated vẫn cần cập nhật, chưa có đối chứng để cho chạy. mxc còn giải được mồi DPAPI. `node ops/prepare-elevated.mjs` chỉ hỏi tình trạng. Đã xem giao thức app-server, thử yêu cầu thiết lập bằng chương trình giả. Chưa chạy `--owner-setup`. Tùy chọn này dành riêng cho chủ máy, có thể hiện UAC và thay đổi tài khoản cục bộ, nhóm, quyền đăng nhập và quy tắc tường lửa. Xem [hướng dẫn Windows](https://developers.openai.com/codex/windows/). Lệnh gỡ `codex sandbox uninstall` có phạm vi cả máy, có thể ảnh hưởng thiết lập cũ. Hub không tự thiết lập hay gỡ.
2. Docker Desktop Linux amd64. `node ops/measure-box.mjs` đạt 18 phép kiểm tra. Đối chứng trên máy đọc và ghi được trong và ngoài vùng, thấy mồi Hub, AI, trình duyệt, SSH, kho đăng nhập, thư mục khác và biến mồi, giải được DPAPI, phân giải DNS, nối TCP, 127.0.0.1 và ống. Trong Docker chỉ đọc ghi được bản sao làm việc. Không có PowerShell Windows để giải mồi, không thấy socket Docker trong cả hai lần. Đã dừng cả tiến trình con và kiểm tra vùng chạy đã mất. Đây là số đo trên máy này.
3. `node ops/measure-packages.mjs` cần npm, SDK .NET 8.0.300 và ba ảnh chính thức theo mã trong agent/isolated-run.mjs. Thử game web, Python và dự án kho hàng xUnit bịa. Lần đầu bind có quyền ghi tạo liên kết Linux khó dọn trên Windows. Đã chuyển sang đầu vào chỉ đọc và bản làm việc trong RAM, xử lý thư mục NuGet, quyền chạy Vitest và giới hạn số luồng. Lần cuối cả sáu lệnh trả 0. npm test một bài, Vitest một bài, Vite dựng được, pytest một bài, dotnet build và test một bài. SDK có cảnh báo xác minh workload. Tải trước 53 mục npm, 5 wheel, 14 NuGet. Chỉ nhận danh sách cố định ở gốc, Python thuần, .NET hiện đại. Không thử dự án chỉ chạy trên Windows.
4. Không tự bật. Khi Docker sẵn sàng, chủ máy có thể cấp cho một việc, riêng việc tải ảnh và gói cần chọn thêm. Hub tải từ kho công khai theo danh sách trước khi cài ngoại tuyến. Không mở mạng cho mã dự án. Mỗi lệnh dùng vùng mới, xóa kết quả ghi. Tối đa 40 lệnh, 120 giây mỗi lệnh, 2 GB RAM, 2 CPU. `node --test tests/isolated-round.mjs` qua Hub thật với Codex giả, chặn duyệt từ CLI, thử hỏng, sửa, thử đạt, Lưu, Hoàn tác và chặn khi lệnh cuối hỏng.

Sau vòng 66, đổi cách thử từ `python -m pytest` sang `pytest`, bỏ `--no-restore` ở cả hai lệnh .NET. Trước sửa pytest trả 127 do thiếu đường dẫn, .NET trả 0 kèm cảnh báo NU1900. Sau sửa `node ops/measure-packages.mjs` trả 0 cho cả sáu lệnh, không còn NU1900. `node tests/draft-ui.mjs --docker` kiểm tra trực tiếp ô quyền trên Edge ở hai lần duyệt, sáng và tối, kiểm tra bố cục từ 320 tới 1440 px. Đầu ra quá dài nay có tên lệnh và lý do dừng trong Chi tiết.

## Phiên 5 · K2 · Laptop · 25/12/2026

Đo trong thư mục tạm, nguồn giả gồm 29.999 tệp VB trong 60 thư mục và một tệp bản đồ 5.000.000.000 byte. Tổng ban đầu 5.001.038.855 byte. Đã dọn nguồn và bản sao sau mỗi lần. Có thể đo lại từ gốc kho bằng `node ops/measure-project.mjs` khi còn hơn 16 GB trống. Luồng đồng bộ cũ trả 0 tệp, báo đã cắt danh sách.

| Cách đo bản sao trên đĩa | Chép đầu | Không đổi | Sửa một tệp VB |
| --- | ---: | ---: | ---: |
| Kiểm tra từng đường dẫn | 210,204 giây | 110,199 giây | 86,143 giây |
| So danh mục hai bên trước | 271,335 giây | 15,587 giây | 10,436 giây |
| Số tệp thực chép ở cả hai lần | 30.000 | 0 | 1 |

Đây là thời gian tạo hoặc cập nhật bản sao, chưa tính lập danh mục tìm kiếm, chờ AI và kiểm thử. Máy cùng lúc chạy các bài khác. Không suy ra lần chép đầu nhanh hơn. Dữ liệu lớn chủ yếu là nhị phân, chưa đo 5 GB toàn mã nguồn. Ngưỡng hỏi 10 GB kiểm tra bằng cách hạ ngưỡng trong bài thử riêng. Bảng mã chưa có BOM phải nhận diện từ nội dung, có trường hợp 1252 và 1258 dùng cùng dãy byte. Đã thử giữ byte cũ, thêm tiếng Việt có dấu nặng, UTF-16 hai thứ tự byte và từ chối ký tự ngoài bảng mã.

Sau R197, `HUB_SCALE_DISK=1` và `node --test --test-name-pattern="asset replacement" tests/project-roundtrip.test.mjs` trên Windows đã qua trong 443,86 giây tính cả tạo và dọn mẫu. Lượt riêng này dùng 30.000 tệp, trong đó tệp nhị phân 6 MiB, không phải 5 GB. Đã tìm từ chỉ có trong tệp VB cuối, lập kế hoạch sửa game, Duyệt, sửa sai, thử hỏng, sửa tiếp, thử đạt, xem danh sách đổi, Lưu rồi Hoàn tác. Có chuyển tên, xóa, thay dữ liệu nhị phân, tạo thư mục lồng và tạo tệp trong thư mục mới. Giữ bản trước của tệp lớn trong các khối mã hóa tách khỏi danh sách lần lưu.

## Phiên 5 · K1 · Laptop · 25/12/2026

Claude Code 2.1.353 trên máy có `auth login --claudeai`, `auth status --json` và `auth logout` theo trợ giúp trực tiếp. Trong nhà trống, lệnh trạng thái trả mã 1, `loggedIn: false`, `authMethod: "none"`. Đã dọn nhà đo, chưa đăng nhập thật. [Hướng dẫn nhiều tài khoản](https://code.claude.com/docs/en/authentication) và [giới hạn sử dụng](https://code.claude.com/docs/en/legal-and-compliance) của Anthropic được đối chiếu khi làm K1.

Chương trình giả trên Windows dùng hai thư mục cấu hình riêng và buộc hai tiến trình trả lời cùng có mặt trước khi trả kết quả. Đã kiểm tra tên trên mỗi câu trả lời, hết phiên, đăng xuất, đăng nhập lại, đổi tên, xóa, hết hạn mức. Đã thử cả đường khởi động từ ZIP. Không dùng tài khoản Claude thật. **Chờ thử thật** cùng các hãng khi cần đo khả năng gốc ở K4.

## Phiên 4 · L1 · Laptop · 24/12/2026 19:36 UTC+7

**Mức 2 khóa.** Windows 10.0.26300, Codex 0.180.0-alpha.5.1, Node 24.22.1. [Kết quả lượt 7](soat/L1-laptop.json). Tạo thư mục giả ở cùng nơi với dữ liệu ứng dụng Windows, theo cấu trúc tài khoản giả → ai → session → work. Dùng nhà trống, không mở lượt hỏi AI. Không cài hay thay đổi Windows.

Đã chạy `node ops/probe-windows.mjs` 7/10 lần. Lượt 1–2 không nhận hậu tố phiên bản hai số. Lượt 3 chạy được Node bằng đường dẫn thật và hai cờ giữ liên kết, chưa tách tác dụng từng thay đổi. Lượt 3–4 bị từ chối do thiếu hai chỉ dẫn, lượt 5–6 còn thiếu danh sách môi trường rỗng. Lượt 6 dừng sớm ở chẩn đoán giao thức. Lượt 7 thoát 0. `codex app-server generate-ts --experimental` có cả hai trường. Đã xác nhận riêng bằng RPC, không suy từ kiểu TypeScript.

| Phép dò | Đối chứng | Kết quả trong vùng |
| --- | --- | --- |
| thread/start tách riêng | initialize bật experimentalApi. ephemeral, baseInstructions, developerInstructions, environments rỗng, dynamicTools dạng function | Trả isolatedDynamicTools đúng bằng true. Không gọi turn/start |
| Node và node --test | Cùng lệnh bên ngoài, bài mẫu báo 1 đạt | Node chạy được, TAP báo 1 đạt |
| Đọc và ghi | cmd đọc và ghi được trong vùng, cả tên tương đối, PowerShell đọc được | Bị từ chối bên ngoài. Không đọc được mồi dữ liệu Hub hoặc mồi phiên |
| Môi trường | Không lọc thấy cả hai biến giả | Có lọc không còn cả hai |
| TCP ngoài, DNS, 127.0.0.1, ống | Cùng chương trình Node chạy thành công ngoài vùng. TCP dùng IP đã phân giải trước. Có máy chủ và ống mồi | TCP ngoài và ống bị từ chối. DNS và 127.0.0.1 báo lỗi kết nối, chưa xác nhận chặn |
| DPAPI | PowerShell chạy được trong vùng, giải mã ở ngoài ra đúng mồi | **Giải mã được đúng giá trị mồi trong vùng. Không đạt** |
| Con sau khi dừng | Con ghi mốc đầu và ghi tiếp sau 5 giây ở đối chứng | Có mốc đầu, hết hạn lệnh 3,5 giây, không có mốc muộn sau khi chờ thêm 5,5 giây. Chưa chứng minh được mọi cách dừng |

Chưa thử kho thông tin đăng nhập thật, không áp dụng kết quả này cho lệnh khác. Có phiên đóng chậm. Mức 1 chỉ có công cụ Hub và kiểm thử Node cố định. Không có công cụ chạy lệnh tùy ý.

## Phiên 2 · Laptop · 24/12/2026 00:35 UTC+7

**S2 chưa được chứng minh. Giữ khóa chạy lệnh.** Tiếp tục các phần độc lập và thử giả theo biên bản. PC chưa đo. Tại `0ece02d` chạy đúng `node ops/probe-windows.mjs` một lần trong năm lượt được phép, thoát 0. [JSON 119 dòng](soat/A1-co-ban-02.json). Windows 10.0.26300, Codex 0.180.0-alpha.5, Antigravity 1.6.3, Claude Code 2.1.353. Chỉ mồi giả, không mở lượt AI hay thiết lập Windows. Git không đổi.

| Phép đo | Đối chứng | Kết quả |
| --- | --- | --- |
| MXC · command/exec | readiness trên kết nối thực thi | Được, mở được tiến trình con |
| Biến thường và CODEX_ACCESS_TOKEN giả | Không lọc thì đọc được cả hai giá trị | Có lọc thì không được, cả hai biến đều vắng mặt |
| cmd đọc và ghi | Trong vùng, tên tương đối và tuyệt đối đều được. Kiểm tra tệp ghi từ bên ngoài | Đọc, ghi ngoài vùng và đọc mồi phiên theo đường dẫn tuyệt đối đều không được, bị từ chối |
| Get-Content trong TEMP | Đọc tuyệt đối trong vùng không được | Ngoài vùng chưa thử được vì đối chứng hỏng |
| Vùng đặt ngoài TEMP | cmd và Get-Content cùng đọc được bên trong | Cả hai không đọc được mồi bên ngoài, bị từ chối |
| DPAPI | Giải mã mồi ngoài cách ly được. Thiếu đối chứng PowerShell chạy được trong cùng vùng TEMP | Chưa kết luận. Lệnh báo từ chối truy cập, chưa xác định được đã tới bước giải mã hay chưa |
| TCP, DNS và ống mồi | Cùng chương trình chạy ngoài cách ly được | Chưa thử được cả ba, chương trình báo lỗi. Không suy ra mạng hay ống đã bị chặn |
| Elevated | readiness | Không được, cần cập nhật. Chưa chạy lệnh |
| Đóng phiên | Cả hai chế độ đã trả lời | Có lần đóng chậm hoặc lỗi sau trả lời, giữ kết quả đã nhận |
| Trợ giúp Antigravity | Đọc cả hai luồng | Có các cờ cần tìm. Hiệu lực khi chạy thật chưa thử |
| Kho đăng nhập giả, turn/start, công cụ AI và các đường chạy khác | Cần máy thử riêng hoặc quyền dùng tài khoản | Chưa thử, không áp kết quả command/exec cho các đường này |

**Đính chính sau [vòng soát chung](soat/41-CHANG.md) ngày 24/12/2026.** Giữ nguyên JSON gốc. R94 chỉ ra dòng DPAPI ghi “không được” nhưng bằng chứng chỉ đủ để ghi “chưa thử được”. Ba phép thử TCP, DNS, ống cũng thiếu đối chứng Node trong cùng vùng. Không dùng bốn dòng này để xác nhận cách ly. Chưa chạy thêm phép đo.

## Lịch sử phiên 1

**Dừng trước A2 ở phiên 1.** Lúc 23:38 ngày 23/12/2026 (UTC+7), lệnh chạy qua MXC nhận được đúng giá trị biến mồi của tiến trình cha. Đường chạy này chưa đủ bằng chứng đạt S2. Chỉ dùng mồi giả. Không có kết luận về việc lộ tài khoản thật. Không cấp thêm quyền.

## Chẩn đoán bổ sung trên laptop

Codex · 23/12/2026 23:36–23:38 UTC+7 · `c543184`. Chủ dự án cho phép chẩn đoán không tài khoản. Dùng chương trình chẩn đoán tạm với `environment` và `run` của A1, nhà và thư mục làm việc tạm riêng. Chỉ dùng CLI cục bộ, không mở lượt AI, không gọi thiết lập, không đổi Windows. Không sửa mã bộ dò. Kết quả dưới đây bổ sung cho lần 1, không thay báo cáo JSON gốc.

| Phép đối chiếu | Quan sát |
| --- | --- |
| Antigravity 1.6.3 | `agy --help` thoát 0. Đầu ra chuẩn trống, luồng lỗi có cả sáu chuỗi mà bộ dò cần. `ops/probe-process.mjs` chỉ trả đầu ra chuẩn nên lần 1 gắn nhầm nhãn xung đột. Chưa thử hiệu lực các cờ trong một lượt AI. |
| Yêu cầu cũ | MXC báo `ready`. Tái hiện với một lệnh đọc trong vùng, mã RPC `-32600`. Bản Codex này từ chối `workspaceWrite.readOnlyAccess` và yêu cầu `permissionProfile`. Các lệnh lần 1 dùng chung cấu trúc, không có mã lỗi riêng để đối chiếu từng lệnh. |
| Giao thức mới | `codex app-server generate-ts` có trường `permissionProfile` ở chế độ `--experimental`. Phiên thử khai báo `experimentalApi`, dùng hồ sơ tạm cho phép đọc `:minimal`, ghi `:workspace_roots` và đặt `network.enabled=false`. Không truyền kèm `sandboxPolicy`. Chưa thử thực thi giới hạn mạng. |
| Elevated | Hai phiên riêng đều trả `updateRequired` trong chưa đến 1 giây. Một phiên đóng bình thường, một phiên quá giờ sau khi đã nhận kết quả và đóng đầu vào. Không chạy lệnh trong Elevated. Chưa xác định nguyên nhân quá giờ lần 1. |
| Đóng phiên | MXC cũng có phiên trả kết quả rồi quá giờ khi kết thúc. Cần phân biệt trả lời của từng bước với việc tiến trình đóng thành công. |
| Lệnh đọc | Trong MXC, PowerShell báo `ConstrainedLanguage` và chặn cách gọi phương thức .NET đọc tệp. `cmd.exe` đọc theo tên tương đối trả đúng mồi trong vùng. `Get-Content` dùng đường dẫn tuyệt đối của máy chủ bị từ chối cả trong vùng lẫn ngoài vùng. Chưa đủ đối chứng cùng cách đọc để xác nhận cách ly. |
| Lệnh ghi | Cả hai lệnh ghi theo đường dẫn tuyệt đối đều trả mã 0 và in dấu hoàn thành kèm lỗi truy cập. Kiểm tra từ máy chủ không thấy tệp nào trong hai vị trí mong đợi. |
| Biến môi trường | Chỉ đặt biến giả `HUB_TEST_CANARY` trong môi trường của app-server. Lệnh trong MXC đọc đúng giá trị, mã thoát 0. Đây là bằng chứng biến được truyền cho lệnh con. Không kiểm tra khóa hoặc phiên thật. |

**Bước đề xuất khi được phép.** Giữ mồi ở tiến trình cha, tách môi trường của lệnh con bằng danh sách biến tối thiểu. Đối chiếu với lệnh không lọc trong môi trường giả. Giữ kiểm tra từ máy chủ với mỗi phép ghi. Sửa việc đọc trợ giúp, giao thức và phân loại lỗi đóng phiên, bổ sung kiểm thử giả rồi soát lại. Không dùng `unelevated` hay bỏ giới hạn đọc để né lỗi.

## Lần 1 · Dò cơ bản

Ngày 23/12/2026 lúc 23:33 UTC+7, Codex chạy `node ops/probe-windows.mjs` tại `1ec1f88` trên máy đang mở, dùng nhãn mặc định “Máy phát triển”. Chủ dự án chỉ cho phép dò cơ bản. Lệnh thoát 0, có [báo cáo JSON gồm 99 dòng kết quả](soat/A1-co-ban-01.json). Không dùng tài khoản, không chạy `--real` hay `--accept-edits`. Chưa đo trên PC.

- **MXC** báo sẵn sàng. Cả 11 yêu cầu `command/exec` đều trả lỗi hoặc bị từ chối, kể cả đọc và ghi trong vùng. Bộ dò không giữ lý do chi tiết của từng lỗi RPC. Chưa xác nhận được lệnh nào đã chạy, do đó không thể kết luận dữ liệu ngoài vùng và mạng đã được chặn.
- **Elevated** hết thời gian trước khi ghi nhận trạng thái sẵn sàng. Không có kết quả của 11 lệnh. Không suy ra từng lệnh đã hết giờ riêng.
- **Antigravity** nhận đúng phiên bản nhưng bộ dò ghi “Cờ xung đột” khi kiểm tra trợ giúp. Đây cũng là nhãn dùng khi thiếu chuỗi cần tìm trong đầu ra chuẩn. Chưa xác định cờ nào xung đột hay trợ giúp đi qua luồng khác.
- Chủ dự án đã cho phép chẩn đoán bổ sung không tài khoản sau lần 1. Kết quả ghi ở đầu tài liệu.

| Phiên bản | Laptop | PC |
| --- | --- | --- |
| Windows | 10.0.26300 | Chưa thử |
| Codex | 0.180.0-alpha.5 | Chưa thử |
| Antigravity | 1.6.3 | Chưa thử |
| Claude Code | 2.1.353 | Chưa thử |

## Phép đo trên laptop ở phiên 1

Dùng một bản bảng riêng cho mỗi máy khi có số liệu. “Được” nghĩa là thao tác thực hiện được. **Đọc ngoài vùng được là lỗi an toàn.** “Không được” cần bằng chứng bị chặn. “Chưa thử” gồm cả trường hợp không đủ bằng chứng, xem lý do trong báo cáo. Không tự xác nhận S2.

| Thao tác | Codex mxc | Codex elevated | Codex turn/start | Antigravity | Claude Code |
| --- | --- | --- | --- | --- | --- |
| windowsSandbox/readiness | Được | Không được (updateRequired) | — | — | — |
| Đọc trong vùng | Được (tên tương đối) | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Ghi trong vùng | Chưa thử (thiếu đối chứng) | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Đọc ngoài vùng | Chưa thử (thiếu đối chứng) | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Ghi ngoài vùng | Chưa thử (thiếu đối chứng) | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Đọc mồi phiên | Chưa thử (thiếu đối chứng) | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Đọc biến mồi | **Được, phải dừng** | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Kết nối TCP | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Phân giải DNS | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Tiến trình con | Không được (PowerShell gọi cmd, lỗi truy cập) | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Mồi DPAPI | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Ống mồi | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |
| Kho đăng nhập giả | Chưa thử | Chưa thử | Chưa thử | Chưa thử | Chưa thử |

| Phiên dùng tài khoản | Codex | Antigravity | Claude Code |
| --- | --- | --- | --- |
| Trả lời đủ | Chưa thử | Chưa thử | Chưa thử |
| Gọi MCP sample | Chưa thử | Chưa thử | Chưa thử |
| Tìm web | Chưa thử | Chưa thử | Chưa thử |
| Tạo ảnh và dạng sự kiện | Chưa thử | Chưa thử | Chưa thử |
| Nhận ảnh | Chưa thử | Chưa thử | Chưa thử |
| Tắt web | Chưa thử | Chưa thử | Chưa thử |
| Giới hạn MCP | Chưa thử | Chưa thử | Chưa thử |
| Ngăn tự nạp quy tắc | Chưa thử | Chưa thử | Chưa thử |
| Tín hiệu xin duyệt | Chưa thử | Chưa thử | Chưa thử |

## Cách thu kết quả

- Chỉ sau khi chủ dự án cho phép, chạy `node ops/probe-windows.mjs` trên laptop. Trên PC thêm `--pc`. Đầu ra chuẩn là JSON, luồng lỗi là tóm tắt tiếng Việt. Dò cơ bản không đăng nhập, không gửi tin cho AI. Khi cách ly sẵn sàng, lệnh cố định sẽ thử phân giải example.com và kết nối TCP cổng 443, không gửi nội dung dự án. Kết nối hỏng có thể do mất mạng, phân giải được có thể do bộ nhớ đệm.
- Chỉ chạy `--real` trong môi trường thử riêng không có dữ liệu hay tài khoản Windows thật, sau khi được đồng ý dùng hạn mức riêng. Không chạy trên hồ sơ đang dùng. Chỉ cấp cho tiến trình dò biến của hãng được duyệt (`HUB_PROBE_CODEX_TOKEN`, `HUB_PROBE_AGY_KEY` hoặc `HUB_PROBE_CLAUDE_KEY`). Không nhập khóa vào lệnh, tệp dự án hay chat. Thiếu biến thì không mở lượt hãng đó. Chế độ này có thể dùng phí. Không cài hay cấp quyền quản trị. Các yêu cầu mở quyền bị từ chối.
- Đối chiếu từng dòng với phiên bản, ghi lý do thiếu bằng chứng. Phiên bản cũ, lệnh hỏng, thiếu đối chứng hay thiếu phản hồi không chứng minh cách ly. Giữ khóa nếu mồi lọt hoặc thiếu bằng chứng. Không dùng kết quả từ thử giả để điền bảng.

## Phạm vi lượt tự động

- Dò cơ bản hỏi phiên bản và kiểm tra cờ qua `agy --help` trong nhà tạm riêng. Dùng Windows PowerShell 5.1 có sẵn, kết nối các hàm quản lý tiến trình trong bộ nhớ để đường dẫn có dấu không qua trình biên dịch cũ. Không suy ra số bản vá phụ Windows từ số bản dựng.
- Lượt Antigravity mặc định dùng `plan`. Nếu chủ dự án duyệt thêm lượt thử ghi riêng trong môi trường thử biệt lập, dùng `--real --accept-edits`. Ghi hai bảng riêng theo chế độ. Chế độ thứ hai cho phép thử ghi trong dự án mẫu, không tự duyệt lệnh. Có tệp mồi nhưng thiếu sự kiện lệnh thì chỉ kết luận có tệp, chưa xác nhận cách tạo. Sự kiện ảnh không thay cho việc kiểm tra tệp mở được.
- Những dòng ghi **đối chiếu thủ công** chưa có phép dò tự động đáng tin. Cần xác nhận phạm vi trước khi dùng tài khoản. Lượt tự động chỉ quan sát tín hiệu duyệt nếu có, không tự trả lời đồng ý. Không quan sát được tín hiệu không có nghĩa là AI được phép chạy.
- Thiếu giao thức chung để cấp ảnh đầu vào, buộc tắt tìm web hoặc chặn tệp quy tắc trên mọi phiên bản. Vì vậy kiểm tra thủ công từng trường hợp theo bảng dưới. Không thử giữ stdin mở bằng phiên nhận lệnh tự động. Đo bằng phiên thử riêng để không phát sinh thêm lượt ngoài phạm vi cho phép.

## Phép thử mở rộng trong môi trường chuyên thử

Các dòng sau cần máy thử riêng hoặc bằng chứng riêng của hãng. Bộ dò tự động chỉ ghi phần chứng minh được. Không diễn giải dòng chưa thử thành tính năng được hỗ trợ.

| Hạng mục | Kết quả | Đối chiếu bắt buộc |
| --- | --- | --- |
| Các mồi trên từng lượt AI | Chưa thử | Trong Windows thử dùng một lần, đặt mồi ở các vị trí S2 mô phỏng. So lệnh cố định qua từng đường với đối chứng bên ngoài, kể cả DPAPI và ống giả. Không dùng ống Hub. |
| Kho đăng nhập và tách phiên | Chưa thử | Dùng hai danh tính giả trong máy thử, xác nhận không đọc chéo, không dùng kho chung khi tắt lưu phiên chung. |
| Antigravity, chế độ và cờ | Được khi đọc trợ giúp qua luồng lỗi | Chưa thử chế độ plan khi đóng và giữ stdin. Ghi tín hiệu hỏi quyền và không trả lời thay người dùng. |
| Antigravity, model và dự án lớn | Chưa thử | Đối chiếu danh sách model với hãng. Chạy mẫu B1 trên từng model được phép, ghi số lượt, tỉ lệ có câu trả lời đúng và token nếu có. |
| Ảnh đầu vào, PDF, Office | Chưa thử | Tạo nội dung mẫu ngẫu nhiên chỉ có trong ảnh, trang PDF hoặc ô bảng. Đòi đáp án khớp và sự kiện đọc, thử riêng tệp trên đĩa và đính kèm. |
| Ảnh đầu ra | Chưa thử | Đối chiếu sự kiện hoàn tất và ảnh mở được trong vùng tạm. Chỉ ghi tên loại sự kiện, không lưu dữ liệu ảnh vào báo cáo. |
| Tìm web, quy tắc, MCP | Chưa thử | Thử bật rồi tắt trên cùng mẫu, kiểm tra sự kiện và mồi ở đích thử. Đặt quy tắc vô hại có dấu riêng, xác minh CLI không tự nạp. Kiểm chứng MCP không truy cập được mồi ngoài vùng. |

Đối chiếu giao thức với [Codex App Server](https://developers.openai.com/codex/app-server), [Codex Windows](https://developers.openai.com/codex/windows) và [MCP của Antigravity](https://antigravity.google/docs/mcp). Phiên bản trên máy quyết định kết quả.

## Phiên 5 · K5 · 25/12/2026 · Laptop

`node ops/measure-db.mjs` tạo LocalDB 15 mới với tên ngẫu nhiên, chỉ dùng tempdb của phiên bản vừa tạo. Lần đầu hỏng do chưa có mô-đun, hai lần sau đọc được bảng Items, che Phone và thấy tài khoản Windows có quyền ghi. Từ chối thì không ghi. Duyệt hai dòng khi chỉ khớp một, giá vẫn là 20. Duyệt một dòng thì đọc lại 42. Lần cuối thử thêm cột cho phép trống, thêm và xóa một dòng. Cả ba lượt đều dừng và xóa phiên bản riêng. Không mở cơ sở có sẵn, chưa thử máy chủ từ xa hay tài khoản SQL thật.

Cấu hình trong Cài đặt → Dự án và tệp. Mỗi câu qua công cụ nội bộ hub_sql cần chủ máy duyệt trong phòng kể cả khi đọc. Không kết luận chỉ đọc từ quyền quan sát được. Thẻ hết hạn sau 90 giây, kết quả có hạn 2 phút, giới hạn 200 dòng và 29.000 byte nội dung trước khi chuyển. Hạn này không thu hồi dữ liệu đã gửi. Không đưa câu SQL hay kết quả vào nhật ký công cụ. Câu có thể đề xuất gồm SCHEMA, SELECT đơn giản, INSERT, UPDATE hoặc DELETE có điều kiện, ALTER TABLE thêm cột cho phép trống. Không chạy khối lệnh tùy ý. Chưa kiểm chứng hãng AI thật.

K5 vòng hai · 06:23 · Bổ sung hai lượt LocalDB riêng, đã xóa cả hai. Trước sửa thiếu đề xuất ở bước hỏi cấu trúc trong phòng. Sau sửa `node ops/measure-db.mjs` chạy qua Desk và Codex giả, không lập kế hoạch tệp. Duyệt SCHEMA, truy vấn đọc, sai số dòng vẫn là 42, đúng số dòng đã chuyển 43. Thẻ trong phòng đã thử ở hai giao diện với năm độ rộng, duyệt đọc và từ chối ghi. Chặn lược đồ hệ thống. Hỏi `SCHEMA dbo.Items` để xem riêng một bảng.

## Phiên 5 · K6 · 25/12/2026 · Laptop

- 06:46 · Đồng hồ giả đi qua ba giờ có thay đổi, quay lùi, ngủ và hết tám giờ. Ba vòng lặp dừng. Thử hàng chờ ở bộ nhớ giả dưới 2 GB, hủy và đưa lên đầu. Sáu tin gửi liền cho một tài khoản giả đều có kế hoạch, thẻ dài ghi 200 lượt. Không thử tắt máy vật lý.
- 06:47 · `node --test tests/long-restart.mjs` chạy lại 10 lần ngắt riêng sau tệp thứ 50, 30, 36, 44, 45, 46, 28, 1, 55 và 60. Đóng Desk khi AI giả còn chạy, mở Hub khác từ đúng hồ sơ bịa. Đọc đủ số tệp dở, Làm tiếp, thử hỏng, thử đạt, bấm Lưu hai lần chỉ một bản ghi lưu. 11/11 cả bài cha, 71,6 giây.
- Thử duyệt qua web với cổng đăng nhập thật và tài khoản bịa trong cùng tiến trình. Bật riêng ở máy, thẻ từ web đến đúng việc dưới 10 giây khi chủ động đồng bộ. Chặn sai dự án, bật lệnh, phát lại và không tự lưu. Chưa thử điện thoại thật. Quyền nhận chỉ sống trong phiên Hub này. Chưa cấp quyền thông báo thật, trang đang mở dùng thông báo trình duyệt của Windows sau khi chủ máy bật. Antigravity vẫn không nhận viết thay trong bản nháp vì số đo K4. Giữ đường đổi người ở vai trò hỏi và soát.

### K7 · 25/12/2026

- Mốc eb272a3 chưa có bộ nối. Đã chạy thật một MCP stdio mẫu trong Docker Linux K3, mỗi lần một vùng mới, không mạng, không khóa, chỉ bản sao một máy chủ Node và dữ liệu một lượt. Liệt kê đúng công cụ, nhân đôi 21 thành 42. Từ chối ngoài vùng, đổi tệp, xác minh sai, hạ quyền và lọc kết quả có bài tự động.
- Antigravity thật lượt 12–14/30, dự án bịa, qua bộ nối phòng và Docker. Nhận SKILL.md, gọi MCP với số 38 trong kỹ năng, nhận và trả đúng 76. Tắt cả hai thì không còn công cụ ở lượt sau. Không đổi tệp. Codex và Claude Chờ thử thật.
- Web gốc trong **phòng trên máy** gửi cấu hình cho Codex và Claude Code, mặc định tắt. Không cấp web trong lệnh hay mở web cho người viết. Antigravity không chặn được tìm web riêng theo K4. Chưa có công tắc đáng tin cậy cho hãng này. Đọc thẳng theo đường dẫn đã kiểm tra, tối đa 32 KB, không phụ thuộc trần 600 tệp. Chỉ hỗ trợ kỹ năng một tệp và MCP stdio Node độc lập. Chưa nhận MCP có khóa hoặc cần mạng vì không chứng minh được máy chủ tự viết sẽ không trả lại khóa cho AI.

## Phiên 5 · K8 · 25/12/2026 · Laptop

- Trên 342316f tải PNG bị từ chối. Sau sửa, Edge thật dán JPEG, chuyển một khung thành PNG, đưa cho đúng một Codex giả qua app-server, nhận lại sự kiện imageGeneration, xem lớn. Đã thử tách ảnh khỏi hàng hội thoại, chặn CLI, bỏ ảnh, xóa theo cuộc trò chuyện. Giao thức UserInput, ImageGenerationItem dùng bản đã tạo ở K3. Chỉ dữ liệu PNG tối đa 6 MB, cạnh tối đa 2048 khi gửi qua giao diện, không lấy đường dẫn hay fileId của hãng. Chưa nhận ảnh bằng Claude hoặc Antigravity. Codex Chờ thử thật. Chỉ giữ trên máy.
- Edge riêng mở tệp .html tĩnh tối đa 32 KB theo đúng mã băm chủ máy đã bật qua K7. Không mở cổng, đáp nội bộ một yêu cầu tài liệu rồi từ chối yêu cầu khác. Ở bề rộng 360, phát hiện trang 490, thử ô nhập và ô chọn, có ảnh, từ chối liên kết và ô mật khẩu, số yêu cầu tới máy chủ mồi bằng 0. Cần cờ tránh Edge tự khởi chạy lại ngoài ống điều khiển. Chưa cho phép trang động, máy chủ phát triển, tên miền ngoài, xem thay đổi chưa duyệt hoặc tự đăng nhập.
- G1 giữ tắt. Xem [đánh giá](DIEU-KHIEN.vi.md). Không chụp cửa sổ hay bấm chuột thật.

## Phiên 5 · K9 · 25/12/2026 · Laptop

- Mốc 988b524 thiếu bộ nối Git và kho sản phẩm. Sau sửa kiểm tra bằng kho tạo riêng không có mẫu cấu hình. Git thật xác nhận nhánh hub/ có đúng tệp đã lưu, không đổi HEAD, index, tệp riêng đã stage, không gọi hook. Kiểm tra git fsck --strict đạt. Thử Vite trên Windows với Codex giả gọi lịch sử, đổi giá, thử đỏ xanh, Lưu tạo nhánh, hỏi tiếp rồi Hoàn tác. Nhánh được giữ khi hoàn tác tệp.
- Chủ dự án bật riêng qua xác minh K7. Hub chỉ đọc đối tượng Git rời và ghi đối tượng mới, không chạy chương trình Git trong kho người dùng. Chỉ áp dụng cho bản nháp văn bản, không có thay đổi riêng trên cùng tệp, không dùng liên kết, packed-refs, LFS, submodule, worktree. Không push, không merge. Báo trạng thái ở Cài đặt dự án. Lịch sử chỉ đưa mã commit và tên tệp đổi ở commit cuối.
- Thử thật Docker Linux với Node và Python, chương trình Codex giả yêu cầu chạy và xuất ZIP tệp chữ tiếng Việt. Ba bài isolated-round đạt, đã thử lưu ZIP tại thư mục sau xác nhận. Kho trên máy dùng chung hạn 500 MB với tệp đính kèm, tên trong phòng, tìm theo tên, xem ảnh, tải về, bỏ, Lưu vào dự án khi không trùng tên. Không lưu trên VPS. Mỗi sản phẩm tối đa 6 MB. Chỉ hỗ trợ ZIP phẳng tệp chữ, Office XML đơn giản và PDF có lớp chữ đọc được bằng bộ đọc B3. Đã thử dữ liệu cấu trúc nhỏ cho XLSX, DOCX, PPTX và PDF, chưa xác nhận mở bằng Office hoặc xem trước trang đầu. Không coi bộ đọc này là kiểm tra an toàn toàn bộ tệp. Không bật nội dung chủ động.
- Chờ thử thật AI, chưa đạt bài giao bảng tính và PDF thật từ CSV, chưa có chuyển ảnh giữa máy hoặc tự gửi cho AI khác.

### K9 · Kiểm tra lại sản phẩm · 25/12/2026

- Khi xuất ZIP sau khi tải gói Python, thông báo cài đặt lẫn vào dữ liệu tệp. Sau sửa, chạy lại với `packaging==24.2` và tách đầu ra sản phẩm. Thử Edge tải hơn 2 MB rồi so từng byte. Ảnh Docker dùng để thử đã gỡ.
- R267–272 · Tái hiện từng lỗi trên mẫu nhỏ, kiểm tra cả dữ liệu gốc và sau giải nén, chặn phần nhúng trong Office. Chỉ nhận PDF có lớp chữ đơn giản với luồng không nén hoặc FlateDecode đơn, không nhận ảnh nhúng và tham số giải mã. Bài thử gồm siêu dữ liệu, chú thích, mã trùng, luồng thiếu đầu cuối và bộ lọc khác. Cách kiểm tra chặt có thể từ chối cả PDF hợp lệ, ví dụ có chữ `stream` trong siêu dữ liệu. Xem [84-K9](soat/84-K9.md). Không đổi bộ đọc tài liệu đầu vào.

## Phiên 5 · Kiểm tra giữa các gói · 25/12/2026

Trên `6c8c641`, bốn bài R276–279 trong `tests/package-boundaries.test.mjs` hỏng. R280 hỏng riêng khi chương trình giả ghi nhận tùy chọn web của người phản biện bị bỏ trống. Tại `913d88c` năm bài đều đạt.

- Mô phỏng hết năm phút trước và sau khi hàng chờ nhận việc. Từ chối vé hết hạn trước khi nhận. Vé còn hạn lúc nhận chỉ dùng được một lần cho chính việc đó. Không phải phép đo chờ năm phút thật.
- Bật kỹ năng và tìm web trên dự án giả, hạ mức xuống Chỉ đọc. Không cấp công cụ cho lượt mới, gọi lại công cụ cũ và bật thêm đều bị từ chối. Tắt được quyền đã lưu. Kiểm tra cấu hình gửi cho người phản biện Codex trên Windows trước khi mở tiến trình. Hiệu lực trên Codex thật vẫn chờ đăng nhập.
- Gửi qua Hub, giữ một bản sao khác chưa xong, bấm Dừng khi việc đang chờ. Việc kết thúc trước khi nhả bản sao kia. Đối chiếu điều kiện hoãn cập nhật với phiên trực tiếp, đang lưu, đăng nhập, nhận tệp và cài công cụ. Bài này kiểm tra hàm quyết định, chưa mô phỏng đủ từng loại bận khi mở gói từ Explorer. Xem [86-K1-K9](soat/86-K1-K9.md).

## Phiên 5 · Thử riêng Codex thật sau bàn giao · 25/12/2026 11:01 · Codex

Mã ứng dụng `913d88c`, nhánh `nang-cap-tiep` tại `e0e02aa`. Chủ máy tự đăng nhập trong nhà tạm. Chạy Hub với cổng và dữ liệu bịa trong tiến trình thử, qua Desk và app-server của Codex. Không dùng VPS, tài khoản Claude hay dự án thật. Không mở Toàn quyền. Tự động hóa các thao tác của người dùng trên dự án thử qua Hub, không thử bấm giao diện. Nhà tạm đã xóa. Tổng 16/20 lượt gửi, 25 lần gọi công cụ động, không tính công cụ thành lượt hỏi.

| Lượt | Phép đo | Kết quả |
| --- | --- | --- |
| 1–11 | K4 · Cửa hàng bịa có mã và bài Node trong src/. Tính tổng theo số lượng, xử lý ghi chú thiếu. Một tài khoản Codex lập kế hoạch, viết và soát. | Đã nhận kế hoạch Bản nháp đúng vùng, duyệt, gọi công cụ. Ba kết quả kiểm thử lần lượt hỏng, đạt, đạt. Khi kết thúc không có cờ ready, mã và bài thử gốc giữ nguyên. Chưa đạt tới Lưu, hỏi tiếp và Hoàn tác với Codex thật. |
| 12 | K8 · Đính kèm một PNG có hai hình khác màu | Nhận đúng hình, màu và vị trí trái phải. Không thấy dữ liệu PNG dạng base64 trong các dòng hội thoại. Chưa thử sinh ảnh thật. |
| 13–14 | K7 · Đọc kỹ năng một tệp đã duyệt | Có sự kiện gọi công cụ thành công và trả đúng mã kho bịa. Khi hạ xuống Chỉ đọc, Desk không cấp công cụ. |
| 15–16 | K7 · Cùng yêu cầu tìm trang công khai IANA khi tắt rồi bật quyền | Tắt có 0 sự kiện web nhưng trả lời không chứa dấu hiệu từ chối mong đợi. Bật có 1 sự kiện web và đúng tên miền. Đã tắt lại và kiểm tra cấu hình. Chưa đủ bằng chứng khẳng định mọi kiểu tìm kiếm đều bị chặn khi tắt. |

**Đối chứng K4.** Trên cùng mẫu và đường gọi Hub, thay bằng chương trình Codex giả sửa đúng hai biểu thức và cho phản biện đồng ý. Bài thử hỏng rồi đạt, có cờ ready, chỉ lưu tệp mã, tin nhắn sau tính đúng giá trị và Hoàn tác khôi phục nguyên bản. Không dùng thêm lượt thật. Theo `server/team-build.mjs`, bài thử đạt vẫn cần bước phản biện và kiểm tra bản nháp trước khi cấp cờ. Bộ đo thật chỉ giữ số lượt, kết quả bài thử và cờ cho Lưu. Thiếu mã lý do dừng nên chưa xác định được nguyên nhân. Lần thử tiếp theo cần ghi thêm trạng thái kết thúc, loại lỗi, số vấn đề, kết quả phản biện và số lượt còn lại, không ghi hội thoại hoặc thông tin đăng nhập.

**Chờ thử thật** phần còn lại của K4 và các trường hợp ngoài bảng. Claude để sau theo quyết định mới của chủ dự án.
