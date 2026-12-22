// Sign in to ChatGPT through the small program on this PC. ChatGPT answers to that
// program, and this page hands the answer to the VPS. Neither of them keeps it.
import { remote } from "./transport";
import { hex, sha256 } from "./windows";

const local = "http://127.0.0.1:1455/";
export type Stage = { text: string; code?: string; link?: string; until?: number };

async function helper(path: string, body: object = {}) {
  const r = await fetch(local + path, {
    method: "POST",
    mode: "cors",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Finora": "1" },
    body: JSON.stringify(body),
    // The first call may wait for the browser to ask about local connections.
    signal: AbortSignal.timeout(path === "check" ? 18000 : 4000),
  }).catch(() => null);
  if (!r?.ok)
    throw Error(
      r?.status === 409
        ? "Tiện ích đang phục vụ một lượt đăng nhập khác. Đóng tiện ích, mở lại rồi thử lại."
        : "Chưa thấy tiện ích. Mở Finora-Codex.exe trên máy này và chọn Cho phép nếu trình duyệt hỏi, rồi thử lại.",
    );
  return r.json();
}

export function signIn(name: string, show: (stage: Stage) => void) {
  const channel = hex(crypto.getRandomValues(new Uint8Array(32)));
  let id = "",
    alive = true,
    handed = false;
  const cancel = () => void remote("codexBrowser", { action: "cancel", id }).catch(() => {});
  function stop() {
    if (!alive) return;
    alive = false;
    // The VPS already has the answer. It finishes or cleans up by itself.
    if (handed) return;
    if (id) cancel();
    void helper("close", { channel }).catch(() => {});
  }
  const here = () => {
    if (!alive) throw Error("Đã hủy đăng nhập.");
  };
  async function run(): Promise<string> {
    show({ text: "Đang tìm tiện ích trên máy này…" });
    const found = await helper("check");
    if (found.finora !== 1) throw Error("Một chương trình khác đang chiếm chỗ của tiện ích. Đóng nó rồi thử lại.");
    if (found.version !== 2) throw Error("Tiện ích đang mở là bản cũ. Đóng nó, tải lại rồi mở bản mới.");
    here();
    show({ text: "Đang mở phiên đăng nhập trên VPS…" });
    const session = await remote("codexBrowser", { action: "begin", name });
    id = session.id;
    if (!alive) cancel();
    here();
    const u = new URL(session.url),
      state = u.searchParams.get("state");
    if (
      u.origin !== "https://auth.openai.com" ||
      u.pathname !== "/oauth/authorize" ||
      !state ||
      u.searchParams.get("redirect_uri") !== local + "auth/callback"
    )
      throw Error("Liên kết đăng nhập không đúng của OpenAI. Đã dừng để giữ an toàn.");
    const expected = await sha256(new TextEncoder().encode(state));
    if (!(await helper("bind", { channel, expected })).ok) throw Error("Không ghép được với tiện ích. Hãy thử lại.");
    here();
    const until = Date.now() + Math.min(session.ttl, 180000);
    // The same code on both sides proves that this is the program we talk to.
    show({
      text: "Chỉ tiếp tục khi tiện ích hiện đúng mã này.",
      code: channel.slice(0, 6).toUpperCase(),
      link: u.href,
      until,
    });
    for (;;) {
      if (Date.now() >= until) throw Error("Hết thời gian đăng nhập. Mở lại tiện ích rồi thử lại.");
      const answer = await helper("read", { channel });
      here();
      if (answer.pending) {
        await new Promise((done) => setTimeout(done, 1100));
        here();
        continue;
      }
      if (answer.denied || answer.state !== state || !answer.code)
        throw Error("OpenAI chưa cấp quyền. Mở lại tiện ích để thử lại.");
      show({ text: "Đang xác nhận tài khoản trên VPS…" });
      handed = true;
      return (await remote("codexBrowser", { action: "finish", id, code: answer.code, state })).id;
    }
  }
  const done = run().catch((e) => {
    stop();
    throw e instanceof TypeError || e instanceof SyntaxError ? Error("Không đăng nhập được. Mở lại tiện ích rồi thử lại.") : e;
  });
  return { done, stop };
}
