// Every request this website makes, the one box that asks for the password, and
// what its forms share.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { derive, unlock } from "./crypto.mjs";
import { Button, Dialog, Input, Notice, Secret } from "../src/ui";

// The session stays in here. No other script can read its id.
let me = null,
  ended = null;
export function attach(session, end) {
  me = session;
  ended = end;
}

const offline = "Chưa kết nối được máy chủ. Hãy kiểm tra mạng và thử lại.";
// For a reply without a text of ours, as during a restart.
const refusal = (status) =>
  status === 413
    ? "Nội dung quá dài."
    : status > 501 && status < 505
      ? "Máy chủ đang khởi động lại. Hãy thử lại sau ít giây."
      : "Máy chủ chưa nhận yêu cầu này. Hãy tải lại trang rồi thử lại.";
export const isDownload = (op) => op === "windowsInstaller" || op === "codexInstaller";
async function send(op, args, sid, signal) {
  const stop = new AbortController(),
    timer = setTimeout(() => stop.abort(), op === "hub" ? 50000 : 25000);
  // Whoever asked may not need the answer any more.
  const cut = () => stop.abort();
  signal?.addEventListener("abort", cut);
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
    if (!r) throw Object.assign(Error(offline), { network: !signal?.aborted });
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
      network: !signal?.aborted && (r.ok || [502,503,504].includes(r.status)),
      confirm: v?.confirm,
      needCode: v?.needCode,
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cut);
  }
}
// Some operations need the password again. Ask for it here, then repeat them.
export async function api(op, args = {}, sid = me?.sid, signal) {
  for (let asked = false; ; asked = true)
    try {
      return await send(op, args, sid, signal);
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
    [code, digits] = useState("");
  const id = useId(),
    { form, busy, fail, field, problem, run } = useForm();
  // Closed without an answer, in whatever way: the waiting request fails.
  useEffect(() => () => want.stop(Error("Chưa xác nhận mật khẩu nên chưa thực hiện.")), []);
  function submit(code) {
    if (!text) return fail("Hãy nhập mật khẩu.", "password");
    if (want.needCode && code.length < 6) return fail("Hãy nhập đủ 6 chữ số.", "code");
    let keys;
    run(
      async () => {
        keys = await derive(text, me.salt, me.email);
        await api("confirm", { proof: keys.proof, code });
        want.done();
        close();
      },
      (e) => {
        // A refused code never works again. After a lost connection it still may.
        if (e.status) digits("");
        // One of the two was wrong. The right password opens the data of the account.
        if (e.status === 403)
          return unlock(keys.wrap, me).then(
            () => "code",
            () => "password",
          );
      },
    );
  }
  return (
    <Dialog
      title="Xác nhận mật khẩu"
      size="s"
      close={close}
      foot={
        <>
          <Button onClick={close}>Hủy</Button>
          <Button type="submit" form={id} kind="primary" busy={busy}>
            Xác nhận
          </Button>
        </>
      }
    >
      <p>
        Để an toàn, hãy nhập lại mật khẩu của <b>{me.email}</b>.
      </p>
      <form
        id={id}
        ref={form}
        className="authFields"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit(code);
        }}
      >
        <input hidden readOnly autoComplete="username" value={me.email} />
        <Secret
          data-focus
          label="Mật khẩu"
          autoComplete="current-password"
          maxLength={256}
          value={text}
          {...field("password", type)}
        />
        {want.needCode && <Code value={code} full={submit} {...field("code", digits)} />}
        {problem}
      </form>
    </Dialog>
  );
}

/* Forms */

// What is wrong stands at the field it is about, with the cursor there, until
// the person types again. Anything else stands above the button.
export function useForm() {
  const form = useRef(null),
    [wrong, set] = useState(null),
    [busy, wait] = useState(false);
  useEffect(() => {
    const input = wrong?.at && form.current?.elements[wrong.at];
    input?.focus();
    input?.select();
  }, [wrong]);
  const fail = (text, at) => set(text ? { text, at: form.current?.elements[at] && at } : null);
  return {
    form,
    busy,
    fail,
    field: (name, change) => ({
      name,
      error: wrong?.at === name && wrong.text,
      onChange(value) {
        set(null);
        change(value);
      },
    }),
    problem: wrong && !wrong.at && <Notice tone="bad">{wrong.text}</Notice>,
    // `about` names the field of an error, if it is about one.
    async run(job, about) {
      if (busy) return;
      wait(true);
      set(null);
      try {
        await job();
      } catch (e) {
        fail(e.message, await about?.(e));
      } finally {
        wait(false);
      }
    },
  };
}
// The six digits of the authenticator app. `full` runs with the last one.
export function Code({ value, onChange, full, ...rest }) {
  return (
    <Input
      label="Mã 6 chữ số"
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
