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

test("A long message is read in no time", () => {
  const from = performance.now();
  for (const t of ["đọc lại và ", "sửa, ", "giúp mình ", "kết quả ", "trang a ", " ,"]) comesLater("@Mây " + t.repeat(5000) + "@Bơ " + t.repeat(5000) + "x", mây, bơ);
  const took = performance.now() - from;
  assert(took < 2000, Math.round(took) + " ms");
});
