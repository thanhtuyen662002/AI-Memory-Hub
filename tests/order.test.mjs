// Who starts at once and who waits, read from the owner's own sentence.
import test from "node:test";
import assert from "node:assert/strict";
import { comesLater } from "../server/order.mjs";

const mây = { tag: "Mây" }, bơ = { tag: "Bơ" };
// The page writes names with their icon, and some keyboards write accents apart.
const forms = (t) => [t, t.normalize("NFD"), t.replaceAll("@Mây", "@Mây ☁️").replaceAll("@Bơ", "@Bơ 🥑")];
const all = (list, want) => {
  for (const t of list.flatMap(forms)) assert.equal(comesLater(t, mây, bơ), want, t);
};

test("Who needs the work of the one before waits for it", () => {
  all([
    "@Mây viết bài giới thiệu, rồi @Bơ phản biện",
    "@Mây viết bài giới thiệu. Sau đó @Bơ dịch sang tiếng Anh",
    "@Mây lập kế hoạch xong thì @Bơ góp ý",
    "@Mây sửa xong báo @Bơ kiểm tra",
    "Nhờ @Mây viết hàm tính thuế và @Bơ review",
    "Bước 1: @Mây thu thập số liệu. Bước 2: @Bơ phân tích",
    // Says what to do, but not with what.
    "@Mây tóm tắt tài liệu, @Bơ đọc lại và chỉnh sửa",
    "@Mây viết code, @Bơ chạy thử",
    "@Mây tìm 5 tên miền, @Bơ chọn",
    "@Mây tổng hợp phản hồi khách hàng, @Bơ phân loại",
    "@Mây lập danh sách việc, @Bơ sắp xếp theo độ ưu tiên",
    "@Mây viết đoạn mở bài, @Bơ viết lại cho hay hơn",
    "@Mây viết truy vấn, @Bơ tối ưu lại",
    // Points back.
    "@Mây viết mã, @Bơ viết kiểm thử cho mã đó",
    "@Mây viết truy vấn, @Bơ tối ưu nó",
    "@Mây lên dàn ý, @Bơ viết bài theo dàn ý đó",
    "1. @Mây nghiên cứu đối thủ\n2. @Bơ viết báo cáo từ kết quả đó",
  ], true);
});

test("Who has a task of their own starts at once", () => {
  all([
    "@Mây @Bơ mỗi người nêu một ý tưởng",
    "@Mây viết phần 1, @Bơ viết phần 2",
    "@Mây kiểm tra bảo mật, @Bơ kiểm tra tốc độ",
    "@Mây tìm giá của Shopee, @Bơ tìm giá của Lazada",
    "@Mây tính doanh thu tháng 11, @Bơ tính doanh thu tháng 12",
    "@Mây trả lời khách hàng A, đồng thời @Bơ trả lời khách hàng B",
    "@Mây viết bài blog, @Bơ kiểm tra tốc độ trang chủ",
    "@Mây viết nội dung, @Bơ thiết kế bố cục",
    // The same work for something else.
    "@Mây dịch sang tiếng Anh, @Bơ dịch sang tiếng Nhật",
    "Song song: @Mây dịch sang tiếng Anh, @Bơ dịch sang tiếng Nhật",
    "@Mây kiểm tra lại giá, @Bơ kiểm tra lại tồn kho",
    // What comes after both is for the owner.
    "@Mây viết hàm cộng, @Bơ viết hàm trừ, sau đó báo mình",
    "@Mây sửa menu, @Bơ sửa footer rồi gửi kết quả cho mình",
  ], false);
});

// What Mây does, and what is said to Bơ behind it.
const pairs = (list) => Object.entries(list).flatMap(([first, next]) => next.map((x) => "@Mây " + first + ", @Bơ " + x));

test("The words for work on what another one makes never run out, so whoever names no own task waits", () => {
  all([...pairs({
    "viết thư mời": ["kiểm tra xem đủ trang trọng chưa", "đổi giọng văn trang nhã hơn", "sửa", "sửa lại", "sửa lỗi chính tả", "sửa câu chữ", "sửa câu cho gọn", "sửa lại cho lịch sự hơn", "sửa xưng hô", "xem", "xem giúp có lỗi không", "xem lại xem có lỗi gì không",
      "đọc xem có ổn không", "đọc lại xem ổn chưa", "đọc rồi góp ý", "tìm lỗi chính tả", "bắt lỗi", "soi lỗi", "cho ý kiến", "cho nhận xét", "thấy sao?", "kiểm tra xem có đúng không",
      "chỉnh cho hay hơn", "chỉnh giọng văn", "biên tập", "trình bày cho đẹp", "làm cho mềm mại hơn", "đổi giọng thân thiện hơn", "đặt tiêu đề", "thêm ví dụ", "bổ sung thêm ví dụ", "canh cho vừa một trang",
      "rút gọn còn 50 chữ", "rút ngắn", "cắt còn một nửa", "tóm tắt thành 3 ý", "dịch tiếng Anh", "dịch qua tiếng Anh giúp mình", "dịch ra tiếng Anh và tiếng Nhật", "chuyển sang tiếng Anh", "viết bản tiếng Anh"],
    "lập kế hoạch khai trương": ["phê bình", "bắt bẻ", "tìm điểm yếu", "tìm lỗ hổng", "chỉ ra rủi ro", "nêu rủi ro", "xem có thực tế không", "cho lời khuyên", "chia việc", "ước tính thời gian", "viết bài đăng"],
    "viết hàm tính lương": ["viết test", "viết kiểm thử", "viết chú thích", "viết tài liệu cho hàm", "viết lại bằng Python", "tối ưu", "refactor", "check", "tìm bug", "thử với vài ví dụ", "làm cho chạy nhanh hơn"],
    "đề xuất 5 tên quán": ["chọn tên hay nhất", "chọn cái hay nhất", "so sánh", "chấm điểm", "xếp hạng", "giữ lại 3 tên", "bỏ tên trùng", "phân tích ưu nhược điểm", "đề xuất thêm 5 tên khác"],
    "soạn hợp đồng thuê nhà": ["tìm chỗ sai", "sửa điều khoản thanh toán", "xem điều khoản nào bất lợi cho mình", "đóng vai chủ nhà phản hồi"],
    "tìm số liệu doanh thu": ["vẽ biểu đồ", "lập biểu đồ", "viết báo cáo", "rút ra 3 điểm chính", "đối chiếu"],
    "sửa lỗi đăng nhập": ["thử lại", "test trên điện thoại", "review code", "xác nhận không hỏng gì"],
    "lên thực đơn cho tuần": ["tính tiền", "lập danh sách đi chợ"],
    "viết dàn ý": ["viết bài", "soạn trang chiếu"], "viết báo cáo quý": ["viết phần tóm tắt cho giám đốc"],
    "đặt câu hỏi": ["trả lời", "viết câu trả lời", "trả lời từng câu"],
    "kể một câu chuyện": ["kể tiếp", "viết tiếp"],
    "trả lời khách": ["trả lời nếu Mây sai"], "trả lời trước": ["trả lời sau"],
    "tìm lỗi trang chủ": ["sửa lỗi"], "thiết kế màn hình đăng nhập": ["viết code"], "viết bài văn 5 đoạn": ["xem đoạn nào yếu"], "lập danh sách nhà cung cấp": ["tìm số điện thoại của từng nơi"],
  }),
    "Nhờ @Mây viết bài giới thiệu quán, còn @Bơ thì sửa câu chữ giúp mình", "- @Mây: viết thư mời họp lớp\n- @Bơ: xem lại lỗi chính tả", "@Mây viết bài. Nhớ ghi giờ mở cửa. @Bơ: Sửa lỗi chính tả.",
    "@Mây viết phần giới thiệu, @Mochi viết phần giá, @Bơ ghép lại thành một bài", "@Mây viết bài rồi cùng @Bơ sửa lỗi chính tả",
    // May be something else, but the words alone do not tell.
    "@Mây viết thư mời, @Bơ dịch thực đơn sang tiếng Anh",
  ], true);
});

test("The same work for something else, or a thing of one's own, needs nobody", () => {
  all([...pairs({
    "viết thư mời": ["viết thư cảm ơn", "soạn thực đơn", "lập danh sách khách", "thiết kế phông nền", "tìm địa điểm", "tra giấy phép cần có", "lo phần quà", "sửa lỗi ở trang thanh toán", "chọn màu cho trang chủ",
      "dịch trang giới thiệu sang tiếng Anh", "xem tệp doanh-thu.csv tháng nào thấp nhất", "tóm tắt tệp bao-cao.txt"],
    "sửa lỗi đăng nhập": ["viết bài giới thiệu quán", "tìm hiểu cổng thanh toán", "sửa lỗi giỏ hàng"],
    "lập kế hoạch khai trương": ["tìm giá thuê mặt bằng", "lập kế hoạch nhân sự"],
    "lo phần chữ": ["lo phần hình"], "phụ trách giao diện": ["phụ trách dữ liệu"], "đóng vai người mua": ["đóng vai người bán"], "nêu lý do nên mua": ["nêu lý do không nên mua"],
    "xem doanh thu": ["xem chi phí"], "xem doanh thu tháng trước": ["xem doanh thu tháng này"], "xem lịch tuần này": ["xem lịch tuần sau"], "giúp mình xem chi phí": ["xem doanh thu"],
    "dịch phần đầu": ["dịch phần còn lại"], "viết phần trước": ["viết phần sau"], "tóm tắt chương 1": ["tóm tắt chương 2", "cũng vậy với chương 2"], "dịch chương 1": ["tóm tắt chương 2"],
    "tìm lỗi giao diện": ["tìm lỗi bảo mật"], "tìm lỗi trong hàm cộng": ["tìm lỗi trong hàm trừ"], "kiểm tra chính tả": ["kiểm tra số liệu trong báo cáo quý 3"], "rà trang chủ": ["rà trang giá"],
    "viết test cho hàm cộng": ["viết test cho hàm trừ"], "viết bản tiếng Việt": ["viết bản tiếng Anh"], "giải thích lãi kép": ["giải thích lạm phát"], "tính điểm lớp 5A": ["tính điểm lớp 5B"],
    "trả lời ngắn": ["trả lời dài"], "trả lời": ["trả lời", "cũng trả lời nhé"], "cho ý kiến": ["cũng cho ý kiến luôn", "nữa nhé"], "đọc src/a.ts": ["đọc src/b.ts rồi báo lỗi"], "sửa màu nút": ["sửa phông chữ"],
  }),
    "@Mây nghĩ gì về giá này? Còn @Bơ?", "@Mây nghĩ gì về giá này? Còn @Bơ thì sao?", "Cả @Mây lẫn @Bơ đều đọc báo cáo rồi nêu nhận xét", "@Mây hoặc @Bơ trả lời giúp mình", "@Mây và cả @Bơ xem giúp mình",
    "@Mây làm việc với @Bơ để viết bài giới thiệu", "@Mây viết bài cùng @Bơ", "@Mây sửa trang chủ, trong khi đó @Bơ sửa trang liên hệ", "- @Mây: đọc server/a.ts\n- @Bơ: đọc server/b.ts",
    "@Mây tìm quà, @Mochi tìm bánh, @Bơ tìm hoa", "@Mây viết thư mời, @Mochi thiết kế logo, @Bơ tìm địa điểm",
  ], false);
});

test("A long message is read in no time", () => {
  const from = performance.now();
  for (const t of ["đọc lại và ", "sửa, ", "giúp mình ", "kết quả ", "trang a ", "viết bài ", "tìm các ", "lại ", "sau ", " ,"]) comesLater("@Mây " + t.repeat(5000) + "@Bơ " + t.repeat(5000) + "x", mây, bơ);
  const took = performance.now() - from;
  assert(took < 2000, Math.round(took) + " ms");
});
