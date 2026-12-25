// The user guide, to be read where the work is done.
import { Fragment, useState } from "react";
import { ArrowRight, SearchX } from "lucide-react";
import { topics, type Topic } from "./guide-words";
import { finds } from "./hub";
import { Group } from "./settings-parts";
import { Button, Empty, Fold, SearchBox } from "./ui";

// The two marks that the words use: **name on the screen** and [text](address).
const marks = /\*\*(.+?)\*\*|\[(.+?)\]\((https:.+?)\)/g;
const bare = (s: string) => s.replace(marks, "$1$2");
function Words({ text }: { text: string }) {
  const parts = text.split(marks);
  return parts.map((s, i) =>
    s === undefined || i % 4 === 3 ? null
    : i % 4 === 1 ? <b key={i}>{s}</b>
    : i % 4 === 2 ? <a key={i} href={parts[i + 1]} target="_blank" rel="noopener noreferrer">{s}</a>
    : <Fragment key={i}>{s}</Fragment>,
  );
}

export function Guide({ has, go }: { has: string[]; go: (at: string) => void }) {
  const [query, search] = useState("");
  const words = query.trim().split(/\s+/).filter(Boolean);
  const mine = topics.filter((t) => !t.needs || has.includes(t.needs));
  // A title that fits comes first, then the words side by side, then all of them somewhere.
  const rank = (t: Topic) => {
    const all = bare([t.title, ...(t.steps || []), ...(t.tips || [])].join("\n"));
    return finds(t.title, query) ? 3 : finds(all, query) ? 2 : words.every((w) => finds(all, w)) ? 1 : 0;
  };
  const found = words.length ? mine.filter(rank).sort((a, b) => rank(b) - rank(a)) : mine;
  return (
    <Group title="Hướng dẫn" hint="Bấm vào một mục để xem từng bước.">
      <SearchBox label="Tìm trong hướng dẫn" value={query} onChange={search} />
      <p className="sr" role="status">{words.length ? found.length + " mục phù hợp" : ""}</p>
      {found.length ? (
        <div className="lines guide">
          {found.map((t) => (
            // What was found is open. An empty search shows the list again.
            <Fold key={t.id + (words.length ? " found" : "")} className="line" title={t.title} open={words.length > 0 || t.id === "start"}>
              <Body t={t} go={go} has={has} />
            </Fold>
          ))}
        </div>
      ) : (
        <Empty icon={<SearchX />} title="Chưa có mục nào về điều này">
          <p>Thử từ ngắn hơn, ví dụ “tài khoản” hoặc “hoàn tác”.</p>
        </Empty>
      )}
    </Group>
  );
}
function Body({ t, go, has }: { t: Topic; go: (at: string) => void; has: string[] }) {
  return (
    <>
      {t.steps && (
        <ol className="signSteps">
          {t.steps.map((s) => (
            <li key={s}><span><Words text={s} /></span></li>
          ))}
        </ol>
      )}
      {t.tips && (
        <ul className="guideTips">
          {t.tips.map((s) => (
            <li key={s}><Words text={s} /></li>
          ))}
        </ul>
      )}
      {t.open && has.includes(t.open.at) && (
        <Button onClick={() => go(t.open!.at)}>
          {t.open.label}
          <ArrowRight />
        </Button>
      )}
    </>
  );
}
