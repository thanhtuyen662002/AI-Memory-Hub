// "14:30", with the day when it is not today.
export function clock(at, now = Date.now()) {
  const say = (t, o) => new Date(t).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", ...o });
  const day = (t) => say(t, { day: "numeric", month: "numeric" });
  return say(at, { hour: "2-digit", minute: "2-digit" }) + (day(at) === day(now) ? "" : " ngày " + day(at));
}
// Finds text by its words: accents and filler words do not matter, and
// neighbours count extra ("đặt hàng" says more than "đặt" and "hàng").
// Every text is numbered once, so a question to thousands of messages takes
// milliseconds.
export const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/[^\p{L}\d]+/gu, " ")
    .trim();
// Long texts are searched, and understood by E5, in pieces that overlap a little.
const step = 620, size = 700;
export const piece = (text, i) => text.slice(i * step, i * step + size);
export function pieces(text) {
  const out = [piece(text, 0)];
  while (out.length * step + size - step < text.length) out.push(piece(text, out.length));
  return out;
}
const hash = (s) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h;
};
// Written with their accents, so "đang" is one of them and "đăng" is not.
const small = (
  "và là của có cho được không các những một này đó kia đây thì mà ở với như để khi đã sẽ đang rồi nhé ạ à nhỉ mình bạn " +
  "tôi anh em chị giúp hãy làm cái gì nào vì nên cần phải thêm cũng trong trên dưới theo về ra vào lại nữa chưa đi đến " +
  "từ bị hơn nhất rất quá thế vậy hay hoặc nếu do ai đâu ơi dạ vâng còn chỉ đều luôn tiếp ok oke the an of to in is are " +
  "and for on it this that with be as at by or"
).split(" ");
const filler = new Set(small.map(hash));
const loose = new Set(small.map((w) => hash(norm(w)) >>> 2));
// For every character: 1 a gap, 2 an accent on its own, otherwise its plain letter.
const plain = new Uint16Array(65536);
function letter(c) {
  const s = String.fromCharCode(c), p = norm(s);
  return (plain[c] = p ? p.charCodeAt(0) : /\p{M}/u.test(s) ? 2 : 1);
}
// One number for each word that matters, and in `places` where it stands.
function scan(text, places) {
  const list = [], s = text.toLowerCase() + " ";
  let word = 0, written = 0, length = 0, digit = false, from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i), p = plain[c] || letter(c);
    if (p === 2) continue;
    if (p > 2) {
      if (!length++) from = i;
      word = Math.imul(word ^ p, 16777619);
      written = Math.imul(written ^ c, 16777619);
      digit ||= p < 58;
      continue;
    }
    if ((length > 1 || digit) && !filler.has(written)) {
      list.push(word >>> 2);
      places?.push([from, i]);
    }
    word = written = length = 0;
    digit = false;
  }
  return list;
}
// Different words for one thing. The first word of each leads to the rest.
const kin = new Map();
[
  "đăng nhập|xác thực|login|access token|authentication",
  "sao lưu|backup|khôi phục|restore",
  "kiểm thử|kiểm tra|test|verification",
  "hội thoại|lịch sử|cuộc trò chuyện|chat",
  "bộ nhớ|ghi nhớ|kiến thức|memory",
  "đồng bộ|sync|mất mạng|ngoại tuyến",
  "sự cố|lỗi|bug|failure",
  "hình ảnh|ảnh nền|image",
  "dữ liệu|database|cơ sở dữ liệu",
  "phân quyền|permission|từ chối quyền",
  "bảo mật|bí mật|secret",
].forEach((group, i) => {
  for (const words of group.split("|").map((p) => scan(p)))
    kin.set(words[0], [...(kin.get(words[0]) || []), { words, group: -1 - i }]);
});
// How people ask about anything at all. A long question is full of these, and so
// is every long answer, whatever it is about.
const usual = new Map();
for (const words of (
  "đánh giá|nhận xét|ưu điểm|nhược điểm|hạn chế|điểm mạnh|điểm yếu|cải thiện|cải tiến|tối ưu|nâng cấp|mở rộng|phát triển|bổ sung|hiện tại|hiện có|" +
  "hiện nay|sắp tới|tiếp theo|tương lai|làm việc|công việc|thực hiện|hoạt động|sử dụng|khác nhau|với nhau|cùng nhau|trơn tru|ổn định|hiệu quả|" +
  "tốc độ|phản hồi|nhanh hơn|tốt hơn|đơn giản|kiểm tra|xem xét|phân tích|đề xuất|gợi ý|giải pháp|nguyên nhân|vấn đề|cụ thể|chi tiết|đầy đủ|rõ ràng|" +
  "chú ý|lưu ý|quan trọng|ưu tiên|kết quả|các bước|lần trước|lần sau|bao nhiêu|dự kiến|thời gian|có thể|không bị|tất cả|toàn bộ|mọi thứ|người dùng|" +
  "nhiều|giữa|sửa|trả lời|câu hỏi|kinh nghiệm|chất lượng"
).split("|").map((p) => scan(p)))
  usual.set(words[0], [...(usual.get(words[0]) || []), words]);
// The words of a question that say what it is about, by their place in `list`.
function subject(list) {
  const out = list.map(() => true);
  list.forEach((n, i) => {
    for (const words of usual.get(n) || []) if (words.every((w, j) => list[i + j] === w)) words.forEach((_, j) => (out[i + j] = false));
  });
  return out;
}
function numbers(text) {
  const list = scan(text), groups = new Set();
  for (let i = 0; i < list.length; i++)
    for (const { words, group } of kin.get(list[i]) || [])
      if (words.every((w, j) => list[i + j] === w)) groups.add(group);
  return [...list, ...groups];
}
const known = new WeakMap();
function numbered(row) {
  let v = known.get(row);
  if (!v) known.set(row, (v = pieces(row.text || "").map(numbers)));
  return v;
}
const most = 4000;
const pair = (a, b) => (a + 1) * most + b;
// A question ready to be looked up. `hint` is what a short one is about, for
// example the subject of its conversation. `about`: only what the question is about
// counts, not how it is asked.
export function ask(text, hint = "", about = false) {
  const terms = new Map(), weight = new Map(), side = new Set();
  for (const source of [text, hint]) {
    // Without accents filler words look like others, so they only count less.
    const bare = !/[^\x00-\x7f]/.test(source);
    const add = (k, value) => {
      if (weight.has(k)) return;
      weight.set(k, value);
      if (source === hint) side.add(k);
    };
    let last = -1;
    const list = numbers(source), says = about ? subject(list) : [];
    for (const [at, n] of list.entries()) {
      if (says[at] === false) {
        last = -1;
        continue;
      }
      if (!terms.has(n) && terms.size === most) break;
      if (!terms.has(n)) terms.set(n, terms.size);
      const i = terms.get(n);
      add(i, bare && loose.has(n) ? 0.2 : 1);
      if (last >= 0 && n >= 0) add(pair(last, i), 0.7);
      last = i;
    }
  }
  // Nothing else in it ("cải thiện tốc độ phản hồi"): then that is the subject.
  return about && !terms.size ? ask(text, hint) : { terms, weight, side };
}
// The rows that fit a question, best first. `held` is how much of the question
// the best piece of a row holds, from 0 to 1, and `hits` how many of its words and
// pairs. `dense` are the rows E5 finds close in meaning. They raise the score.
export function find(rows, { terms, weight, side }, dense = new Map()) {
  const found = [], times = new Map(), best = new Map();
  let total = 0;
  for (const row of rows)
    for (const [part, list] of numbered(row).entries()) {
      let hits, last = -1;
      total++;
      for (const n of list) {
        const i = terms.get(n) ?? -1;
        if (i >= 0) {
          hits ||= new Set();
          hits.add(i);
          if (last >= 0 && weight.has(pair(last, i))) hits.add(pair(last, i));
        }
        last = i;
      }
      if (!hits) continue;
      for (const k of hits) times.set(k, (times.get(k) || 0) + 1);
      found.push({ row, part, hits });
    }
  // Rare words say more than common ones. A long question is not expected to be
  // held as a whole.
  const worth = new Map([...weight].map(([k, v]) => [k, v * Math.log(1 + total / (1 + (times.get(k) || 0)))]));
  const sum = (list) => list.map((k) => worth.get(k)).sort((a, b) => b - a).slice(0, 20).reduce((n, v) => n + v, 0);
  const full = sum([...weight.keys()].filter((k) => !side.has(k))), more = sum([...side]);
  for (const { row, part, hits } of found) {
    let own = 0, about = 0, count = 0;
    for (const k of hits)
      if (side.has(k)) about += worth.get(k);
      else {
        own += worth.get(k);
        count++;
      }
    own = Math.min(1, own / (full || 1));
    about = Math.min(1, about / (more || 1));
    // The hint alone counts when the question itself says nothing ("làm tiếp đi").
    const v = full ? { score: own + about * 0.4, held: Math.max(own, about * 0.6), hits: count } : { score: about, held: about, hits: hits.size };
    if (!(best.get(row)?.score >= v.score)) best.set(row, { row, part, ...v });
  }
  if (dense.size)
    for (const row of rows) {
      const near = dense.get(row.id);
      if (!near) continue;
      const v = best.get(row) || { row, part: near.part, score: 0, held: 0, hits: 0 };
      best.set(row, { ...v, score: v.score + near.bonus / 10 });
    }
  return [...best.values()].sort((a, b) => b.score - a.score || (b.row.at || 0) - (a.row.at || 0));
}
// Looks for a text as it was typed. The index knows whole words, and not the small
// ones and signs: "cà ph", "An", "C++". A typed accent has to stand there, one that
// was left out does not. `fit` is 5 for the very same words, 4 with other accents,
// 3 for the start of a word and 2 inside of one.
const ways = new Map(), solid = "0-9A-Za-z\\u00c0-\\u1ef9", inWord = new RegExp("[" + solid + "]");
export function typed(text) {
  if (!ways.size)
    for (let c = 48; c < 0x1efa; c++) {
      const p = plain[c] || letter(c);
      if (p > 2) ways.set(p, (ways.get(p) || "") + String.fromCharCode(c));
    }
  const s = text.normalize("NFC").trim().replace(/[\s.,;:!?…]+$/, "").replace(/\s+/g, " ");
  const letters = (t) => t.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""), same = letters(s);
  const source = [...s].map((c, i, all) => {
    const low = c.toLowerCase(), forms = norm(c) === low && ways.get(low.charCodeAt(0));
    // Any signs may stand between two words. Beside a sign only a gap, and each way to
    // write a sign once: otherwise "| --- | ---" takes minutes in a text with a table.
    if (c === " ") return inWord.test(all[i - 1]) && inWord.test(all[i + 1]) ? "[^" + solid + "]+" : "\\s+";
    if (forms) return "[" + forms + "][\\u0300-\\u036f]*";
    return "(?:" + [...new Set([low, c.toUpperCase()].flatMap((f) => [f, f.normalize("NFD")]))].map((f) => f.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&")).join("|") + ")";
  });
  const find = new RegExp((same.length < 4 && inWord.test(s[0]) ? "(?<![" + solid + "])" : "") + source.join(""), "g");
  return (row) => {
    let best, m;
    for (find.lastIndex = 0; s && best?.fit !== 5 && (m = find.exec(row)); find.lastIndex = m.index + 1) {
      const to = m.index + m[0].length, at = (i) => inWord.test(row[i] || " ");
      const starts = !at(m.index - 1) || !at(m.index), ends = !at(to) || !at(to - 1);
      const fit = starts && ends ? (letters(m[0]) === same ? 5 : 4) : starts && same.length > 1 ? 3 : same.length > 3 ? 2 : 0;
      if (fit > (best?.fit || 0)) best = { fit, at: m.index };
    }
    return best;
  };
}
// Where in a piece most of a question stands together.
export function spot(text, { terms, weight }, part = 0, length = 160) {
  const places = [], list = scan(piece(text, part), places);
  let at = 0, top = 0;
  for (let i = 0; i < list.length; i++) {
    if (!terms.has(list[i])) continue;
    const seen = new Set();
    let sum = 0;
    for (let j = i; j < list.length && places[j][1] - places[i][0] < length - 40; j++) {
      const t = terms.get(list[j]);
      if (t === undefined || seen.has(t)) continue;
      seen.add(t);
      sum += weight.get(t);
    }
    if (sum > top) [top, at] = [sum, places[i][0]];
  }
  return at + part * step;
}
// About 160 characters around the place where a question is found.
export const around = (text, q, part) => cutAt(text, spot(text, q, part));
export function cutAt(text, at, length = 160) {
  // Start and end with a whole word.
  const from = at < 40 ? 0 : at - 30 + text.slice(at - 30, at).search(/\s/) + 1;
  const more = from + length < text.length;
  let cut = text.slice(from, from + length);
  if (more) cut = cut.replace(/\s+\S*$/, "");
  return (from ? "…" : "") + cut.replace(/(?<!\S)#+(?=\s)|[*`>|]+/g, "").replace(/\s+/g, " ").trim() + (more ? "…" : "");
}
// Nearly out of quota. Such an account does not lead by itself. Antigravity also
// tells what is left for Claude, which the Hub does not use there.
// Desktop and server must agree on the account before starting the first turn.
export const exhausted = p => (p.blockedUntil || p.blocked) > Date.now();
export const spentSubscription = (pool, unavailable = exhausted) =>
  pool.find(p => p.method === "subscription" && unavailable(p));

export function automaticLead(accounts, routes, last) {
  const free = accounts.filter(p => p.method !== "api");
  const saved = [routes.codex, ...Object.values(routes)].filter(Boolean);
  const byId = id => free.find(p => p.id === id);
  const picked = [byId(last), ...saved.map(r => byId(r.primary))].filter(Boolean);
  const order = [...picked, ...free.filter(p => !low(p)), ...free];
  const first = order.find(p => !exhausted(p));
  const spent = spentSubscription(free);
  const preferredSpent = order[0]?.method === "subscription" && exhausted(order[0]);
  if (preferredSpent || (spent && first?.method === "subscription" && first !== picked[0])) {
    const p = preferredSpent ? order[0] : spent;
    throw Object.assign(Error(p.name + " đã hết hạn mức. Hãy chọn tài khoản khác."), { kind:"quota", account:p.name });
  }
  const spare = first?.method === "subscription" ? undefined :
    saved.map(r => accounts.find(p => p.id === r.backup && !exhausted(p))).find(Boolean);
  return {first, spare};
}

export const low = (p) => (p.limits || []).some((l) => !l.extra && !/^Claude/.test(l.name) && Number.isFinite(l.remaining) && l.remaining <= 20 && !(l.reset && l.reset <= Date.now()));
