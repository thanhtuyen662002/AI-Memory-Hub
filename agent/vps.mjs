import { readFileSync, readdirSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { isIPv4 } from "node:net";
import { createHash } from "node:crypto";
import ssh2 from "ssh2";
const hash = (key) =>
  "SHA256:" +
  createHash("sha256").update(key).digest("base64").replace(/=+$/, "");
export function credentials(folder) {
  if (
    typeof folder !== "string" ||
    !/^[a-z]:\\/i.test(folder) ||
    folder.slice(2).includes(":") ||
    !lstatSync(folder).isDirectory()
  )
    throw Error("Chọn thư mục VPS trên máy này.");
  const names = readdirSync(folder);
  function read(pattern) {
    const found = names.filter((n) => pattern.test(n));
    if (found.length !== 1)
      throw Error(
        "Cần một khóa .key và một tệp thông tin VPS .txt trong thư mục.",
      );
    const path = join(folder, found[0]),
      stat = lstatSync(path);
    if (!stat.isFile() || stat.size > 32768)
      throw Error("Tệp VPS không hợp lệ.");
    return readFileSync(path);
  }
  const info = read(/vps.*\.txt$/i).toString("utf8");
  const ips = [
    ...new Set(Array.from(info.matchAll(/opc@([\d.]+)/g), (m) => m[1])),
  ];
  const pins = Array.from(info.matchAll(/SHA256:[\w+/]+/g), (m) => m[0]);
  if (
    ips.length !== 1 ||
    !isIPv4(ips[0]) ||
    pins.length !== 2 ||
    pins.some((p) => p.length !== 50)
  )
    throw Error(
      "Kiểm tra địa chỉ opc và hai dấu vân tay SHA256 trong tệp VPS.",
    );
  const buf = read(/\.key$/i);
  const privateKey = buf.toString("utf8");
  let key;
  try {
    key = ssh2.utils.parseKey(buf);
  } finally {
    buf.fill(0);
  }
  if (!key?.getPrivatePEM?.() || hash(key.getPublicSSH()) !== pins[1])
    throw Error("Khóa SSH không khớp với tệp thông tin VPS.");
  return { host: ips[0], key, privateKey, pin: pins[0] };
}

export function connect({ host, privateKey, pin, port = 22 }) {
  return new Promise((resolve, reject) => {
    const client = new ssh2.Client();
    let known,
      mismatch = false;
    const fail = () => {
      client.destroy();
      reject(
        Error(
          mismatch
            ? "Dấu vân tay VPS không khớp. Đã dừng kết nối."
            : "Không kết nối được VPS. Kiểm tra mạng và quyền SSH.",
        ),
      );
    };
    client
      .on("error", fail)
      .once("close", () => reject(Error("Kết nối VPS đã đóng.")));
    client.once("ready", () => {
      const run = (cmd, input = "", limit = 20000) =>
        new Promise((ok, bad) => {
          const fail = () => {
            clearTimeout(timer);
            bad(Error("Không thể liên lạc với dịch vụ Hub trên VPS."));
          };
          const timer = setTimeout(() => {
            fail();
            client.destroy();
          }, limit);
          client.exec(cmd, (err, ch) => {
            if (err) return fail();
            let data = "";
            ch.on("error", fail)
              .on("data", (b) => {
                data += b;
                if (data.length > 262144) {
                  fail();
                  client.destroy();
                }
              })
              .once("close", (code) => {
                clearTimeout(timer);
                if (code === 0) ok(data);
                else fail();
              });
            ch.stderr.resume();
            ch.end(input);
          });
        });
      resolve({ known, run, close: () => client.end() });
    });
    client.connect({
      host,
      port,
      username: "opc",
      privateKey,
      readyTimeout: 12000,
      algorithms: { serverHostKey: ["ssh-ed25519"] },
      hostVerifier: (raw) => {
        mismatch = hash(raw) !== pin;
        if (!mismatch) known = host + " ssh-ed25519 " + raw.toString("base64");
        return !mismatch;
      },
    });
  });
}
