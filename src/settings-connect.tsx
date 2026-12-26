// One guide that connects an AI account, or signs in again on an old card.
// The shortest way comes first and finishes by itself.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Copy, Download, ExternalLink, KeyRound, MonitorDown, Smartphone, Ticket } from "lucide-react";
import { freeName, paid, providers } from "./account-words";
import { Mark, title } from "./marks";
import { signIn, type Stage } from "./sign-in";
import { hosted, remote } from "./transport";
import { Button, Check, Dialog, Input, Notice, Secret, Spinner, toast } from "./ui";
import { said, type Profile, type VpsState } from "./vps";
import { downloadWindows, helperHash } from "./windows";

export const tokenPage = "https://chatgpt.com/admin/access-tokens";
const google = ["Google", "https://aistudio.google.com/apikey"];
// Who gives out the keys, and where.
const makers: Record<string, string[]> = {
  codex: ["OpenAI", "https://platform.openai.com/api-keys"],
  claudecode: ["Anthropic", "https://platform.claude.com/settings/keys"],
  antigravity: google,
  gemini: google,
};
const offers: Record<string, string> = {
  codex: "Dùng gói ChatGPT của bạn",
  antigravity: "Dùng tài khoản Google của bạn",
  claudecode: "Khóa API, tính phí theo lượt",
  gemini: "Khóa API, tính phí theo lượt",
};
const open = (url: string) => window.open(url, "_blank", "noopener,noreferrer");
const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
);

// Empty for a new account, or its AI. `link` and `name`: an account that another
// machine has. Otherwise sign in again, or replace the token.
export type Start = { agent?: string; id?: string; token?: boolean; link?: string; name?: string };
type Way = "" | "claude" | "page" | "code" | "browser" | "token" | "key";
// On a PC the browser beside it answers to Codex itself, so nobody copies a code.
const shortest = (agent: string, here?: boolean): Way =>
  agent === "claudecode" && here && !hosted ? "claude" : agent === "codex" && here ? "page" : agent === "codex" || agent === "antigravity" ? "code" : agent && "key";
const waits = (way: Way) => way === "page" || way === "code";
export const Offers = ({ pick, first, here }: { here?: boolean; pick: (agent: string) => void; first?: boolean }) => (
  <div className="ways two">
    {providers.map((id, i) => (
      <Way key={id} icon={<Mark id={id} />} label={title[id]} hint={id === "claudecode" && here && !hosted ? "Gói Claude trên máy này hoặc khóa API" : offers[id]} run={() => pick(id)} first={first && !i} />
    ))}
  </div>
);

export function Connect({ vps, start, close }: { vps: VpsState; start: Start; close: () => void }) {
  const profiles = vps.data?.profiles || [],
    here = vps.data?.here,
    at = here ? "máy này" : "VPS";
  const [old, keep] = useState(() => profiles.find((p) => p.id === start.id)),
    [agent, choose] = useState(old?.agent || start.agent || ""),
    [way, take] = useState<Way>(start.token ? "token" : shortest(agent, here)),
    [id, hold] = useState(""),
    [joined, finish] = useState<Profile>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [opened, mark] = useState(false),
    [secret, write] = useState(""),
    [agreed, agree] = useState(false),
    [stage, show] = useState<Stage>();
  // An account this guide made, until somebody has signed in to it.
  const fresh = useRef(""),
    turn = useRef(0),
    login = useRef<{ stop: () => void }>(undefined);
  const p = profiles.find((x) => x.id === id);
  const name = () => (start.name && !profiles.some((x) => x.agent === agent && x.name === start.name) ? start.name : freeName(agent, profiles));
  const forget = (except = "") => {
    turn.current++;
    login.current?.stop();
    const id = fresh.current;
    if (!id || id === except) return;
    fresh.current = "";
    return vps.ask("drop", { id }).then(vps.load, () => {});
  };

  // It was made after the person had closed this or chosen another way.
  const unwanted = (id: string) => void vps.ask("drop", { id }).then(vps.load, () => {});

  // Another AI or another way. What was started and not finished goes away,
  // except the account that signs in once more.
  async function to(agent: string, way: Way, old?: Profile, again = old?.id) {
    choose(agent);
    take(way);
    keep(old);
    hold("");
    fail("");
    write("");
    agree(false);
    mark(false);
    wait(false);
    show(undefined);
    const gone = forget(again),
      mine = turn.current;
    if (!waits(way) && way !== "claude") return;
    await gone;
    const method = way === "claude" ? "subscription" : way === "page" ? "browser" : "device",
      now = profiles.find((x) => x.id === again);
    if (now?.state === "pending" && (!here || now.method === method)) return hold(now.id);
    await attempt(async () => {
      if (again) return (await vps.ask("retry", { id: again, method })).id;
      const made = await vps.ask("add", { name: start.link ? name() : freeName(agent, profiles), agent, method, link: start.link });
      if (mine !== turn.current) return unwanted(made.id);
      fresh.current = made.id;
      return made.id;
    });
  }
  // Runs one step that ends with an account, and keeps what was typed when it fails.
  async function attempt(job: () => Promise<string | void>) {
    const mine = turn.current;
    wait(true);
    fail("");
    try {
      const id = await job();
      if (mine !== turn.current || !id) return;
      await vps.load();
      hold(id);
    } catch (e) {
      if (mine === turn.current) fail(said(e));
    } finally {
      if (mine === turn.current) wait(false);
    }
  }
  const pick = (agent: string) => {
    if (shortest(agent,here) !== "claude") return to(agent, shortest(agent, here));
    void forget();
    choose(agent);
    take("claude");
    keep(undefined);
    hold("");
    fail("");
  };
  useEffect(() => {
    if (waits(way) || (way === "claude" && old?.state === "pending")) void to(agent, way, old);
    return () => {
      turn.current++;
      login.current?.stop();
    };
  }, []);
  useEffect(() => {
    if (!p) return;
    if (p.state === "ready") {
      fresh.current = "";
      if (!old && !start.link) return finish(p);
      toast("Đã đăng nhập " + p.name + ".");
      close();
    } else if (p.state !== "pending" && way === "key") {
      // The key was refused after all. Clear the card and let the owner try again.
      void forget();
      hold("");
      fail(makers[agent][0] + " không nhận khóa này. Sao chép lại đủ khóa rồi dán vào đây, hoặc tạo khóa mới.");
    }
  }, [p?.state]);

  function leave() {
    // The page may be open in another tab, so that sign-in can still finish.
    if (!opened) void forget();
    close();
  }
  function saveKey() {
    const key = secret.trim();
    if (!key) return fail("Dán khóa API vào ô bên trên.");
    void attempt(async () => {
      const mine = turn.current,
        made = await vps.ask("add", { name: freeName(agent, profiles), agent, method: "api", key });
      if (mine !== turn.current) return unwanted(made.id);
      fresh.current = made.id;
      return made.id;
    });
  }
  function saveToken() {
    const token = secret.trim();
    if (!token) return fail("Dán token vào ô bên trên.");
    if (!agreed) return fail("Đánh dấu ô đồng ý để tiếp tục.");
    void attempt(async () => {
      const mine = turn.current,
        values = { id: old?.id, name: old ? undefined : freeName(agent, profiles), token, consent: true },
        made = await (here ? vps.ask("codexToken", values) : remote("codexToken", values));
      if (!old) return mine === turn.current ? made.id : unwanted(made.id);
      toast("Đã thay token. Hãy thu hồi token cũ trên ChatGPT.");
      void vps.load();
      close();
    });
  }
  function startBrowser() {
    if (!agreed) return fail("Đánh dấu ô đồng ý để tiếp tục.");
    void attempt(async () => {
      const run = signIn(freeName(agent, profiles), show);
      login.current = run;
      try {
        return await run.done;
      } finally {
        show(undefined);
      }
    });
  }

  if (joined)
    return (
      <NameDialog title={"Đã kết nối " + title[agent]} action="Xong" p={joined} vps={vps} close={close}>
        <p>
          {paid(joined)
            ? "Tài khoản này tính phí theo lượt. Hub chỉ dùng khi bạn gọi tên hoặc chọn nó làm dự phòng."
            : "AI này đã sẵn sàng làm việc trong mọi dự án."}
        </p>
      </NameDialog>
    );

  const others = waits(way) && (
    <section className="formStack" aria-label="Cách khác">
      <h4>Cách khác</h4>
      <div className="ways">
        {way === "page" && (
          <Way icon={<Smartphone />} label="Mã đăng nhập" hint="Khi trang không mở được, hoặc muốn xác nhận trên điện thoại" run={() => to(agent, "code", old)} />
        )}
        {agent === "codex" && (hosted || here) && (
          <Way icon={<Ticket />} label="Access Token" hint={"Cho ChatGPT Business, khi " + (here ? "không đăng nhập được" : "trang không nhận mã")} run={() => to(agent, "token")} />
        )}
        {agent === "codex" && hosted && helperHash && navigator.userAgent.includes("Windows") && (
          <Way icon={<MonitorDown />} label="Đăng nhập qua máy Windows này" hint="Cần mở một tiện ích nhỏ, không phải cài đặt" run={() => to(agent, "browser")} />
        )}
        <Way
          icon={<KeyRound />}
          label="Khóa API"
          hint="Tính phí theo lượt. Hub chỉ dùng khi bạn gọi tên tài khoản"
          run={() => to(agent, "key")}
        />
      </div>
      {old && <small className="faint">Được thêm thành một tài khoản mới. Bạn có thể gỡ {old.name} sau đó.</small>}
    </section>
  );
  // Codex checks a key once more on the VPS.
  const working = busy || (way === "key" && p?.state === "pending");
  const body = {
    "": <Offers pick={pick} first here={here} />,
    claude: (
      <>
        <p>Claude Code mở trang của Anthropic để bạn đăng nhập. Mỗi tài khoản dùng thư mục riêng trên máy này. Hub chỉ kiểm tra trạng thái đăng nhập.</p>
        {error && <Notice tone="bad">{error}</Notice>}
        {p?.state === "pending" || busy ? (
          <p className="busyText" role="status"><Spinner /> Chờ bạn đăng nhập trên trang của Anthropic…</p>
        ) : (
          <div className="ways">
            {p && <Notice tone="warn">Claude Code chưa xác nhận đăng nhập. Hãy thử lại.</Notice>}
            <Way icon={<ExternalLink />} label={p || old ? "Đăng nhập lại bằng Claude Code" : "Mở Claude Code để đăng nhập"}
              hint="Dùng gói Claude của bạn" run={() => void to(agent,"claude",old,p?.id || old?.id)} />
            {!old && <Way icon={<KeyRound />} label="Khóa API" hint="Tính phí theo lượt" run={() => void to(agent, "key")} />}
          </div>
        )}
      </>
    ),
    code: (
      <>
        {error ? (
          <Again text={error} label="Thử lại" run={() => to(agent, "code", old)} />
        ) : p && p.state !== "pending" ? (
          <Again text="Chưa đăng nhập được. Mã có thể đã hết hạn." label="Lấy mã mới" run={() => to(agent, "code", old, p.id)} />
        ) : !p?.url || (agent === "codex" && !p.code) ? (
          <p className="busyText" role="status">
            <Spinner /> Đang mở phiên đăng nhập trên {at}…
          </p>
        ) : agent === "codex" ? (
          <>
            <p>Sao chép mã, dán vào trang ChatGPT rồi xác nhận.</p>
            <output className="loginCode" aria-label="Mã đăng nhập">
              {p.code}
            </output>
            <Button
              kind="primary"
              wide
              autoFocus
              icon={<Copy />}
              onClick={async () => {
                await navigator.clipboard?.writeText(p.code!).catch(() => {});
                open(p.url!);
                mark(true);
              }}
            >
              Sao chép mã và mở trang
            </Button>
          </>
        ) : (
          <Google p={p} vps={vps} opened={opened} open={() => (open(p.url!), mark(true))} />
        )}
        {agent === "codex" && opened && p?.state === "pending" && <Expecting url={p.url!} />}
        {others}
      </>
    ),
    page: (
      <>
        {error || (p && p.state !== "pending") ? (
          <Again text={error || p?.issue || "Chưa đăng nhập được."} label="Thử lại" run={() => to(agent, "page", old, p?.id)} />
        ) : !p?.url ? (
          <p className="busyText" role="status">
            <Spinner /> Đang mở phiên đăng nhập trên {at}…
          </p>
        ) : (
          <>
            {start.name ? (
              <p>Đăng nhập đúng tài khoản ChatGPT bạn đã đặt tên là <b>{start.name}</b>. Trình duyệt đang mở tài khoản khác thì đổi ở chatgpt.com trước.</p>
            ) : (
              <p>Đăng nhập trên trang ChatGPT, xong là Hub tự nhận. Trang này dùng tài khoản đang mở trong trình duyệt. Muốn thêm tài khoản khác thì đổi tài khoản ở đó trước.</p>
            )}
            <Button kind="primary" wide autoFocus icon={<ExternalLink />} onClick={() => (open(p.url!), mark(true))}>
              Mở trang ChatGPT
            </Button>
            {opened && <Expecting url={p.url} />}
          </>
        )}
        {others}
      </>
    ),
    token: (
      <>
        <p>
          <Out href={tokenPage}>Tạo token trên ChatGPT</Out>: chọn workspace Business, chỉ cấp quyền Codex và đặt ngày hết hạn.
        </p>
        <Secret
          label={old ? "Token mới" : "Access Token"}
          what="token"
          autoComplete="off"
          autoFocus
          value={secret}
          maxLength={16384}
          hint={old && "Token cũ vẫn dùng được nếu token mới không hợp lệ."}
          onChange={(v) => (write(v), fail(""))}
        />
        <Check
          checked={agreed}
          onChange={(v) => (agree(v), fail(""))}
          label={"Tôi được phép lưu token này trên " + at + " và chạy Codex ở " + (here ? "đây" : "đó")}
          hint="Token được mã hóa. Đừng dán mật khẩu, cookie hoặc khóa API."
        />
        {error && <Notice tone="bad">{error}</Notice>}
        <p className="faint">
          <b>Không thấy nút tạo token?</b> Kiểm tra bạn đang ở đúng workspace và có quyền Access Token, Codex Local. Nếu chưa có, hãy nhờ chủ workspace cấp.
        </p>
      </>
    ),
    browser: stage ? (
      <>
        <p className="busyText" role="status">
          {!stage.code && <Spinner />} {stage.text}
        </p>
        {stage.code && (
          <output className="loginCode" aria-label="Mã đối chiếu">
            {stage.code}
          </output>
        )}
        {stage.link && (
          <>
            <Button kind="primary" wide icon={<ExternalLink />} onClick={() => open(stage.link!)}>
              Đăng nhập trên trang OpenAI
            </Button>
            <Countdown until={stage.until!} />
          </>
        )}
      </>
    ) : (
      <>
        <ol className="signSteps">
          <li>
            Tải và mở tiện ích trên máy Windows này. Tiện ích tự đóng khi xong.
            <Helper fail={fail} />
            <small className="faint">Tệp chưa có chữ ký số nên Windows có thể hỏi lại. Trang này kiểm tra tệp trước khi lưu.</small>
          </li>
          <li>Bấm Bắt đầu. Nếu trình duyệt hỏi quyền kết nối tới máy này, chọn Cho phép.</li>
          <li>Đăng nhập trên trang OpenAI. Chỉ nhập mật khẩu ở trang đó.</li>
        </ol>
        <Check
          checked={agreed}
          onChange={(v) => (agree(v), fail(""))}
          label="Tôi được phép kết nối workspace này và lưu phiên Codex trên VPS"
          hint="Phiên này tách riêng với máy của bạn. Gỡ tài khoản là xóa phiên."
        />
        {error && <Notice tone="bad">{error}</Notice>}
      </>
    ),
    key: (
      <>
        <p>
          <Out href={makers[agent]?.[1]}>Tạo khóa ở trang của {makers[agent]?.[0]}</Out>, rồi dán vào đây. Mỗi lượt chạy được tính
          phí vào tài khoản đó. Hub chỉ dùng khi bạn gọi tên hoặc chọn làm dự phòng.
        </p>
        <Secret
          label="Khóa API"
          what="khóa"
          autoComplete="off"
          autoFocus
          value={secret}
          maxLength={512}
          onChange={(v) => (write(v), fail(""))}
          onKeyDown={(e) => e.key === "Enter" && !working && saveKey()}
        />
        {error && <Notice tone="bad">{error}</Notice>}
      </>
    ),
  }[way];
  const go = {
    "": undefined,
    page: undefined,
    claude: undefined,
    code: undefined,
    token: { label: old ? "Thay token" : "Kết nối", run: saveToken },
    browser: { label: "Bắt đầu", run: startBrowser },
    key: { label: "Kết nối", run: saveKey },
  }[way];
  const step = way === "key" && shortest(agent,here) === "key" ? "" : way === shortest(agent, here) ? "" : agent;
  return (
    <Dialog
      title={
        old
          ? (start.token ? "Thay token của " : "Đăng nhập ") + old.name
          : start.name
          ? "Đăng nhập " + start.name
          : agent
            ? "Kết nối " + title[agent]
            : "Kết nối tài khoản AI"
      }
      close={leave}
      locked={working || !!secret}
      foot={
        (go || (way && !old && (step || !start.link))) && (
          <>
            {way && !old && (step || !start.link) && (
              <Button className="footLeft" kind="quiet" icon={<ArrowLeft />} onClick={() => (step ? pick(step) : to("", ""))}>
                {step ? "Quay lại" : "Chọn AI khác"}
              </Button>
            )}
            {go && !stage && (
              <Button kind="primary" busy={working} onClick={go.run}>
                {working ? "Đang kiểm tra…" : go.label}
              </Button>
            )}
          </>
        )
      }
    >
      {body}
    </Dialog>
  );
}

const Way = ({ icon, label, hint, run, first }: {
  icon: ReactNode;
  label: string;
  hint: string;
  run: () => void;
  first?: boolean;
}) => (
  <Button className="way" icon={icon} onClick={run} data-focus={first || undefined}>
    <b>{label}</b>
    <small>{hint}</small>
  </Button>
);
const Expecting = ({ url }: { url: string }) => (
  <p className="busyText" role="status">
    <Spinner />
    <span>
      Đang chờ ChatGPT xác nhận. Cửa sổ này tự hoàn tất. Chưa thấy trang? <Out href={url}>Mở lại</Out>
    </span>
  </p>
);
const Again = ({ text, label, run }: { text: string; label: string; run: () => void }) => (
  <>
    <Notice tone="warn">{text}</Notice>
    <Button kind="primary" wide autoFocus onClick={run}>
      {label}
    </Button>
  </>
);
// Google shows a code that has to come back here. It can be sent once.
function Google({ p, vps, opened, open }: { p: Profile; vps: VpsState; opened: boolean; open: () => void }) {
  const [code, write] = useState(""),
    [error, fail] = useState(""),
    [sent, send] = useState(false);
  async function save() {
    if (!code.trim()) return fail("Dán mã Google đưa cho bạn vào đây.");
    send(true);
    try {
      await vps.ask("finishLogin", { id: p.id, code: code.trim() });
    } catch (e) {
      fail(said(e));
      send(false);
    }
  }
  return (
    <ol className="signSteps">
      <li>
        Mở trang Google, chọn đúng tài khoản cần thêm và đồng ý.
        <Button kind={opened ? "plain" : "primary"} wide autoFocus icon={<ExternalLink />} onClick={open}>
          Mở trang Google
        </Button>
      </li>
      <li>
        Google đưa cho bạn một mã. Dán mã đó vào đây.
        <Input
          label="Mã từ Google"
          hideLabel
          value={code}
          error={error}
          disabled={sent}
          autoComplete="off"
          onChange={(v) => (write(v), fail(""))}
          onKeyDown={(e) => e.key === "Enter" && void save()}
        />
        <Button kind={opened ? "primary" : "plain"} wide busy={sent} onClick={save}>
          {sent ? "Đang xác nhận với Google…" : "Hoàn tất đăng nhập"}
        </Button>
      </li>
    </ol>
  );
}
function Helper({ fail }: { fail: (text: string) => void }) {
  const [busy, wait] = useState(false);
  return (
    <Button
      wide
      icon={<Download />}
      busy={busy}
      onClick={async () => {
        wait(true);
        fail("");
        await downloadWindows(true).catch((e) => fail(said(e)));
        wait(false);
      }}
    >
      Tải Finora-Codex.exe
    </Button>
  );
}
function Countdown({ until }: { until: number }) {
  const [now, tick] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.round((until - now) / 1000));
  return (
    <small className="faint">
      Còn {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")} để đăng nhập.
    </small>
  );
}

// The name is how the owner calls this AI in a message.
export function NameDialog({ title, action, p: opened, vps, close, children }: {
  title: string;
  action: string;
  p: Profile;
  vps: VpsState;
  close: () => void;
  children?: ReactNode;
}) {
  // The account may get another name elsewhere while this box is open.
  const now = vps.data?.profiles.find((x) => x.id === opened.id)?.name ?? opened.name;
  const [typed, type] = useState<string>(),
    // A refusal, and the name the account had then.
    [refused, refuse] = useState<{ why: string; name: string }>(),
    [sending, send] = useState("");
  const name = typed ?? now;
  async function save() {
    const next = name.trim();
    if (next === now) return close();
    send(next);
    try {
      const { later } = (await vps.ask("account", { id: opened.id, actionType: "rename", name: next, previous: now })) as { later?: string };
      if (later) toast(later);
      await vps.load();
      close();
    } catch (e) {
      refuse({ why: said(e), name: now });
      await vps.load();
      send("");
    }
  }
  return (
    <Dialog
      title={title}
      size="s"
      close={close}
      foot={
        <Button kind="primary" busy={!!sending} onClick={save}>
          {action}
        </Button>
      }
    >
      {children}
      {now !== opened.name && now !== sending && (
        <Notice tone="warn">
          Tên vừa được đổi thành <b>{now}</b> ở nơi khác. Tên bạn lưu ở đây sẽ thay tên đó.
        </Notice>
      )}
      <Input
        label="Tên gọi"
        data-focus
        value={name}
        maxLength={45}
        error={!sending && refused?.name === now && refused.why}
        hint="Gõ @ trong chat để gọi AI theo tên này."
        onChange={(v) => (type(v), refuse(undefined))}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => e.key === "Enter" && void save()}
      />
    </Dialog>
  );
}
