// The user guide of the website. **Bold** is the name of something on a screen,
// and tests/guide.test.mjs looks for each of these names in the pages.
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
      "Mở **Cài đặt**, vào **Tài khoản AI** và kết nối AI bạn đang có, ví dụ Codex với gói ChatGPT.",
      "Chọn dự án ở góc trên bên trái, rồi bấm **Cuộc trò chuyện mới**.",
      "Viết việc cần làm bằng lời bình thường, rồi bấm **Gửi**. Hub tự chọn AI phụ trách.",
      "AI muốn sửa tệp thì Hub hỏi trước. Đọc danh sách tệp rồi bấm **Duyệt và làm** hoặc **Không làm**.",
      "Bấm **Xem thay đổi** để xem kết quả. Không ưng thì bấm **Hoàn tác**.",
    ],
  },
  {
    id: "chat",
    title: "Nhắn việc và gọi đúng AI",
    tips: [
      "Chọn AI: gõ @ rồi chọn tên, tối đa 4 AI. AI đầu tiên phụ trách. Không gọi ai thì Hub tự chọn.",
      "Nhắn thêm khi AI đang làm: cứ viết và gửi, không cần chờ xong.",
      "Dừng giữa chừng: bấm **Dừng**. Muốn chạy lại thì bấm **Gửi lại**.",
      "Gửi kèm tệp: bấm **Đính kèm tệp**, hoặc kéo thả tệp vào khung chat. Mỗi tin nhận 10 tệp chữ, Word, Excel hoặc PowerPoint, mỗi tệp đến 20 MB. PDF thường chưa đọc được, hãy lưu thành Word.",
      "Đổi model: bấm **Model tự động** dưới ô tin nhắn. Để nguyên thì Hub chọn model hợp với từng việc.",
      "Tìm lại: gõ vào **Tìm cuộc trò chuyện**. Chưa thấy thì bấm **Tìm trong mọi dự án**.",
      "Hub luôn hỏi trước khi dùng tài khoản tính phí. Chỉ bấm **Gửi và chấp nhận phí** nếu bạn đồng ý.",
    ],
  },
  {
    id: "approve",
    title: "Duyệt, xem thay đổi và hoàn tác",
    steps: [
      "Đọc thẻ hỏi: AI nào sửa, sửa tệp nào, để làm gì.",
      "Bấm **Duyệt và làm** nếu đồng ý. Muốn khác đi thì nhắn tiếp, kế hoạch cũ sẽ được thay.",
      "Chờ các AI viết và soát lại cho nhau. Hub chỉ lưu khi người soát đồng ý và không có bài kiểm thử nào hỏng thêm.",
      "Lưu xong, bấm **Xem thay đổi** để so bản cũ với bản mới.",
      "Không ưng thì bấm **Hoàn tác**, rồi xác nhận.",
    ],
    tips: [
      "Khi AI chạy trong Hub Windows: xong việc thì tệp gốc vẫn chưa đổi. Bấm **Xem thay đổi**, rồi chọn **Lưu** hoặc **Bỏ**.",
      "Kết quả chưa đạt: dự án chưa đổi gì. Chọn **Làm tiếp**, **Xem bản nháp** hoặc **Bỏ**.",
      "Kiểm thử đã đạt nhưng AI soát vẫn chưa đồng ý: bấm **Xem và lưu**, đọc kỹ, rồi chọn **Vẫn lưu** nếu bạn thấy ổn.",
      "Hoàn tác được 5 lần lưu gần nhất của mỗi dự án.",
      "Trên Hub Windows, Codex và Claude Code có thể sửa bản nháp. Trên máy chủ, Codex viết và các AI khác có thể soát lại.",
    ],
  },
  {
    id: "accounts",
    title: "Kết nối tài khoản AI",
    open: { at: "accounts", label: "Mở Tài khoản AI" },
    steps: [
      "Vào **Tài khoản AI**, bấm **Kết nối tài khoản** rồi chọn loại AI.",
      "Có gói ChatGPT thì chọn Codex. Bấm **Sao chép mã và mở trang**, dán mã vào trang ChatGPT rồi xác nhận.",
      "Có tài khoản Google thì chọn Antigravity. Bấm **Mở trang Google**, chép mã nhận được vào **Mã từ Google** rồi bấm **Hoàn tất đăng nhập**.",
      "Có khóa API thì chọn Claude Code hoặc Gemini, dán khóa rồi bấm **Kết nối**. Loại này tính phí theo lượt.",
      "Đặt **Tên gọi**, rồi bấm **Xong**. Từ nay gõ @ và tên đó để gọi AI này.",
    ],
    tips: [
      "Tài khoản ngừng chạy: bấm **Đăng nhập lại** hoặc **Thay token** ngay trên dòng đó.",
      "Dự phòng khi hết hạn mức đang tắt sẵn, vì tài khoản dự phòng tính phí.",
    ],
  },
  {
    id: "files",
    title: "Dự án và tệp",
    open: { at: "files", label: "Mở Dự án & tệp" },
    steps: [
      "Vào **Dự án & tệp**, bấm **Dự án mới**, đặt tên rồi bấm **Tạo dự án**.",
      "Bấm **Tải lên**, rồi chọn **Chọn tệp** hoặc **Chọn cả thư mục**.",
      "Xem danh sách, rồi bấm nút tải lên. Tệp bị bỏ lại luôn có lý do đi kèm.",
    ],
    tips: [
      "Dự án nhận mã nguồn và tệp văn bản: mỗi tệp đến 400 KB, mỗi dự án đến 600 tệp và 3 MB.",
      "Ảnh, PDF, tệp Office, CSV và tệp có thể chứa mật khẩu không được tải lên dự án. Muốn AI đọc tệp Office thì gửi kèm trong tin nhắn.",
      "Không dùng nữa thì bấm **Ẩn dự án này**. Tệp vẫn còn và có thể hiện lại.",
      "Đưa cuộc trò chuyện cũ từ ChatGPT, Claude hoặc Gemini vào ở mục **Nhập hội thoại**.",
    ],
  },
  {
    id: "sync",
    title: "Đồng bộ với máy tính Windows",
    open: { at: "sync", label: "Mở Đồng bộ" },
    steps: [
      "Cài Node.js 24 từ [nodejs.org](https://nodejs.org). Mỗi máy chỉ cài một lần, và chỉ cài trên máy của riêng bạn.",
      "Vào **Đồng bộ**, bấm **Tải Hub Windows**. Đã có máy khác thì bấm **Thêm máy** trước.",
      "Giải nén vào một thư mục cố định, ví dụ D:\\Hub, rồi mở Finora-Windows.cmd trong đó.",
      "Bấm **Chọn thư mục**, chọn một thư mục trống, rồi bấm **Đồng bộ**.",
      "Trang web mở ra. Kiểm tra đúng tên máy, rồi bấm **Cho phép**.",
    ],
    tips: [
      "Dùng hằng ngày: chép tệp vào thư mục con mang tên dự án và đợi khoảng 10 giây. Thư mục con mới sẽ thành dự án mới.",
      "Tệp nằm ngoài các thư mục con không được đồng bộ.",
      "Xóa một tệp thì các máy khác cũng xóa theo. Hub giữ một bản trên máy trước khi xóa.",
      "Hub Windows tự cập nhật khi trang có bản mới. Ngày của bản đang dùng nằm cuối trang Hub Windows.",
    ],
  },
  {
    id: "desk",
    title: "Dùng AI ngay trên PC và laptop",
    steps: [
      "Mở Hub Windows trên máy đó, bấm **Trò chuyện với AI trên máy này**.",
      "Vào **Cài đặt**, mục **Tài khoản AI**, đăng nhập AI như trên trang web. Mỗi máy đăng nhập một lần.",
      "Nhắn tin, duyệt và hoàn tác như trên trang web. AI chạy ngay trên máy, còn ghi nhớ, trò chuyện và tệp tự sang các máy khác.",
      "Muốn mở thẳng Codex, Claude Code hoặc Antigravity: bật **Cho AI mở trực tiếp đọc bộ nhớ chung**, rồi mở AI trong thư mục của dự án.",
      "Bật **Lưu hội thoại trên máy này** để những gì bạn nói với các AI đó cũng vào bộ nhớ chung.",
    ],
    tips: [
      "Thiếu chương trình AI trên máy thì cài ở **Công cụ AI trên máy**.",
      "Tài khoản đã có ở máy khác hiện sẵn tên trong mục **Chưa đăng nhập trên máy này**. Bấm **Đăng nhập** một lần là dùng được.",
      "Có nhiều tài khoản Codex thì bấm **Kết nối tài khoản** cho từng cái. Trước mỗi lần, đổi sang tài khoản đó trên chatgpt.com.",
      "Tài khoản Antigravity đầu tiên dùng luôn tài khoản Google đang đăng nhập trong Antigravity trên máy. Từ tài khoản thứ hai, bấm **Kết nối tài khoản** rồi chọn đúng tài khoản trên trang Google.",
      "Tắt máy giữa lượt thì lượt đó dừng. Việc cần chạy lâu thì đổi **Nơi AI làm việc** sang VPS.",
      "Hoàn tác một lần sửa tệp ở đúng máy đã chạy lượt đó.",
      "AI trên máy chạy bằng quyền Windows của bạn. Chỉ dùng trên máy của riêng bạn.",
    ],
  },
  {
    id: "choose",
    title: "Khi đồng bộ cần bạn quyết định",
    open: { at: "sync", label: "Mở Đồng bộ" },
    tips: [
      "Một tệp bị sửa ở cả hai nơi: mở Hub Windows trên máy đó, bấm **Xem và chọn**, so hai bản rồi chọn **Dùng bản trên máy này** hoặc **Dùng bản trên VPS**.",
      "Xóa hoặc đổi hơn 25 tệp cùng lúc: Hub dừng lại và hỏi. Bấm **Lấy lại bản từ VPS** nếu bạn không cố ý.",
      "Mất thư mục của một dự án: bấm **Tạo lại và lấy tệp về**.",
      "Muốn lấy lại bản cũ: ở máy đó, bấm dấu ba chấm của dự án, chọn **Bản đã lưu** rồi bấm **Khôi phục**.",
      "Mất mạng: cứ làm tiếp, Hub đồng bộ khi có mạng lại.",
    ],
  },
  {
    id: "memory",
    title: "Để các AI ghi nhớ",
    steps: [
      "Bấm **Mở Ghi nhớ** ở góc trên bên phải, rồi bấm **Thêm ghi nhớ**.",
      "Viết điều mọi AI trong dự án cần biết, ví dụ quy định của công ty, rồi bấm **Lưu**.",
      "Bật **Luôn áp dụng** nếu mọi tin nhắn đều cần điều này.",
    ],
    tips: [
      "Cách nhanh hơn: nhắn “Hãy nhớ giao hàng miễn phí từ 500 nghìn”.",
      "Giữ lại một câu trả lời: bấm hình dấu trang dưới câu đó.",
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
      "Liên kết hết hạn thì bấm **Mời lại**, gửi nhầm thì bấm **Hủy lời mời**.",
      "**Khóa** đăng xuất một người và dừng AI của họ, nhưng giữ dữ liệu. **Mở khóa** cho họ dùng lại.",
    ],
  },
];
