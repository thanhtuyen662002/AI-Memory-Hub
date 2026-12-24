// Which files may go into a project, told before anything is sent. The VPS has the
// same rules for names (server/files.mjs), and tests/settings.test.mjs compares both.
// Only the VPS looks for keys and passwords inside a file.
export const most = 600,
  large = 400000,
  cap = 3000000;
const made = /^(?:node_modules|dist|build|target|out|coverage|vendor|bin|obj|__pycache__)$/i;
const device = /^(?:aux|prn|con|nul|(?:lpt|com)[0-9])(?:\.|$)/i;
const store = /^(?:secret|credential)s?$/i;
const vault =
  /^\.?(?:id_(?:rsa|dsa|ecdsa|ed25519)|auth|key|credentials?|secrets?|passwords?|access|tokens?|service[-_]?account)(?:[-_.]|$)/i;
const code =
  /\.(?:[cm]?[jt]sx?|css|scss|sass|less|html?|vue|svelte|astro|py|go|rs|php|java|cs|cpp|c|h|hpp|kt|dart|rb|swift|lua|r)$/i;
const readable =
  /(\.(tsx?|jsx?|mjs|cjs|css|scss|sass|less|html?|mdx?|txt|json|vue|svelte|py|go|rs|php|java|cs|cpp|c|h|hpp|kt|dart|sql|graphql|rb|sh|ps1|toml|ya?ml|xml|swift|lua|r|gradle|ino|prisma|astro|lock|svg|sln|csproj)|(?:^|\/)(?:go\.(?:mod|sum)|Dockerfile(?:\.[^/]+)?|Makefile))$/i;

const hidden = (name: string, file: boolean) =>
  name.startsWith(".") && !(file && readable.test(name) && !/^\.(?:env|mcp)(?:[-_.]|$)/i.test(name));
function nameIssue(name: string, file: boolean) {
  if (!name || name.length > 150 || device.test(name) || /[ .]$|^\s|[<>:"\\|?*\x00-\x1f~]/.test(name))
    return "Tên không dùng được trên Windows";
  if (hidden(name, file)) return "Tệp hoặc thư mục ẩn";
  if (made.test(name)) return "Thư mục tạo tự động";
  if (store.test(name) || (file && vault.test(name) && !code.test(name)))
    return "Tên thường dùng cho nơi cất khóa";
  return "";
}
const foreign = "Không phải tệp mã hoặc văn bản",
  shut = "Máy không mở được thư mục này";
// `at` is the file, or the folder that keeps everything inside it out.
export function pathIssue(path: string): { at: string; why: string } | null {
  const parts = path.split("/");
  for (const [i, name] of parts.entries()) {
    const file = i === parts.length - 1,
      why = nameIssue(name, file);
    if (why) return { at: parts.slice(0, i + 1).join("/") + (file ? "" : "/"), why };
  }
  const why =
    path.length > 240 || parts.length > 16
      ? "Đường dẫn quá dài"
      : readable.test(path)
        ? ""
        : foreign;
  return why ? { at: path, why } : null;
}

// `file` is missing for a folder that stays out as a whole.
// `closed` is a folder that this computer does not open.
export type Pick = { path: string; file?: File; closed?: boolean };
export type Left = { path: string; why: string };
export type Text = { path: string; text: string };

// Sorts what was chosen. A folder that stays out is named once, not file by file.
export async function sort(picks: Pick[]) {
  const left = new Map<string, Left>(),
    seen = new Set<string>(),
    files: Text[] = [];
  const leave = (path: string, why: string) => void left.set(path, { path, why });
  let bytes = 0;
  for (const { path, file, closed } of picks) {
    const issue = closed ? { at: path, why: shut } : pathIssue(path);
    if (issue) leave(issue.at, issue.why);
    else if (!file) leave(path, "Máy không mở được tệp này");
    else if (seen.has(path.toLowerCase())) leave(path, "Trùng tên với tệp khác, chỉ khác chữ hoa");
    else if (file.size > large) leave(path, "Lớn hơn 400 KB");
    else if (files.length >= most) leave(path, "Quá 600 tệp cho một dự án");
    else if (bytes + file.size > cap) leave(path, "Quá 3 MB cho một dự án");
    else {
      const text = await read(file).catch(() => undefined);
      if (typeof text !== "string") {
        leave(path, text === null ? "Không phải văn bản UTF-8" : "Máy không mở được tệp này");
        continue;
      }
      bytes += file.size;
      seen.add(path.toLowerCase());
      files.push({ path, text });
    }
  }
  // A picture or a folder like node_modules surprises nobody, so problems come first.
  const usual = (l: Left) => (l.why === shut ? 0 : l.path.endsWith("/") ? 2 : Number(l.why === foreign));
  return { files, left: [...left.values()].sort((a, b) => usual(a) - usual(b)) };
}
async function read(file: Blob) {
  const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await file.arrayBuffer());
  return text.includes("\u0000") || text.includes("\uFFFD") ? null : text;
}
// What the upload changes. The project keeps its own spelling of a name.
export type Known = { path: string; bytes: number; hash: string };
export async function compare(files: Text[], known: Known[], hash: (text: string) => Promise<string>) {
  const have = new Map(known.map((f) => [f.path.toLowerCase(), f]));
  const fresh: Text[] = [],
    changed: Text[] = [];
  let same = 0;
  for (const f of files) {
    const old = have.get(f.path.toLowerCase());
    if (!old) fresh.push(f);
    else if (old.hash === (await hash(f.text))) same++;
    else changed.push({ ...f, path: old.path });
  }
  return { fresh, changed, same };
}
// The VPS names the first file it refuses, and the reason.
export function refused(message: string, files: Text[]): Left | undefined {
  const start = (f: Text) => "Không nhận tệp " + f.path + ". ";
  const f = files.find((f) => message.startsWith(start(f)));
  return f && { path: f.path, why: message.slice(start(f).length).replace(/\.$/, "") };
}

export type Branch = { name: string; path: string; dirs: Branch[]; files: Known[] };
export function tree(files: Known[]) {
  const root: Branch = { name: "", path: "", dirs: [], files: [] };
  for (const f of files) {
    let here = root;
    for (const name of f.path.split("/").slice(0, -1)) {
      const path = here.path + name + "/";
      let next = here.dirs.find((d) => d.path === path);
      if (!next) here.dirs.push((next = { name, path, dirs: [], files: [] }));
      here = next;
    }
    here.files.push(f);
  }
  const order = new Intl.Collator("vi", { numeric: true }).compare;
  const tidy = (b: Branch) => {
    b.dirs.sort((x, y) => order(x.name, y.name)).forEach(tidy);
    b.files.sort((x, y) => order(x.path, y.path));
  };
  tidy(root);
  return root;
}
