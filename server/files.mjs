import { createHash, randomUUID } from "node:crypto";
import { join, dirname, basename, resolve, relative, sep } from "node:path";
import {
  readFileSync,
  lstatSync,
  readdirSync,
  realpathSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  existsSync,
  unlinkSync,
} from "node:fs";
export const digest = (x) => createHash("sha256").update(x).digest("hex");
export const guard = (ok, msg = "Yêu cầu không hợp lệ.") => {
  if (!ok) throw Error(msg);
};
export const cap = 3000000;
const skip =
  /^(?:\.|node_modules$|dist$|build$|target$|out$|coverage$|vendor$|__pycache__$|secrets?$|credentials?$|aux(?:\.|$)|prn(?:\.|$)|con(?:\.|$)|nul(?:\.|$)|(?:lpt|com)[0-9](?:\.|$))/i;
const blocked =
  /^(?:id_rsa|id_ed25519|auth|key|credentials?|secrets?|passwords?|access|tokens?|service[-_]?account)(?:[-_.]|$)/i;
export function validPath(path) {
  if (
    typeof path !== "string" ||
    !path ||
    path.length > 240 ||
    path.includes("//")
  )
    return false;
  const parts = path.split("/");
  return (
    parts.length <= 16 &&
    parts.every(
      (s) =>
        s.length &&
        s.length < 151 &&
        !skip.test(s) &&
        !/[ .]$|^\s|[<>:"\\|?*\x00-\x1f~]/.test(s),
    ) &&
    !blocked.test(parts.at(-1)) &&
    /(\.(tsx?|jsx?|mjs|cjs|css|scss|sass|less|html?|mdx?|txt|json|vue|svelte|py|go|rs|php|java|cs|cpp|c|h|hpp|kt|dart|sql|graphql|rb|sh|ps1|toml|ya?ml|xml|swift|lua|r|gradle|ino|prisma|astro|lock|svg)|^Dockerfile|^Makefile)$/i.test(
      path,
    )
  );
}
export function checkText(s) {
  return (
    typeof s === "string" &&
    !s.includes("\u0000") &&
    !s.includes("\uFFFD") &&
    Buffer.byteLength(s) <= 400000 &&
    !/\bat-[A-Za-z0-9_.~+\/=-]{16,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+/.test(s) &&
    !/-----BEGIN [^-\n]*PRIVATE KEY-----|\b(?:sk-[a-z0-9_-]{14,}|gh[pousr]_[\w-]{20,}|github_pat_[\w-]{20,}|AIza[\w-]{30,})\b|(?:password|secret|api[_-]?key|access[_-]?token)["']?\s*[:=]\s*['"][^'"\n]{8,}['"]/i.test(
      s,
    )
  );
}
export function checkFiles(files) {
  guard(Array.isArray(files) && files.length <= 600, "Tối đa 600 tệp.");
  const seen = new Set();
  let n = 0;
  for (const f of files) {
    guard(
      validPath(f?.path) &&
        checkText(f.text) &&
        !seen.has(f.path.toLowerCase()),
      "Tệp không hợp lệ, trùng tên, chứa khóa hoặc quá 400 KB.",
    );
    seen.add(f.path.toLowerCase());
    n += Buffer.byteLength(f.text);
  }
  guard(
    n <= cap && Buffer.byteLength(JSON.stringify(files)) < 5000000,
    "Vượt 3 MB. Hãy chọn ít tệp hơn.",
  );
  return files;
}
export function location(root, path, create = false) {
  guard(validPath(path), "Đường dẫn không được cấp quyền.");
  guard(
    realpathSync(root) === resolve(root) && lstatSync(root).isDirectory(),
    "Cần cấp lại thư mục gốc.",
  );
  let here = root;
  const parts = path.split("/");
  for (const [i, s] of parts.entries()) {
    here = join(here, s);
    let st;
    try {
      st = lstatSync(here);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
      if (!create || i === parts.length - 1) continue;
      mkdirSync(here);
      st = lstatSync(here);
    }
    guard(
      !st.isSymbolicLink() &&
        realpathSync(here) === here &&
        (i === parts.length - 1
          ? st.isFile() && st.nlink === 1
          : st.isDirectory()),
      "Tệp hoặc thư mục liên kết không được phép.",
    );
  }
  return here;
}
export function scan(root) {
  const files = [];
  let skipped = 0,
    bytes = 0,
    walked = 0,
    clipped = false;
  guard(
    realpathSync(root) === resolve(root) && lstatSync(root).isDirectory(),
    "Cần cấp lại thư mục.",
  );
  function visit(dir, depth) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (++walked > 12000 || files.length >= 600 || bytes >= 8000000) {
        clipped = true;
        return;
      }
      if (skip.test(e.name) || e.isSymbolicLink()) continue;
      const p = join(dir, e.name);
      const path = relative(root, p).split(sep).join("/");
      try {
        if (e.isDirectory() && depth < 15 && realpathSync(p) === p) {
          visit(p, depth + 1);
          continue;
        }
        if (!e.isFile() || !validPath(path) || lstatSync(p).size > 400000) {
          skipped++;
          continue;
        }
        const text = readFileSync(location(root, path), "utf8");
        if (!checkText(text)) {
          skipped++;
          continue;
        }
        bytes += Buffer.byteLength(text);
        files.push({ path, text });
      } catch {
        skipped++;
      }
    }
  }
  visit(root, 0);
  return { files, skipped, clipped };
}
export const summary = (files) =>
  files.map((f) => ({
    path: f.path,
    bytes: Buffer.byteLength(f.text),
    hash: digest(f.text),
  }));
export const revision = (files) =>
  digest(
    JSON.stringify(
      summary(files).sort((a, b) =>
        a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
      ),
    ),
  );
export function materialize(root, files) {
  for (const f of checkFiles(files))
    writeFileSync(location(root, f.path, true), f.text, {
      flag: "wx",
      mode: 0o600,
    });
}
export function applyFiles(root, files, expected, backup) {
  checkFiles(files);
  const verify = (f) => {
    const p = location(root, f.path);
    const old = existsSync(p) ? readFileSync(p) : null;
    guard(
      (old ? digest(old) : null) === expected.get(f.path),
      "Tệp đã thay đổi, hãy so sánh lại · " + f.path,
    );
    return { p, old };
  };
  const old = files.map((f) => {
    const r = verify(f);
    return { path: f.path, text: r.old?.toString("utf8") ?? null };
  });
  backup(old);
  const done = [];
  for (const f of files) {
    try {
      const p = location(root, f.path, true),
        tmp = join(dirname(p), "." + randomUUID() + ".tmp");
      writeFileSync(tmp, f.text, { flag: "wx", mode: 0o600 });
      try {
        verify(f);
        renameSync(tmp, p);
      } finally {
        if (existsSync(tmp)) unlinkSync(tmp);
      }
      done.push(f.path);
    } catch {
      throw Error(
        "Đã áp dụng " +
          done.length +
          " tệp. Bị chặn tại " +
          f.path +
          ". Kiểm tra lại thay đổi.",
      );
    }
  }
  return done;
}
