// Who has to wait in one message to several AIs. "@Mây viết, rồi @Bơ phản
// biện": Bơ has nothing to look at before Mây is done. Whoever has a task of its
// own starts at once: "@Mây tìm lỗi trang chủ, @Bơ kiểm tra trang thanh toán".
// When it is not clear, Bơ waits: that costs time, but a check of nothing costs
// the answer.
const word = (list) => "(?<!\\p{L})(?:" + list + ")(?!\\p{L})";
const polite = "(?:" + word("hãy|giúp|giùm|hộ|mình|tôi|nhờ|thì|sẽ|và|lại|kỹ|kĩ|với|nhé|nha|ạ|đi|cho|về|luôn|ngay|thử|cũng|(?:sang|ra) tiếng \\p{L}+") + "[ ,]*)*";
const opens = (verbs, end = "") => RegExp("^" + polite + word(verbs) + "[ ,:]*" + polite + end, "iu");
const verbs = "phản biện|review|kiểm tra|đánh giá|soát|rà soát|góp ý|nhận xét", checks = opens(verbs), looks = opens(verbs + "|tìm lỗi");
// Says what to do, but not with what: "đọc lại và chỉnh sửa", "xếp theo mức độ".
const bare = RegExp("^" + polite + "((?:" + word(verbs + "|tìm lỗi|xem|đọc|dịch|sửa|chỉnh sửa|viết lại|làm lại|hoàn thiện|tổng hợp|tóm tắt|rút gọn|gộp|lọc|xếp|sắp xếp|phân loại|duyệt|chấm|chọn|chốt|test|chạy thử|kiểm thử") + "[ ,:]*" + polite + ")+)(?:" + word("theo") + " [^,.;!?]*)?[ .!?;)]*$", "iu");
// Right before the name of the next one.
const then = /(?:rồi|sau đó|tiếp theo|tiếp đó|xong|(?<!(?:ngày|tuần|tháng|quý|năm|hôm|kỳ|lần|phần|bản|trang|mặt|phía) )trước|cuối cùng|bước \d+|→|[-=]>)(?:\s+(?:thì|để|cho|nhờ|gọi|đến|tới|là|đưa|gửi|chuyển|giao|hỏi|cùng|với))*[\s,:-]*$/i;
const beside = /(?:đồng thời|song song|cùng lúc|trong khi|trong lúc)(?:\s+(?:đó|thì|để|cho|nhờ))*[\s,:-]*$/i;
// What the one before makes: "viết kiểm thử cho mã đó", "tìm địa chỉ từng nơi". But not "sau đó báo mình".
const made = RegExp("(?<!(?:sau|trong|do|khi|lúc|theo) )" + word("đó|ấy|nó") + "|" + word("kết quả (?:trên|vừa|của)|từng|đi kèm|tương ứng"), "iu");
// Goes on from there: "viết lại", "nêu thêm", "một câu khác". But not "phần còn lại".
const again = RegExp("(?<!còn )" + word("lại|tiếp|thêm|khác"), "iu");
// A task of its own: to look for something, or to make something while the other one writes.
const seeks = opens("tìm|tra|nghiên cứu|khảo sát|thu thập|lo|phụ trách"), makes = opens("viết|soạn|thiết kế|lập|lên"), writes = opens("viết|soạn|sửa");
// But this belongs to the work of the other one, and from a plan something else is made.
const belongs = opens("(?:viết|soạn|lập) (?:bài |unit |phần )*(?:test|kiểm thử|chú thích|tiêu đề|kết luận|tóm tắt|đáp án|lời giải|câu trả lời|hướng dẫn|tài liệu|bản|biểu đồ)" +
  "|tìm (?:ra |các |những )*(?:lỗi|bug|chỗ|điểm|lỗ hổng|sai sót|mâu thuẫn|rủi ro|cách)");
const plan = RegExp(word("dàn ý|dàn bài|đề cương|kế hoạch|ý tưởng|số liệu|thực đơn|danh sách"), "iu");
const theirs = RegExp(word("kết quả|mức độ|nghiêm trọng|ảnh hưởng|vừa|đó|này|ấy|nó"), "iu");
const idle = new Set(["và", "với", "cùng", "rồi", "hãy", "nhờ", "hoặc", "hay", "lẫn", "cả"]);
// A page stands for itself. A part may belong to what the others make, so it
// needs the same word on their side: "phần 2" beside "phần 1".
const place = RegExp(word("(trang|màn hình|tệp|file|thư mục)|(phần|mục|chương|đoạn|bài|hàm|nút|bảng|câu)") + " ([\\p{L}\\p{N}]+)(?: ([\\p{L}\\p{N}]+))?", "giu");
const path = /(?:(?:tệp|file)\s+)?([\w-]+(?:\/[\w.-]+)+|[\w-]+\.[a-z]\w{1,4}(?!\w))/gi;
// Behind such a word these are no name.
const nameless = new Set(("của đó này ấy kia trên dưới vừa mới có đã đang sẽ bị được chạy đúng sai ổn hay tốt khi sau trước nếu để theo bằng trong xem với cho không " +
  "chưa còn rồi xong là thì mà và hoặc nào trùng thừa thiếu dài khó yếu viết làm dịch soạn sửa đọc tìm lỗi thật ngắn nhanh giúp nhé nha mình tôi lại kỹ kĩ cẩn chi toàn web chính trọng nhã trí").split(" "));

const words = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const manners = RegExp("^" + polite, "iu"), verb = (text) => words(text.replace(manners, ""))[0];
const key = (tag) => tag.normalize("NFC").toLowerCase();
// The page writes a name with its icon: "@Mây ☁️ viết".
const start = (text) => text.replace(/^[^\p{L}\p{N}]+/u, "");

// Does a check look at something the others do not work on? `before` is what the
// message says before the first name. It may be about the thing they share.
function apart(own, work, before) {
  // A long text is never that clear, and comparing it takes long.
  if (own.length + work.length + before.length > 4000) return false;
  const [mine, other, shared] = [own, work, before].map((t) => " " + words(t.replace(path, (_, p) => " tệp " + p.split("/").at(-1).split(".")[0])).join(" ") + " ");
  const meets = (names, text) => names.some((w) => w && !nameless.has(w) && text.includes(" " + w + " "));
  const things = [...mine.matchAll(place)].map(([, page, part, ...names]) => ({ page, noun: page || part, names }));
  return words(other).filter((w) => !nameless.has(w)).length > 1 && !things.some((x) => meets(x.names, other)) &&
    things.some((x) => !nameless.has(x.names[0]) && (other.includes(" " + x.noun + " ") || (x.page && !meets(x.names, shared))));
}

export function comesLater(text, first, member) {
  text = text.normalize("NFC");
  const names = [...text.matchAll(/@([\p{L}\p{M}\p{N}_]+)/gu)], is = (x) => (m) => key(m[1]) === key(x.tag);
  const a = names.find(is(first)), b = names.find(is(member));
  if (!a || !b || b.index < a.index) return false;
  const before = text.slice(0, a.index), work = start(text.slice(a.index + a[0].length, b.index));
  if (words(work.replace(/@\S+/g, " ")).every((w) => idle.has(w))) return false;
  const until = text.slice(0, names.find((m) => m.index > b.index && !is(first)(m))?.index);
  // The first sentence of a part says what it is about.
  const own = start(until.slice(b.index + b[0].length)).split(/@|[.!?](?=\s|$)|(?<![:,])\n(?!\s*[-*•])/, 1)[0].replace(/\s+/g, " ");
  // Everybody does the same: "dịch sang tiếng Anh" and "dịch sang tiếng Nhật", or "còn Bơ thì sao".
  const more = again.test(own), alike = beside.test(before) || (!more && [verb(work), "sao", "nữa", "vậy", "thế"].includes(verb(own)));
  if (then.test(work) || (bare.test(own) && !alike) || made.test(own) || [...until.matchAll(/(?:của|khi|đợi|chờ|nếu|sau|theo|khác|giống)\s+(?=@?([\p{L}\p{M}\p{N}_]+))/giu)].some(is(first))) return true;
  if (!words(own).length || beside.test(work) || /\s(?:cùng|với)\s*$/i.test(work)) return false;
  if (checks.test(own)) {
    const rest = own.replace(checks, "");
    if (theirs.test(rest)) return true;
    return /^phản biện/i.test(own) ? !checks.test(work) : !looks.test(work) && !apart(rest, work, before);
  }
  if (belongs.test(own) ? !belongs.test(work) : makes.test(own) && plan.test(work) && !(alike && plan.test(own))) return true;
  const free = !more && (seeks.test(own) || (makes.test(own) && writes.test(work)));
  return !alike && !free && !apart(own, work, before);
}
