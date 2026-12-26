// Adapted from Antigravity's paginated peerView. Branches are full snapshots.
// Show just the differing span, with a bounded page even on generated files.
export function peerView(base, writers, seat, allowed, path, offset) {
  const old = new Map(base.map((f) => [f.path, f.text])),
    changes = new Map();
  const key = (p) => p.normalize("NFC").toLowerCase();
  for (const writer of writers)
    for (const f of writer.branch || []) {
      if (old.get(f.path) === f.text || !allowed(f.path)) continue;
      const k = key(f.path);
      if (!changes.has(k)) changes.set(k, []);
      changes
        .get(k)
        .push({ writer: writer.member.tag, own: writer.member === seat.member, ...f });
    }
  const describe = (rows) => ({
    path: rows[0].path,
    owners: rows.map((r) => r.writer),
    own: rows.some((r) => r.own),
    conflict: rows.some(
      (r) => r.path !== rows[0].path || r.text !== rows[0].text,
    ),
  });
  if (!path) {
    const files = Array.from(changes.values(), describe);
    files.sort(
      (a, b) =>
        Number(b.conflict) - Number(a.conflict) || a.path.localeCompare(b.path),
    );
    return JSON.stringify({
      total: files.length,
      totalConflicts: files.filter((f) => f.conflict).length,
      files: files.slice(offset, offset + 60),
    });
  }
  const rows = allowed(path) && changes.get(key(path));
  if (!rows) return JSON.stringify({ found: false });
  const diff = rows.map(({ writer, path, text }) => {
    const before = old.get(path) || "";
    let start = 0,
      end = 0;
    while (start < before.length && before[start] === text[start]) start++;
    const limit = Math.min(before.length, text.length) - start;
    while (end < limit && before.at(-1 - end) === text.at(-1 - end)) end++;
    return {
      writer,
      path,
      start,
      before: before.slice(start, before.length - end),
      after: text.slice(start, text.length - end),
    };
  });
  const data = JSON.stringify(diff);
  return JSON.stringify({
    ...describe(rows),
    totalChars: data.length,
    diff: data.slice(offset, offset + 8000),
  });
}
