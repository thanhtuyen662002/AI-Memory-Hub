// What a game engine fills by itself. Elsewhere these are ordinary names: an
// ERP keeps its code in "Library" as well, so the engine has to lie beside it.
export const filled = names => names.some(n=>/\.uproject$/i.test(n)) ? /^(?:Intermediate|Saved)$/i
  : ["assets","projectsettings"].every(n=>names.some(x=>x.toLowerCase()===n)) ? /^(?:Library|Temp|Logs|UserSettings)$/i : undefined;
const made=/^(?:DerivedDataCache|node_modules|dist|build|target|out|coverage|vendor|__pycache__|\.venv|\.next|\.cache|bin|obj)$/i;
export const special=/^(?:\.gitignore|\.gitattributes|\.editorconfig|\.nvmrc|\.env\.example)$/i;
const reserved=/^(?:aux|prn|con|nul|conin\$|conout\$|(?:lpt|com)[0-9¹²³]) *(?:\.|$)/i;
export const privateName=/^\.?(?:id_(?:rsa|dsa|ecdsa|ed25519)|auth|key|credentials?|secrets?|passwords?|access|tokens?|service[-_]?account)(?:[-_.]|$)/i;
export const code=/\.(?:[cm]?[jt]sx?|css|scss|sass|less|html?|vue|svelte|astro|py|go|rs|php|java|cs|cpp|c|h|hpp|kt|dart|rb|swift|lua|r|vb|aspx|ascx|master|cshtml|vbhtml|razor|xaml|pas|gd|resx)$/i;
const docs=/\.(?:mdx?|txt|json|sql|graphql|sh|ps1|toml|ya?ml|xml|gradle|ino|prisma|lock|svg|vb|vbproj|aspx|cshtml|razor|xaml|resx|config|pas|dfm|rpt|bat|cmd|psm1|unity|prefab|gd|tscn|godot|shader|hlsl|glsl|uproject|csproj|sln|png|jpe?g|webp|gif|docx|xlsx|pptx|pdf|csv)$/i;
export function localIssue(path, directory=false) {
  if (!path || path.length>30000) return "Đường dẫn quá dài";
  const parts=path.split("/");
  for (const [i,n] of parts.entries()) {
    const file=!directory && i===parts.length-1;
    if (!n || n.length>255 || reserved.test(n) || /[ .]$|^\s|[<>:"\\|?*\x00-\x1f~\u202a-\u202e\u2066-\u2069]/.test(n))
      return "Tên không dùng được trên Windows";
    if (made.test(n)) return "Thư mục tạo tự động";
    if (file && special.test(n)) continue;
    if (/^\.(?:env|mcp)(?:[-_.]|$)/i.test(n) || (/^(?:secrets?|credentials?)$/i.test(n) || (file && privateName.test(n) && !code.test(n))))
      return "Tên thường dùng cho nơi cất khóa";
    if (n.startsWith(".") && !(file ? code.test(n)||(docs.test(n) && !/\.(?:csv|pdf|docx|xlsx|pptx|png|jpe?g|webp|gif)$/i.test(n)) : /^\.github$/i.test(n))) return "Tệp hoặc thư mục ẩn";
    if (file && !(code.test(n)||docs.test(n)||/^(?:Makefile|Dockerfile(?:\..+)?|go\.(?:mod|sum))$/i.test(n)))
      return "Chưa hỗ trợ loại tệp này";
  }
  return "";
}
