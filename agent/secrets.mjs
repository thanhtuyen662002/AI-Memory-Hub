// Finds real keys and passwords, in the chat (`clean`) and in project files
// (server/files.mjs). Code and sentences about passwords have to pass: a file
// with a finding is held back from the AIs as a whole.

// Forms that only real keys have.
const keys = [
  /-----BEGIN [^-\n]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [^-\n]*PRIVATE KEY(?: BLOCK)?-----|$)/,
  /\bat-(?=[\w.~+\/=-]{0,80}[A-Z\d])[\w.~+\/=-]{16,}/,
  /\beyJ[\w-]{1,600}\.[\w-]{1,8000}\.[\w-]+/,
  /\bsk-(?=[\w-]{0,80}[A-Z\d])[\w-]{14,}/,
  /\b(?:gh[pousr]_|github_pat_|glpat-|sb_secret_|shp(?:at|ca|pa|ss)_|hvs\.|figd_|dckr_pat_)[\w-]{20,}/,
  /\bAIza[\w-]{30,}/,
  /\bA[KS]IA[A-Z\d]{16}\b/,
  /\bxox[abprs]-[\w-]{10,}/,
  /\b[sr]k_live_\w{16,}/,
  /\b(?:npm_|hf_|gsk_|ntn_|lin_api_|whsec_|GOCSPX-|pplx-|xai-|xapp-|ya29\.|SG\.)(?=[\w.-]{0,80}\d)(?=[\w.-]{0,80}[A-Z])[\w.-]{20,}/,
  /\b(?:dop_v1_|sbp_)[a-f\d]{40,}/,
  /\bAGE-SECRET-KEY-1[A-Z\d]{20,}/,
  /\bPuTTY-User-Key-File-\d[\s\S]*/,
  /\b\d{8,10}:AA[\w-]{32,}/,
  // A Discord bot, and the addresses that write into a channel.
  /\b[MNO][\w-]{23,27}\.[\w-]{6}\.[\w-]{27,}/,
  /(?<=discord(?:app)?\.com\/api\/webhooks\/\d{5,30}\/)[\w-]{20,}/,
  /(?<=hooks\.slack\.com\/services\/)[\w\/]{20,}/,
  /(?<=\b[Bb]earer\s{1,4})(?=[\w.~+\/=-]{0,80}\d)[\w.~+\/=-]{8,}/,
  // The third text when a PHP program opens its database.
  /(?<=\b(?:mysqli_connect|mysqli|PDO)\s?\((?:\s{0,20}(?:"[^"\n]{0,200}"|'[^'\n]{0,200}'|\$\w{1,60})\s{0,20},){2}\s{0,20}["'])[^"'\n]{5,}(?=["'])/,
  // The user and password in an address, unless they are filled in later.
  /(?<=\b[a-z][a-z\d+.-]{0,30}:\/\/)([^\s:@\/'"`$<{]{0,200}):(?!(?:\1|[Pp]ass(?:word)?|PASS(?:WORD)?|\$?\{+[^{}@]*\}+|\$\([^@]*|\$(?:[a-z_]+|[A-Z\d_]+)|<[^<>@]*>)@(?![^\s\/'"`@]{0,500}@))[^\s\/'"`]{1,500}(?=@)/,
];
const forms = new RegExp(keys.map((r) => r.source).join("|"), "g");

// A telling name, a sign and the value.
const named = new RegExp(
  "(" + [
    // Made up by a person.
    "(?:passw(?:or)?d|pass|m[ậa]t[\\s_-]?kh[ẩa]u)(?:[_-]?(?:admin|root|user|prod|dev|test|db|new|old|\\d))?", "passphrase", "pwd", "mk",
    // "Mật khẩu wifi là …"
    "m[ậa]t kh[ẩa]u(?:\\s[^\\s:=,;\"'`]{1,15}){1,3}?",
    // SQL
    "(?:identified by|with password)(?=\\s{1,20}[\"'])",
    // Given out by a machine.
    "secret", "(?:api|access|account|private|session|jwt|encryption)[_-]?key", "token", "cookie", "authorization",
  ].join("|") + ")" +
    "(?:[\"']?\\s{0,20}(?:" + [
    "(:=|=>|[:=](?!=)|l[àa]\\s|is\\s)",
    // A comparison and SQL have the value in quotes.
    "={2,3}(?=\\s{0,20}[\"'`])", "(?<=by|with password)",
  ].join("|") + ")" +
    // A list has both in quotes: 'DB_PASSWORD', '…'
    "|[\"']\\s{0,20},(?=\\s{0,20}[\"'`]))\\s{0,20}(?:Basic\\s+)?" +
    // Without quotes the value ends at a space or a comma.
    "(?:([\"'`])([^\"'`\\n]{5,})\\3|([a-z]{4}(?: [a-z]{4}){3}(?=[\"'`]?\\s*(?:\\n|$))|[^\\s,;\"'`]{5,}))",
  "dgi",
);
const byPerson = /^(?:pass|pwd|mk|identified|with|m[ậa]t|secret$)/i;
// Google writes a password for programs as four times four letters. In a file
// they often stand without the spaces.
const fourFour = /^[a-z]{4}(?: [a-z]{4}){3}$/, sixteen = /^[a-z]{16}$/;

// Program code: a variable, a property, a call, a pattern. After ( and [ stand
// no signs that belong to a password.
const program =
  /^(?:[!([{]*(?:\.{3})?(?:(?:\$\w+|[a-z_$][\w$]*(?:(?:\?\.|[.-])[\w$]+)+)[)\]}]*$|[a-z_$][\w$]*(?:\??\.[\w$]+)*(?:[([{](?!.*(?:[)\]}]\w|[@#%^*~?!]))|<[a-z][^<>]*>))|\/[\^(\[\\.])/i;
const constant = /^[A-Z][A-Z\d]*(?:_[A-Z\d]+)+$/;
const telling = /pass|pwd|khau|secret|token|key|value|input|field|hash|env|base/i;
// "password2" is a name in a program, "lan2026" is a password.
const field = (word) => !/\d/.test(word) || constant.test(word) || (telling.test(word) && !/\d\D+\d|\d{3}/.test(word));
// "oauth2Client" is a name in a program, "k3Vq9xTz" comes out of a machine.
const plain = (word) => !/\d/.test(word) || constant.test(word) || word.length < 8 || (word.length < 20 && !/\d\D+\d/.test(word));
function isCode(value, quoted, person) {
  // TypeScript: process.env.DB_PASSWORD!, form.password!.trim()
  if (!quoted && /(?:^|\.)env\.[\w$]+!$|\.[\w$]*(?:pass|pwd|secret|token|key|value)[\w$]*!?(?:\.trim\(\))?$|^password!$/i.test(value)) value = value.replace(/(?<=[\w$])!(?=\.|$)/g, "");
  if (!quoted && /^[a-z_$][\w$]*[)\]}]*$/i.test(value) && telling.test(value)) return field(value.replace(/[)\]}]+$/, ""));
  // The field of something: user1.password
  if (!quoted && /^[a-z_$][\w$]*(?:\??\.[a-z_$][\w$]*){0,8}\??\.(?:password|secret|token)$/i.test(value)) return true;
  if (!program.test(value)) return false;
  // A function and what it belongs to may have any number in their names:
  // md5(…), utf8Decoder.decode(…). A number alone is an argument, a year is not.
  const call = !quoted && /[([{]/.test(value), rest = value.replace(/[\w$]+(?=(?:\??\.[\w$]+){0,8}\()/g, "").split(/[^\w$]+/);
  return rest.every((w) => (call && /^\d+$/.test(w) && !/^(?:19[5-9]|20[0-3])\d$/.test(w)) || (quoted || person ? field : plain)(w));
}
function isSentence(value) {
  if (/[\u3040-\u9fff]/.test(value)) return true;
  const words = value.trim().split(/\s+/);
  // "Mật khẩu là đúng!"
  if (words.length < 2) return /^\p{L}+[!?.…]+$/u.test(value) && /[^\x00-\x7f]/.test(value.replace(/…/g, ""));
  if (fourFour.test(value)) return false;
  return /[^\x00-\x7f]/.test(value) || !/\d/.test(value) || (words.length > 3 && words.every((w) => /^\W*(?:[a-z][a-z'-]*|\d{1,3})\W*$/i.test(w)));
}
const bare = (s) => s.replace(/[\s_-]/g, "").toLowerCase();
const harmless = (name, value, quoted, before, setting) =>
  isSentence(value) || (!/^mật/i.test(name) && (!setting || value.startsWith("$")) && isCode(value, quoted, byPerson.test(name))) ||
  bare(name) === bare(value) || /(?<![a-z])(?:sample|example|placeholder|dummy|your)(?![a-z])/i.test(value) ||
  // A place to fill in, the name of a setting.
  /^(?:[$%#]\{[^}]*\}.*|\{\{.*\}\}|<.*>|[A-Z]+(?:_[A-Z]+)*_(?:KEY|SECRET|TOKEN|PASSWORD))$/.test(value) ||
  // A day, a version, the rules of a form.
  /^(?:\d{4}-\d\d-\d\d|(?:[\^~]|[<>]=?\s?)\d+\.\d|v?\d+\.\d+\.\d+(?:-[\w.]+)?$|(?:required|nullable|sometimes|string|min:\d+|max:\d+)(?:\||$))/.test(value) ||
  // One of two texts: password ? "…" : "…"
  /\s\?\s*["'`][^"'`\n]{0,80}$/.test(before) ||
  // PWD is also the folder one is in.
  (/^pwd$/i.test(name) && /^(?:[\/~.\\]|[a-z]:[\\\/])/i.test(value));

// Where a text holds a real key or password: [from, to] of each.
export function secretsIn(text) {
  const found = [...text.matchAll(forms)].map((m) => [m.index, m.index + m[0].length]);
  for (const m of text.matchAll(named)) {
    const [, name, sign, , inQuotes, open] = m, quoted = inQuotes !== undefined, person = byPerson.test(name);
    // The tag that ends behind a value does not belong to it.
    const all = inQuotes ?? open.replace(/<\/[a-z][\w-]*>.*$/i, "");
    if (all.length < 5) continue;
    const [from] = m.indices[quoted ? 4 : 5], before = text.slice(Math.max(0, m.index - 100), m.index), short = /^(?:pass|pwd|mk)$/i.test(name);
    // "smtpPass" and "DB_PASS" tell something, "compass" and a test that says PASS do not.
    if (short && (/[a-z]$/i.test(before) ? !/[a-z]$/.test(before) || !/^[A-Z]/.test(name) : name === "PASS" && !before.endsWith("_"))) continue;
    // 'DB_PASSWORD', '…' and '#password', '…' tell something, hash('password', '…') does not.
    if (/,\s*["'`]$/.test(text.slice(m.index, from)) && !/[_.#]$/.test(before) && !/^[A-Z_]+$/.test(name)) continue;
    // A password may hold any sign, but not the bracket of the remark it stands in.
    // A key without quotes ends at a bracket.
    const value = quoted ? all : !person ? /^[^()[\]{}<>|]*/.exec(all)[0] : /[([{]/.test(all) ? all : all.replace(/[)\]}]+$/, ""), digits = /\d/.test(value);
    // DB_PASSWORD=… stands in settings, where nothing is a variable.
    const setting = /^[A-Z_]+=/.test(m[0]);
    let real;
    if (fourFour.test(value) || (sixteen.test(value) && (quoted || setting) && !telling.test(value))) real = person;
    else if (!person) real = (quoted && value.length > 7 && /key/i.test(name)) || (value.length > 11 && /\d:?[a-z]/i.test(value));
    else if (setting && /[a-z][A-Z]/.test(value)) real = true;
    // Beside the name only, or a word that also belongs to tests: it has to look like a password.
    else if (short || !sign) real = digits && /[a-z]|^\d{6,}$/i.test(value);
    // Without quotes it may be a word or a variable.
    else real = (quoted && value.length > 7) || digits || /[!@#%^&*~]|[^$]\$/.test(value);
    if (real && !(!sign && field(value)) && !harmless(name, all, quoted, before, setting)) found.push([from, from + value.length]);
  }
  return found.sort((a, b) => a[0] - b[0]);
}
export function clean(text) {
  const s = String(text ?? "");
  let out = "", from = 0;
  for (const [at, end] of secretsIn(s)) {
    if (at >= from) out += s.slice(from, at) + "[đã ẩn]";
    from = Math.max(from, end);
  }
  return out + s.slice(from);
}
