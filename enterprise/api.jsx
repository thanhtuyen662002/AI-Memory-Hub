// Every request this website makes, and the one box that asks for the password.
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { derive } from "./crypto.mjs";
import { Button, Dialog, Input, Notice, Secret } from "../src/ui";

// The session stays in here. No other script can read its id.
let me = null,
  ended = null;
export function attach(session, end) {
  me = session;
  ended = end;
}

export const offline = "Chưa kết nối được máy chủ. Hãy kiểm tra mạng và thử lại.";
// For a reply without a text of ours, as during a restart.
const refusal = (status) =>
  status === 413
    ? "Nội dung quá dài."
    : status > 501 && status < 505
      ? "Máy chủ đang khởi động lại. Hãy thử lại sau ít giây."
      : "Máy chủ chưa nhận yêu cầu này. Hãy tải lại trang rồi thử lại.";
export const isDownload = (op) => op === "windowsPackage" || op === "codexInstaller";
async function send(op, args, sid) {
  const stop = new AbortController(),
    timer = setTimeout(() => stop.abort(), op === "hub" ? 50000 : 25000);
  try {
    const r = await fetch("/v1", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Finora": "1",
        ...(sid ? { "X-Tab": sid } : {}),
      },
      body: JSON.stringify({ op, ...args }),
      signal: stop.signal,
    }).catch(() => null);
    if (!r) throw Error(offline);
    compare(r.headers.get("X-Build"));
    if (r.ok && isDownload(op)) {
      // The limit is for the answer. A large file may take longer.
      clearTimeout(timer);
      return await r.blob().catch(() => {
        throw Error("Tệp chưa tải xong. Hãy kiểm tra mạng rồi tải lại.");
      });
    }
    const v = await r.json().catch(() => null);
    if (r.ok && v) return v;
    throw Object.assign(Error(v?.error || (r.ok ? offline : refusal(r.status))), {
      status: r.status,
      confirm: v?.confirm,
      needCode: v?.needCode,
    });
  } finally {
    clearTimeout(timer);
  }
}
// Some operations need the password again. Ask for it here, then repeat them.
export async function api(op, args = {}, sid = me?.sid) {
  for (let asked = false; ; asked = true)
    try {
      return await send(op, args, sid);
    } catch (e) {
      if (e.status === 401 && sid && sid === me?.sid) ended();
      if (!e.confirm || asked || !show) throw e;
      await password(e.needCode);
    }
}

let show, open;
// Requests that need the password at the same time share one box.
const password = (needCode) =>
  (open ??= new Promise((done, stop) => show({ needCode, done, stop })).finally(() => {
    open = undefined;
  }));
// Mount once beside every page of a signed-in person.
export function PasswordBox({ me }) {
  const [want, set] = useState();
  useEffect(() => {
    show = set;
    return () => {
      show = undefined;
    };
  }, []);
  return want ? <AskPassword me={me} want={want} close={() => set(undefined)} /> : null;
}
function AskPassword({ me, want, close }) {
  const [text, type] = useState(""),
    [code, digits] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const form = useId();
  // Closed without an answer, in whatever way: the waiting request fails.
  useEffect(() => () => want.stop(Error("Chưa xác nhận mật khẩu nên chưa thực hiện.")), []);
  async function submit(code) {
    if (busy) return;
    if (!text) return fail("Hãy nhập mật khẩu.");
    if (want.needCode && code.length < 6) return fail("Hãy nhập đủ 6 chữ số.");
    wait(true);
    fail("");
    try {
      const { proof } = await derive(text, me.salt, me.email);
      await api("confirm", { proof, code });
      want.done();
      close();
    } catch (e) {
      fail(e.message);
      // Every code works once.
      digits("");
      wait(false);
    }
  }
  return (
    <Dialog
      title="Xác nhận mật khẩu"
      size="s"
      close={close}
      foot={
        <>
          <Button onClick={close}>Hủy</Button>
          <Button type="submit" form={form} kind="primary" busy={busy}>
            Xác nhận
          </Button>
        </>
      }
    >
      <p>Việc này cần mật khẩu của {me.email}. Bạn vẫn đang đăng nhập.</p>
      <form
        id={form}
        className="authFields"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit(code);
        }}
      >
        <input hidden readOnly autoComplete="username" value={me.email} />
        <Secret data-focus label="Mật khẩu" autoComplete="current-password" value={text} onChange={type} />
        {want.needCode && <Code value={code} onChange={digits} full={submit} />}
        {error && <Notice tone="bad">{error}</Notice>}
      </form>
    </Dialog>
  );
}
// The six digits of the authenticator app. `full` runs with the last one.
export function Code({ value, onChange, full, ...rest }) {
  return (
    <Input
      label="Mã 6 chữ số"
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      value={value}
      onChange={(v) => {
        const next = v.replace(/\D/g, "").slice(0, 6);
        onChange(next);
        if (next.length === 6 && next !== value) full?.(next);
      }}
      {...rest}
    />
  );
}

/* New releases */

const mine = document.querySelector('meta[name="build"]')?.content;
const listeners = new Set();
let newer = false;
function compare(build) {
  if (newer || !mine || !build || build === mine) return;
  newer = true;
  listeners.forEach((f) => f());
}
// True once the server runs a page that differs from this one.
export const useNewer = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => newer,
  );
