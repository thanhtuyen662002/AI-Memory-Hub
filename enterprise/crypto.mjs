const utf = new TextEncoder();
const raw = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function encode(buf) {
  const data = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < data.length; i += 16384)
    s += String.fromCharCode(...data.subarray(i, i + 16384));
  return btoa(s);
}
const aes = (bytes) =>
  crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
export async function derive(password, salt, email) {
  const input = await crypto.subtle.importKey(
    "raw",
    utf.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const seed = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: utf.encode("finora-v1/" + email + "/" + salt),
      iterations: 600000,
    },
    input,
    256,
  );
  const base = await crypto.subtle.importKey("raw", seed, "HKDF", false, [
    "deriveBits",
  ]);
  const bits = (info) =>
    crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: utf.encode(salt),
        info: utf.encode(info),
      },
      base,
      256,
    );
  return {
    proof: Array.from(new Uint8Array(await bits("login")), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join(""),
    wrap: await aes(await bits("wrap")),
  };
}
export async function seal(key, context, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: utf.encode(JSON.stringify(context)),
    },
    key,
    utf.encode(JSON.stringify(data)),
  );
  const both = new Uint8Array(body.byteLength + 12);
  both.set(iv);
  both.set(new Uint8Array(body), 12);
  return encode(both);
}
export async function read(key, context, blob) {
  const bytes = raw(blob);
  const result = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: bytes.slice(0, 12),
      additionalData: utf.encode(JSON.stringify(context)),
    },
    key,
    bytes.slice(12),
  );
  return JSON.parse(new TextDecoder().decode(result));
}
const curve = { name: "ECDH", namedCurve: "P-256" };
export async function createVault(wrap, email) {
  const pair = await crypto.subtle.generateKey(curve, true, ["deriveKey"]);
  const pub = encode(await crypto.subtle.exportKey("raw", pair.publicKey));
  const wrapped = await seal(wrap, ["vault", email, pub], {
    key: encode(crypto.getRandomValues(new Uint8Array(32))),
    privateKey: await crypto.subtle.exportKey("jwk", pair.privateKey),
  });
  return { pub, wrapped };
}
export async function unlock(wrap, { email, pub, wrapped }) {
  return usable(await read(wrap, ["vault", email, pub], wrapped));
}
// Seal the vault for one remembered device. The browser keeps the result and
// the server keeps the key, so neither can open the vault without the other.
export async function keepOnDevice(wrap, { email, pub, wrapped, sid, device }) {
  const data = await read(wrap, ["vault", email, pub], wrapped);
  return seal(await aes(raw(device)), ["device", email, sid], data);
}
export async function openOnDevice(body, { email, sid, device }) {
  return usable(await read(await aes(raw(device)), ["device", email, sid], body));
}
async function usable(data) {
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    data.privateKey,
    curve,
    false,
    ["deriveKey"],
  );
  const peer = async (publicKey) =>
    crypto.subtle.deriveKey(
      {
        name: "ECDH",
        public: await crypto.subtle.importKey(
          "raw",
          raw(publicKey),
          curve,
          false,
          [],
        ),
      },
      privateKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  return { vault: await aes(raw(data.key)), peer };
}

export async function changePassword(oldPassword, nextPassword, user, oldSalt) {
  const { wrap, proof } = await derive(oldPassword, oldSalt, user.email);
  const context = ["vault", user.email, user.pub];
  const plain = await read(wrap, context, user.wrapped).catch(() => {
    throw Error("Mật khẩu hiện tại chưa đúng.");
  });
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const next = await derive(nextPassword, salt, user.email);
  const wrapped = await seal(next.wrap, context, plain);
  await unlock(next.wrap, { ...user, wrapped });
  return { proof, salt, wrapped, next: next.proof };
}
