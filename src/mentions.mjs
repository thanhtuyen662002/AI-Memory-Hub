export const handles = {
  claudecode: "Claude",
  codex: "Codex",
  antigravity: "Antigravity",
  gemini: "Gemini",
  test: "Test",
};
const aliases = {
  claude: "claudecode",
  claudecode: "claudecode",
  codex: "codex",
  antigravity: "antigravity",
  agy: "antigravity",
  gemini: "gemini",
  test: "test",
};
// A tag inside a sentence often addresses another participant, without
// introducing a separate assignment. Explicit review steps stay separate.
function sharedQuestion(steps) {
  const parts = steps.map(s=>s.part.normalize("NFC").toLowerCase().trim());
  const tail = parts.at(-1).replace(/[.!?？…]+$/u,"").trim();
  if (parts.slice(0,-1).every(p=>/^(?:và|với|cùng|cùng với|&|\+)?$/u.test(p))) return true;
  if (steps.slice(1).some(s=>s.part && s.mode==="review")) return false;
  if (/^(?:(?:có )?(?:được |hay )?(?:không|chưa|ko|khum|k)|được chứ|thì sao|thế nào|nhỉ|à|chứ)(?: (?:ạ|nhỉ|vậy|nữa|không|bạn|nhé))*$/u.test(tail)) return true;
  return parts.slice(0,-1).some(p=>/(?:^|\s)(?:với|cùng|hỏi|gửi cho|nhắn cho|nói với|trao đổi với|chuyển lời cho|liên hệ|giao tiếp|thảo luận|trò chuyện)$/u.test(p));
}
const tagKey = tag => tag.normalize("NFC").toLowerCase().replace(/[\uFE0E\uFE0F]/gu,"");
// Keep each composed emoji (skin tone, ZWJ, flag, keycap) intact.
export const nameIcon = /(?:\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?)(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?)*|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3/gu;
export function decoratedTag(profile) {
  const icons=profile.name.match(nameIcon)?.join("") || "";
  return profile.tag+(icons?" "+icons:"");
}
export function scanTags(text, profiles) {
  const byTag=new Map(profiles.map(p=>[tagKey(p.tag),p]));
  // Honor old saved emoji aliases, but never override an exact match.
  for(const p of profiles) {
    if(!/\p{Extended_Pictographic}/u.test(p.name)) continue;
    const plain=tagKey(p.tag).replace(/_$/,"");
    for(const key of [plain,plain+"_"])
      if(!byTag.has(key) && !Object.hasOwn(aliases,key)) byTag.set(key,p);
  }
  let problem="";
  const found=[];
  for(const m of text.matchAll(/(?:^|[\s,;→])@([\p{L}\p{M}\p{N}_]+)(?=$|[\s:,.!?？;→-]|\p{Extended_Pictographic}|\p{Regional_Indicator})/gu)) {
    const key=tagKey(m[1]),profile=byTag.get(key);
    if(!profile && !Object.hasOwn(aliases,key)) {
      if(profiles.length || !text.slice(0,m.index).trim()) problem="Không tìm thấy @"+m[1]+". Gõ @ để chọn lại tài khoản.";
      continue;
    }
    if(profile?.enabled===false) problem="Tài khoản @"+m[1]+" đang tắt trong dự án này.";
    const start=m.index+m[0].indexOf("@");
    let end=m.index+m[0].length;
    const display=profile ? decoratedTag(profile) : m[1];
    const suffix=profile ? display.slice(profile.tag.length) : "";
    if(suffix && text.startsWith(suffix,end)) end+=suffix.length;
    else if(suffix && text.startsWith(suffix.trim(),end)) end+=suffix.trim().length;
    found.push({start,end,profile,display,tag:m[1],source:profile?.agent || aliases[key]});
  }
  return {found,problem};
}
/** @param {string} text @param {{tag:string,id:string,name:string,agent:string,enabled?:boolean}[]} profiles @param {string} exchange */
export function mentions(text, profiles = [], exchange = "auto") {
  let {found,problem}=scanTags(text,profiles);
  const steps = found.map((m, i) => {
    const {profile,source}=m;
    const part = text
      .slice(m.end,found[i+1]?.start ?? text.length)
      .replace(/^[\s:,→-]+|[\s,;→-]+$/g, "");
    return {
      source,
      profileId:profile?.id,
      alias:profile?.name,
      tag:profile?.tag || m.tag,
      part,
      mode:
        i &&
        (!part ||
          /^(?:hãy\s+)?(?:phản biện|review|kiểm tra|đánh giá|soát|rà soát)/i.test(
            part,
          ))
          ? "review"
          : "do",
    };
  });
  const participants = steps.length;
  const namedGroup = participants>=2 && participants<=4 && steps.every(s=>s.profileId);
  const canReturn = namedGroup && participants===2 && steps[0].profileId!==steps[1].profileId;
  const canTeam=namedGroup && new Set(steps.map(s=>s.profileId)).size===participants;
  const team=canTeam && exchange==="team";
  const roundTrip = canReturn && exchange==="roundtrip";
  const dialogue = participants>=2 && !steps.some(s=>s.source==="test") &&
    (exchange==="auto" ? sharedQuestion(steps) : namedGroup && (exchange==="dialogue" || roundTrip || team));
  if(exchange!=="auto" && !(namedGroup && ["tasks","dialogue"].includes(exchange)) && !roundTrip && !team)
    problem="Danh sách tài khoản đã đổi. Hãy chọn lại cách trao đổi.";
  const error =
    steps.length > 4
      ? "Mỗi lượt tối đa 4 bước."
      : steps.length &&
          !steps.some((s) => s.part) &&
          !text.slice(0, found[0].start).trim()
        ? "Hãy nhập nội dung sau tên AI."
        : "";
  if(dialogue) {
    for(const step of steps) {
      step.part="";
      step.mode="do";
    }
    if(roundTrip) steps.push({...steps[0]});
  }
  // Keep delegation for assignments, but don't pay for a planning turn
  // just to answer a question. Both the sender and executor use this parser.
  const single = steps.length === 1 && steps[0].source !== "test";
  const request = single
    ? (text.slice(0,found[0].start)+" "+text.slice(found[0].end)).trim().toLowerCase()
    : "";
  const delegate = /chia việc|chia nhỏ|phân công|phân chia|giao việc|điều phối|phối hợp|sub[ -]?agent|delegate|split the work/.test(request);
  const direct = single && !delegate && (
    !!steps[0].profileId ||
    /[?？]$/.test(request) ||
    /^(?:chào|xin chào|alo|hello|hi|ping|trả lời trực tiếp|chỉ (?:cần )?trả lời)(?:[\s,.!]|$)/u.test(request) ||
    /(?:không|chưa|được chứ|là gì|thế nào|ra sao)[.!]*$/u.test(request)
  );
  return {
    steps,
    dialogue, namedGroup, canReturn, roundTrip, canTeam, team,
    error:problem||error,
    direct,
    auto: single && !direct,
  };
}
