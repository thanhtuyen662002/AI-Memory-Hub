import { account, authenticate, enroll, checkProfile } from "./member.mjs";
import { credentials, connect } from "./vps.mjs";
import { randomBytes } from "node:crypto";
import ssh2 from "ssh2";
import {
  recoveryStore,
  revision,
  unwrapVault,
  verifyVault,
} from "./vault-recovery.mjs";

// This program is constant. Account proofs go over stdin. The relay bearer
// credential never leaves the VPS. No user input becomes a shell argument.
const rpc = `/opt/ai-memory-hub/node/bin/node -e '
const {execFileSync}=require("node:child_process");
const {readFileSync,existsSync}=require("node:fs");
const {body,member,token}=JSON.parse(readFileSync(0,"utf8"));
const a=JSON.parse(body);
const headers=member?{"X-Hub-Person":a.id,Authorization:"Member "+(token||"")}:
{Authorization:"Bearer "+execFileSync("sudo",["-n","cat","/etc/memory-hub-m0/access"],{encoding:"utf8"}).trim()};
fetch("http://127.0.0.1:47831/api/account",{method:"POST",body,headers,redirect:"error",signal:AbortSignal.timeout(8000)}).then(async r=>{
 const value=await r.json();
 if(r.ok && a.op==="owner")value.email=!!value.email;
 if(r.ok && a.op==="list"){
  const path="/home/aimh-link/.ssh/authorized_keys";
  const keys=execFileSync("sudo",["-n","flock","-s","-w","8","/home/aimh-link/.ssh","bash","-ec","if [[ -f "+path+" ]]; then cat "+path+"; fi"],{encoding:"utf8"});
  value.members=value.members.filter(m=>m.email==="may-"+m.id.slice(0,12)+"@device.local"&&!keys.includes("aimh-"+m.id));
 }
 process.stdout.write(JSON.stringify({status:r.status,value}));
})'`;
// Serialize claims across laptops. Never replace an existing authorized key.
// Rollback is conditional on this exact public key.
const grant = `sudo -n flock -w 8 /home/aimh-link/.ssh bash -ec '
read -r id pub action
[[ "$action" == remove || "$action" == add ]]
[[ "$id" =~ ^[a-f0-9-]{36}$ && "$pub" =~ ^[A-Za-z0-9+/]{68}$ ]]
file=/home/aimh-link/.ssh/authorized_keys
if [[ "$action" == remove ]]; then
  grep -Fq -- " $pub aimh-$id" "$file" || exit 0
  pub=remove
elif [[ -e "$file" ]]; then
  if grep -Fq -- " aimh-$id" "$file"; then exit 1; else [[ $? == 1 ]]; fi
fi
bash /opt/ai-memory-hub/current/server/authorize.sh <<< "$id $pub"'`;

export async function remote(config) {
  const client = await connect(config);
  const call = (member, token) => async (path, body) => {
    if (path !== "/api/account") throw Error("Địa chỉ không hợp lệ.");
    const { status, value } = JSON.parse(
      await client.run(rpc, JSON.stringify({ body, member, token })),
    );
    return Response.json(value, { status });
  };
  return {
    ip: config.host,
    known: client.known,
    store: recoveryStore(client),
    close: client.close,
    reconnect: () => remote(config),
    admin: call(false),
    member: (token) => call(true, token),
    authorize: (id, pub, action = "add") =>
      client.run(grant, [id, pub, action].join(" ") + "\n"),
  };
}
const ready = (m) =>
  m.active &&
  !m.disabled &&
  m.expires > Date.now() &&
  /^[a-f0-9-]{36}$/.test(m.id) &&
  m.email === "may-" + m.id.slice(0, 12) + "@device.local";
export async function inspect(vps) {
  const registered = !!(await account(vps.admin, { op: "owner" })).email;
  const pending = registered
    ? (await account(vps.admin, { op: "list" })).members.filter(ready)
    : [];
  const record = registered ? await vps.store() : null;
  return {
    registered,
    pending: pending.map((m) => m.id),
    recovery: record !== null,
    revision: revision(record),
  };
}
export async function pairDirect(base, vps, a, save = enroll) {
  checkProfile(base);
  const {
    registered,
    pending,
    recovery,
    revision: version,
  } = await inspect(vps);
  const separate = a.mode === "separate";
  const restore = a.mode === "recover";
  if (separate && process.env.AIMH_PRIMARY === "1")
    throw Error("Cửa sổ này chỉ dùng để ghép với dữ liệu chung.");
  const valid = (p) =>
    typeof p === "string" && p.length >= 10 && p.length <= 256;
  if (!valid(a.password) || a.password !== a.repeat)
    throw Error("Kiểm tra hai lần nhập mật khẩu máy (10–256 ký tự).");
  const pair = ssh2.utils.generateKeyPairSync("ed25519");
  const pub = pair.public.split(" ")[1];
  let invite, restored;
  if (restore) {
    if (!recovery || a.revision !== version)
      throw Error("Khôi phục đã tắt hoặc thay đổi. Hãy kiểm tra lại VPS.");
    if (a.recoveryPassword === a.password)
      throw Error("Dùng mật khẩu máy khác mật khẩu khôi phục.");
    const raw = await vps.store();
    if (revision(raw) !== version)
      throw Error("Bản khóa đã thay đổi. Kiểm tra lại VPS.");
    const vault = await unwrapVault(vps.known, a.recoveryPassword, raw);
    const unchanged = async () => {
      if ((await vps.store()) !== raw)
        throw Error("Quyền khôi phục đã thay đổi. Đã dừng ghép máy.");
    };
    await unchanged();
    restored = {
      vault,
      verify: async (call) => {
        await verifyVault(call, vault);
        await unchanged();
      },
    };
    invite = await account(vps.admin, { op: "companion" });
  } else if (separate) {
    if (
      a.consent !== true ||
      typeof a.email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email) ||
      a.email.length > 160 ||
      !valid(a.adminPassword) ||
      a.password === a.adminPassword
    )
      throw Error(
        "Nhập email, đánh dấu đồng ý tạo dữ liệu riêng và dùng hai mật khẩu khác nhau, từ 10 ký tự.",
      );
    if (
      a.registered !== registered ||
      (!registered && a.adminPassword !== a.adminRepeat)
    )
      throw Error("Kiểm tra mật khẩu quản trị và trạng thái đăng ký VPS.");
    await authenticate(vps.admin, {
      op: registered ? "login" : "register",
      email: a.email,
      password: a.adminPassword,
    });
    invite = await account(vps.admin, {
      op: "invite",
      email: "laptop-" + randomBytes(8).toString("hex") + "@device.local",
    });
  } else {
    if (a.mode !== "primary" || !pending.includes(a.id))
      throw Error(
        "Quyền ghép đã hết hạn, bị khóa hoặc đã dùng. Hãy kiểm tra lại VPS.",
      );
    invite = { id: a.id, email: "may-" + a.id.slice(0, 12) + "@device.local" };
    // Verify the password and authenticated vault envelope before binding SSH.
    const proof = await authenticate(
      vps.member(),
      { op: "login", email: invite.email, password: a.password },
      invite.id,
    );
    await account(vps.member(proof.access), { op: "logout", id: invite.id });
  }
  try {
    await vps.authorize(invite.id, pub);
    await save(
      base,
      JSON.stringify({
        ...invite,
        kind: "company-v1",
        ip: vps.ip,
        known: vps.known,
        link: Buffer.from(pair.private).toString("base64"),
      }),
      a.password,
      separate || restore ? "register" : "login",
      separate ? "separate" : "primary",
      restored,
    );
  } catch (e) {
    const cleanup = async (link) => {
      await link.authorize(invite.id, pub, "remove");
      if (separate || restore)
        await account(link.admin, { op: "cancel", id: invite.id }).catch(() =>
          account(link.admin, { op: "disable", id: invite.id }),
        );
    };
    try {
      await cleanup(vps);
    } catch {
      let retry;
      try {
        retry = await vps.reconnect();
        await cleanup(retry);
      } catch {
        throw Error(
          "Mất kết nối khi ghép. Kiểm tra và khóa " +
            invite.email +
            " trong Tài khoản trước khi thử lại.",
        );
      } finally {
        retry?.close();
      }
    }
    throw e;
  }
}

export function directSession(
  base,
  open = remote,
  read = credentials,
  primaryOnly = process.env.AIMH_PRIMARY === "1",
) {
  let inspected,
    attempts = 0,
    blockedUntil = 0,
    busy = false;
  return async (op, a) => {
    if (busy) throw Error("Đang xử lý ghép máy.");
    busy = true;
    try {
      checkProfile(base);
      if (op === "inspect") inspected = null;
      const config = read(a.folder);
      const identity = JSON.stringify([
        config.host,
        config.pin,
        config.key.getPublicSSH().toString("base64"),
      ]);
      if (
        op !== "inspect" &&
        (!inspected ||
          inspected.identity !== identity ||
          inspected.until < Date.now())
      )
        throw Error("Hãy kiểm tra lại VPS trước khi ghép.");
      const vps = await open(config);
      try {
        if (op === "inspect") {
          const result = await inspect(vps);
          inspected = {
            identity,
            until: Date.now() + 300000,
            revision: result.revision,
          };
          return {
            ...result,
            ip: config.host,
            pin: config.pin,
            primaryOnly,
          };
        }
        if (op !== "direct") throw Error("Yêu cầu không hợp lệ.");
        if (primaryOnly && a.mode === "separate")
          throw Error("Cửa sổ này chỉ dùng để ghép với dữ liệu chung.");
        if (a.mode === "recover") {
          if (blockedUntil > Date.now())
            throw Error("Quá nhiều lần thử. Vui lòng đợi 5 phút.");
          a.revision = inspected.revision;
        }
        try {
          await pairDirect(base, vps, a);
        } catch (e) {
          if (a.mode === "recover" && ++attempts >= 5) {
            blockedUntil = Date.now() + 300000;
            attempts = 0;
          }
          if (
            a.mode === "separate" &&
            a.registered === false &&
            a.consent === true &&
            (await account(vps.admin, { op: "owner" })
              .then((r) => !!r.email)
              .catch(() => false))
          )
            throw Error(
              "VPS đã có quản trị viên. Chọn Kiểm tra VPS và đăng nhập lại để hoàn tất. " +
                (e.message.startsWith("Mất kết nối khi ghép") ? e.message : ""),
            );
          throw e;
        }
        inspected = null;
        return { ok: true };
      } finally {
        vps.close();
      }
    } finally {
      busy = false;
    }
  };
}
