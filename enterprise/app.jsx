// The website around the room: who is signed in, and when the page locks.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ShieldCheck, Users } from "lucide-react";
import { App } from "../src/main";
import { forgetDrafts } from "../src/room-state";
import { connectRoom, currentProject, rememberProject } from "../src/transport";
import { ask, Button, Notice, Overlays } from "../src/ui";
import { api, attach, isDownload, PasswordBox, useNewer } from "./api";
import { Activate, Connect, forget, Login, remembered, Resume } from "./login";
import { Members } from "./members";
import { RescueCode, Security } from "./security";
import "./fonts.css";
import "./auth.css";

const ticket = new URLSearchParams(location.hash.slice(1)).get("invite");
// The Hub on this PC asks to be connected. The answer only goes back to this PC.
let machine = caller();
function caller() {
  const [, port, back, challenge, label] =
    location.hash.match(/^#connect=(\d{4,5})\.([a-f0-9]{64})\.([a-f0-9]{64})\.(.{0,160})$/) || [];
  if (!(port >= 1024 && port <= 65535)) return null;
  let name = "";
  try {
    name = decodeURIComponent(label).replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 48);
  } catch {}
  return { port, back, challenge, name };
}
// Nothing secret stays in the address bar.
if (!/^#(work|settings|tree|knowledge|sources|hybrid|overview|simulate|server)(\/|$)/.test(location.hash))
  history.replaceState(null, "", "/");
// A link pasted into an open tab only changes the part after "#".
addEventListener("hashchange", () => {
  if (/^#(invite|connect)=/.test(location.hash)) location.reload();
});

const root = createRoot(document.getElementById("root"));
const show = (page) =>
  root.render(
    <>
      {page}
      <NewRelease />
    </>,
  );

let me = null,
  // Where a locked person was, for when they are back.
  place = null;
function enter(user) {
  if (place?.email !== user.email) {
    forgetDrafts();
    place = null;
  }
  me = user;
  working = false;
  touched = Date.now();
  attach(user, () => lock("Phiên đã kết thúc. Hãy đăng nhập lại."));
  connectRoom(async (op, args, signal) => {
    if (isDownload(op)) return api(op, {}, user.sid);
    const v = await api("hub", { data: { ...args, op } }, user.sid, signal);
    if (op === "view") watch(v);
    return v;
  }, user.remember);
  if (place) {
    rememberProject(place.project);
    history.replaceState(null, "", place.hash || "/");
  }
  if (user.rescued) history.replaceState(null, "", "#settings/security");
  place = null;
  open();
}
const open = () =>
  show(
    machine ? (
      <>
        <Connect
          me={me}
          machine={machine}
          leave={() => {
            machine = null;
            open();
          }}
        />
        <PasswordBox me={me} />
        <Overlays />
      </>
    ) : (
      <Home user={me} />
    ),
  );
const signIn = (more) => show(<Login machine={machine} enter={enter} {...more} />);
const resume = (saved) =>
  show(
    <Resume
      saved={saved}
      enter={enter}
      login={(text) => signIn({ email: saved.email, remember: true, note: text && { text } })}
    />,
  );
// Nothing of the person stays on the page.
function leave() {
  forget(me.sid);
  me = null;
  attach();
  connectRoom();
  history.replaceState(null, "", "/");
}
function lock(text, tone) {
  // A second reason to lock may arrive while the page is locked already.
  if (me) {
    const { email, remember } = me;
    if (document.querySelector(".editor textarea")?.value.trim()) text += " Tin nhắn đang gõ vẫn còn.";
    place = { email, remember, hash: location.hash, project: currentProject() };
    leave();
  }
  // Another tab of this browser may have signed in again meanwhile.
  const saved = remembered();
  if (saved?.email === place.email) resume(saved);
  else signIn({ email: place.email, remember: place.remember, note: { text, tone } });
}
function goodbye() {
  leave();
  place = null;
  forgetDrafts();
  signIn();
}
const typed = () => [...document.querySelectorAll("textarea")].some((x) => x.value.trim());
async function signOut() {
  if (
    typed() &&
    !(await ask({ title: "Đăng xuất?", text: "Nội dung đang gõ sẽ mất.", action: "Đăng xuất", danger: true }))
  )
    return;
  api("logout").catch(() => {});
  goodbye();
}

/* A browser that is not remembered locks when nobody uses it */

let touched = 0,
  working = false;
const idle = () => me && !me.remember && Date.now() - touched >= 1800000;
function rest() {
  api("logout").catch(() => {});
  lock("Đã khóa sau 30 phút không dùng. Đăng nhập để tiếp tục.");
}
function touch() {
  if (idle()) rest();
  else touched = Date.now();
}
for (const e of ["pointerdown", "keydown", "input", "scroll"])
  addEventListener(e, touch, { capture: true, passive: true });
setInterval(() => idle() && rest(), 15000);
// AIs at work are somebody waiting for them. The list only comes when it changes.
function watch(v) {
  if (v.tasks) working = v.tasks.some((t) => t.state === "working" || t.state === "remote");
  if (working) touched = Date.now();
}
addEventListener("pagehide", () => {
  if (me && !me.remember) goodbye();
});

function Home({ user }) {
  const [mfa, setMfa] = useState(user.mfa),
    // A new recovery code. It is above the settings, so closing those cannot lose it.
    [code, showCode] = useState("");
  const turnedOn = (rescue) => {
    setMfa(true);
    showCode(rescue);
  };
  return (
    <>
      <App
        me={{
          email: user.email,
          team: user.team,
          out: { label: "Đăng xuất", run: signOut },
          parts: [
            {
              value: "security",
              label: "Bảo mật",
              icon: <ShieldCheck />,
              body: (
                <Security
                  me={user}
                  {...{ mfa, setMfa, turnedOn, showCode }}
                  changed={() => lock("Đã đổi mật khẩu. Đăng nhập bằng mật khẩu mới.", "good")}
                />
              ),
            },
            ...(user.role === "admin"
              ? [
                  {
                    value: "members",
                    label: "Thành viên",
                    icon: <Users />,
                    body: <Members me={user} mfa={mfa} turnedOn={turnedOn} />,
                  },
                ]
              : []),
          ],
        }}
      />
      {code && <RescueCode code={code} email={user.email} close={() => showCode("")} />}
      <PasswordBox me={user} />
    </>
  );
}

function NewRelease() {
  const newer = useNewer(),
    [hidden, hide] = useState(false);
  async function reload() {
    const lost = me
      ? [!me.remember && "Bạn sẽ phải đăng nhập lại.", !me.remember && typed() && "Nội dung đang gõ sẽ mất."].filter(Boolean)
      : [];
    if (!lost.length || (await ask({ title: "Tải lại trang?", text: lost.join(" "), action: "Tải lại" })))
      location.reload();
  }
  return (
    newer &&
    !hidden && (
      <div className="newRelease">
        <Notice
          close={() => hide(true)}
          action={
            <Button size="s" onClick={reload}>
              Tải lại
            </Button>
          }
        >
          Có bản mới
        </Notice>
      </div>
    )
  );
}

function start(email) {
  const saved = remembered();
  if (saved) resume(saved);
  else signIn({ email });
}
if (ticket) show(<Activate ticket={ticket} enter={enter} leave={start} />);
else start();
