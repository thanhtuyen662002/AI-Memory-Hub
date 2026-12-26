// The user guide of the website and of Hub Windows. **Bold** is the name of
// something on a screen, and tests/guide.test.mjs looks for each of these names.
export type Topic = {
  id: string;
  title: string;
  steps?: string[];
  tips?: string[];
  // The section of the settings where this is done.
  open?: { at: string; label: string };
  // Only for whoever has this section.
  needs?: string;
};
export const topics: Topic[] = [
  {
    id: "start",
    title: "Bắt đầu trong 5 bước",
    steps: [
      "Cài Hub Windows trên máy của bạn và bấm **Cho phép** để kết nối máy.",
      "Trong Hub Windows, mở **Cài đặt**, vào **Tài khoản AI** và đăng nhập AI bạn đang có, ví dụ Codex với gói ChatGPT.",
      "Vào **Thư mục & máy**, bấm **Chọn thư mục** cho dự án đã có mã nguồn.",
      "Bấm **Mở phòng trò chuyện**, chọn dự án ở góc trên bên trái, viết việc cần làm rồi bấm **Gửi**.",
      "AI muốn sửa tệp thì Hub hỏi trước. Xong việc, xem thay đổi rồi chọn **Lưu** hoặc **Bỏ**.",
    ],
  },
  {
    id: "where",
    title: "Cái gì nằm ở đâu",
    tips: [
      "Trên máy của bạn: AI chạy, mã nguồn và toàn bộ cuộc trò chuyện.",
      "Trên web: chỉ ghi nhớ và bản tóm tắt ngắn của từng cuộc trò chuyện, để các máy cùng dùng.",
      "Muốn dùng cùng mã nguồn trên PC và laptop thì đưa qua GitHub. Hub không chép tệp giữa các máy.",
      "Muốn đọc đủ một cuộc trò chuyện thì mở Hub Windows trên máy đã làm. AI ở máy khác vẫn biết việc đó qua bản tóm tắt.",
      "Hub viết bản tóm tắt khi một lượt làm xong. Xóa bản tóm tắt trên web không xóa cuộc trò chuyện trên máy.",
    ],
  },
  {
    id: "install",
    title: "Thêm máy tính Windows",
    steps: [
      "Trên trang web, mở **Cài đặt**, vào **Máy của bạn** rồi bấm **Tải Hub Windows**. Đã có máy khác thì bấm **Thêm máy** trước.",
      "Mở tệp Cai-Hub-Windows.exe vừa tải. Hub tự cài trong khoảng nửa phút, tạo biểu tượng ở màn hình chính và menu Start rồi mở ra.",
      "Bấm **Chọn thư mục**, chọn một thư mục trống cho các dự án, rồi bấm **Kết nối máy này**.",
      "Trang web mở ra. Kiểm tra đúng tên máy, rồi bấm **Cho phép**.",
    ],
    tips: [
      "Nếu Windows báo “Windows đã bảo vệ PC của bạn”, bấm **Thông tin thêm** rồi **Vẫn chạy**. Báo như vậy vì tệp chưa mua chữ ký của Microsoft.",
      "Mỗi máy chỉ cài một lần, và chỉ cài trên máy của riêng bạn. Không cần cài thêm Node.js.",
      "Máy đã có Hub bản cũ thì mở tệp cài là được. Dữ liệu và đăng nhập giữ nguyên. Thư mục Hub cũ đã giải nén không còn dùng tới.",
      "Hub Windows tự cập nhật khi trang có bản mới. Ngày của bản đang dùng nằm cuối trang chính của Hub Windows.",
      "Muốn gỡ: mở Cài đặt của Windows, vào Ứng dụng, chọn Hub Windows rồi bấm Gỡ cài đặt. Dự án và cuộc trò chuyện vẫn còn trên máy.",
    ],
  },
  {
    id: "folders",
    title: "Dự án và thư mục mã nguồn",
    open: { at: "sync", label: "Mở thư mục và máy" },
    steps: [
      "Trong Hub Windows, vào **Thư mục & máy**.",
      "Dự án đã có mã nguồn: bấm **Chọn thư mục** và chọn thư mục đang chứa mã nguồn đó.",
      "Dự án mới: tạo một thư mục con trong **Thư mục dự án**, bỏ tệp vào. Hub tự thêm dự án.",
    ],
    tips: [
      "Đổi ý thì mở dấu ba chấm của dự án, chọn **Chọn thư mục khác** hoặc **Bỏ liên kết**. Tệp luôn giữ nguyên.",
      "Dự án không dùng nữa thì bấm **Ẩn dự án này**. Ghi nhớ vẫn còn và có thể hiện lại.",
    ],
  },
  {
    id: "chat",
    title: "Nhắn việc và gọi đúng AI",
    tips: [
      "Chọn AI: gõ @ rồi chọn tên, bao nhiêu AI cũng được. AI đầu tiên phụ trách. Không gọi ai thì Hub tự chọn.",
      "Nhắn thêm khi AI đang làm: cứ viết và gửi, không cần chờ xong.",
      "Dừng giữa chừng: bấm **Dừng**. Muốn chạy lại thì bấm **Gửi lại**.",
      "Gửi kèm tệp: bấm **Đính kèm tệp**, hoặc kéo thả tệp vào khung chat.",
      "Đổi model: bấm **Model tự động** dưới ô tin nhắn. Để nguyên thì Hub chọn model hợp với từng việc.",
      "Tìm lại: gõ vào **Tìm cuộc trò chuyện**. Chưa thấy thì bấm **Tìm trong mọi dự án**.",
      "Mất mạng vẫn mở được Hub và đọc lại trò chuyện. AI cần mạng để trả lời. Ghi nhớ và bản tóm tắt tự gửi khi có mạng lại.",
      "Tắt máy giữa lượt thì lượt đó dừng.",
    ],
  },
  {
    id: "approve",
    title: "Duyệt, xem thay đổi và hoàn tác",
    steps: [
      "Đọc thẻ hỏi: AI nào sửa, sửa tệp nào, để làm gì.",
      "Bấm **Duyệt và làm** nếu đồng ý. Muốn khác đi thì nhắn tiếp, kế hoạch cũ sẽ được thay.",
      "Chờ các AI viết và soát lại cho nhau trên một bản nháp. Tệp gốc chưa đổi.",
      "Bấm **Xem thay đổi** để so bản cũ với bản mới, rồi chọn **Lưu** hoặc **Bỏ**.",
      "Lưu rồi mà không ưng thì bấm **Hoàn tác** và xác nhận.",
    ],
    tips: [
      "Kết quả chưa đạt: dự án chưa đổi gì. Chọn **Làm tiếp**, **Xem bản nháp** hoặc **Bỏ**.",
      "Kiểm thử đã đạt nhưng AI soát vẫn chưa đồng ý: bấm **Xem và lưu**, đọc kỹ, rồi chọn **Vẫn lưu** nếu bạn thấy ổn.",
      "Hoàn tác ở đúng máy đã lưu.",
      "Codex và Claude Code sửa được bản nháp. Các AI khác có thể soát lại.",
      "Không muốn ngồi bấm: ở Hub Windows mở **Cài đặt**, phần **Quyền AI trên máy này**, chọn **Tự làm**. Hub tự duyệt, làm tới khi xong và tự lưu. Bạn vẫn bấm **Dừng** và **Hoàn tác** được.",
      "Đổi cài đặt lúc nào cũng được, kể cả khi AI đang làm. Việc đang chạy giữ mức cũ, việc sau dùng mức mới. Thư mục và tên tài khoản đang dùng thì Hub tự đổi ngay khi AI làm xong.",
    ],
  },
  {
    id: "accounts",
    title: "Đăng nhập tài khoản AI",
    open: { at: "accounts", label: "Mở Tài khoản AI" },
    steps: [
      "Trong Hub Windows, vào **Tài khoản AI**, bấm **Kết nối tài khoản** rồi chọn loại AI.",
      "Làm theo từng bước trên màn hình. Mỗi máy đăng nhập một lần.",
      "Đặt **Tên gọi**, rồi bấm **Xong**. Từ nay gõ @ và tên đó để gọi AI này.",
    ],
    tips: [
      "Có nhiều tài khoản Codex thì bấm **Kết nối tài khoản** cho từng cái. Trước mỗi lần, đổi sang tài khoản đó trên chatgpt.com.",
      "Tài khoản Antigravity đầu tiên dùng luôn tài khoản Google đang đăng nhập trong Antigravity trên máy. Từ tài khoản thứ hai, bấm **Kết nối tài khoản** rồi chọn đúng tài khoản trên trang Google.",
      "Tài khoản đã có ở máy khác hiện sẵn tên trong mục **Chưa đăng nhập trên máy này**.",
      "Dưới tên mỗi tài khoản là email đang đăng nhập. Email chỉ hiện trên máy này, không gửi lên VPS.",
      "Tài khoản ngừng chạy: bấm **Đăng nhập lại** ngay trên dòng đó.",
      "Thiếu chương trình AI trên máy thì cài ở **Công cụ AI trên máy**.",
      "AI chạy bằng quyền Windows của bạn. Chỉ dùng trên máy của riêng bạn.",
    ],
  },
  {
    id: "memory",
    title: "Để các AI ghi nhớ",
    steps: [
      "Trên trang web, xem ngay ở cột **Ghi nhớ**. Trong Hub Windows, bấm **Mở Ghi nhớ** ở góc trên bên phải.",
      "Bấm **Thêm ghi nhớ**, viết điều mọi AI trong dự án cần biết, rồi bấm **Lưu**.",
      "Bật **Luôn áp dụng** nếu mọi tin nhắn đều cần điều này.",
    ],
    tips: [
      "Việc dài có **Thẻ việc** ở đầu bảng **Ghi nhớ** trong Hub Windows: đã xong gì, còn gì. Việc dở trên máy khác thì chọn **Làm tiếp ở máy này** trong dấu ba chấm của việc đó.",
      "Trong Hub Windows, chọn **Xem nguồn gốc** để biết ghi nhớ đến từ đâu. Bấm tên một tệp dưới kết quả để xem lượt nào đã sửa nó.",
      "Cách nhanh hơn: nhắn “Hãy nhớ giao hàng miễn phí từ 500 nghìn”.",
      "Giữ lại một câu trả lời: bấm hình dấu trang dưới câu đó.",
      "Dùng cho mọi dự án: mở dấu ba chấm của ghi nhớ, chọn **Dùng cho mọi dự án**.",
      "Hub thấy các điều giống hoặc ngược nhau thì gom vào **Có thể trùng hoặc trái nhau**. Bấm **Chỉ giữ điều này** ở điều đúng. Điều còn lại nằm trong phần Đã bỏ, vẫn lấy lại được.",
      "AI hiểu cả khi bạn hỏi bằng từ khác: giữ **Tìm bộ nhớ theo ý nghĩa** bật trong trang chính của Hub Windows. Mỗi máy tải khoảng 145 MB một lần.",
    ],
  },
  {
    id: "documents",
    title: "Đưa tài liệu của dự án vào cho AI tra",
    steps: [
      "Trên trang web, tìm phần **Tài liệu**. Trong Hub Windows, bấm **Mở Ghi nhớ** ở góc trên bên phải, rồi chọn Tài liệu.",
      "Bấm **Thêm tài liệu**, hoặc kéo tệp thả vào đó. Nhận PDF, Word, Excel, PowerPoint, CSV, TXT và MD.",
      "Hỏi AI như bình thường. AI tự tra trong tài liệu và nói lấy từ tệp nào, trang nào.",
    ],
    tips: [
      "Tài liệu mật của công ty: thêm bằng Hub Windows và bật **Chỉ giữ trên máy này** trước. Tài liệu không lên VPS và không sang máy khác. AI bạn hỏi vẫn đọc được phần nó tra, như khi bạn dán vào chat.",
      "Bấm vào tên tài liệu để xem đúng phần chữ AI đọc được.",
      "PDF chụp từ giấy không có chữ để đọc. Hãy xuất lại từ phần mềm gốc.",
      "Có bản mới thì thêm tệp cùng tên, bản mới thay bản cũ.",
      "Hub chỉ giữ phần chữ. Hình vẽ trong tài liệu không được đọc, và tệp gốc vẫn nằm ở chỗ của bạn.",
    ],
  },
  {
    id: "direct",
    title: "Mở thẳng Codex, Claude Code hoặc Antigravity",
    steps: [
      "Trong trang chính của Hub Windows, bật **Cho AI mở trực tiếp đọc bộ nhớ chung**.",
      "Mở AI trong thư mục của dự án. AI đọc được ghi nhớ và bản tóm tắt của dự án đó.",
      "Bật **Lưu hội thoại trên máy này** để những gì bạn nói với các AI đó cũng vào Hub.",
    ],
    tips: [
      "Hub chỉ lưu cuộc trò chuyện mở trong thư mục dự án. Phiên do chương trình khác tự gọi AI được bỏ qua. Muốn lưu cả hai thì bấm **Chọn ứng dụng và nơi lưu**, rồi bật **Lưu cả phiên tự động và phiên ngoài dự án**.",
      "AI đó tự tìm được trong toàn bộ ghi nhớ và việc đã làm của dự án, không chỉ phần mới nhất.",
      "Muốn xóa hết những cuộc đã lưu trong một dự án, bấm nút thùng rác cạnh nhóm **Từ ứng dụng khác**. Bản gốc trong ứng dụng kia vẫn còn.",
      "Đưa cuộc trò chuyện cũ từ ChatGPT, Claude hoặc Gemini vào ở mục **Nhập hội thoại** trong Hub Windows.",
    ],
  },
  {
    id: "disk",
    title: "Xem và dọn dung lượng trên máy",
    open: { at: "disk", label: "Mở Dung lượng" },
    needs: "disk",
    tips: [
      "Mục **Dung lượng** cho biết bộ nhớ, bản sao dự án và từng tài khoản AI chiếm bao nhiêu chỗ.",
      "Mỗi ngày Hub tự xóa phiên cũ quá 30 ngày và bản sao dự án không dùng quá 14 ngày. Muốn có chỗ ngay thì bấm **Dọn**.",
      "Bản nháp chưa lưu không bao giờ tự mất.",
      "Muốn đưa cả Hub sang ổ khác thì bấm **Đổi chỗ** ở nhóm **Chỗ lưu**. Chương trình và dữ liệu nằm gọn trong một thư mục **Hub Windows**. Mất điện giữa chừng cũng không mất gì, vì bản cũ chỉ bị xóa khi bạn bấm **Xóa bản cũ**.",
      "Sau khi đổi chỗ, bấm **Gộp vào Hub** để đưa thư mục dự án vào ngăn Projects cạnh đó. Hub không bao giờ tự dọn mã nguồn của bạn.",
      "Codex, Claude Code và Antigravity cài riêng trên Windows giữ dữ liệu của chúng. Hub chỉ cho bạn xem chúng chiếm bao nhiêu.",
    ],
  },
  {
    id: "storage",
    title: "Dung lượng trên web",
    open: { at: "storage", label: "Mở Dung lượng" },
    needs: "storage",
    tips: [
      "Mỗi thành viên có 2 GB cho ghi nhớ, tài liệu và bản tóm tắt. Xem đã dùng bao nhiêu ở mục **Dung lượng**.",
      "Hết chỗ thì xóa bớt tài liệu, ghi nhớ và bản tóm tắt cũ. Phần mới vẫn an toàn trên máy và tự gửi khi có chỗ.",
      "Cuộc trò chuyện từ trước còn nằm trên VPS chỉ mất khi bạn bấm **Xóa khỏi VPS**. Nút này chỉ mở khi một máy của bạn đã có đủ.",
      "Muốn bắt đầu lại từ đầu thì bấm **Xóa sạch**. Mọi ghi nhớ, tài liệu, bản tóm tắt, cuộc trò chuyện, bản nháp chưa lưu và mốc hoàn tác mất khỏi VPS và khỏi Hub trên mọi máy, không lấy lại được. Bật **Xóa cả các dự án** nếu muốn danh sách dự án cũng trống. Mã nguồn và tài khoản AI vẫn còn.",
    ],
  },
  {
    id: "security",
    title: "Giữ an toàn cho tài khoản",
    open: { at: "security", label: "Mở Bảo mật" },
    needs: "security",
    tips: [
      "Hãy cất mật khẩu cẩn thận, vì không ai đặt lại được khi bạn quên.",
      "Chỉ chọn **Ghi nhớ đăng nhập trên máy này** trên máy của riêng bạn.",
      "Nên bật xác minh hai bước, và cất mã khôi phục ở nơi khác ngoài điện thoại.",
      "Mất máy tính: vào **Bảo mật**, tìm máy đó rồi bấm **Đăng xuất**.",
      "Thấy nơi đăng nhập lạ: đổi mật khẩu ngay, mọi nơi khác sẽ bị đăng xuất.",
    ],
  },
  {
    id: "members",
    title: "Mời và quản lý thành viên",
    open: { at: "members", label: "Mở Thành viên" },
    needs: "members",
    steps: [
      "Bật xác minh hai bước trong mục **Bảo mật** trước.",
      "Vào **Thành viên**, nhập email rồi bấm **Tạo liên kết mời**.",
      "Gửi liên kết cho đúng người đó. Hub không tự gửi email, và liên kết có hạn 24 giờ.",
    ],
    tips: [
      "Mỗi dòng cho biết người đó đang dùng bao nhiêu trong 2 GB.",
      "Liên kết hết hạn thì bấm **Mời lại**, gửi nhầm thì bấm **Hủy lời mời**.",
      "**Khóa** đăng xuất một người nhưng giữ dữ liệu. **Mở khóa** cho họ dùng lại.",
    ],
  },
];
