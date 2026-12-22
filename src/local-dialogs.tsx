// Dialogs that more than one page of a Hub on a PC opens.
import { useEffect, useState } from "react";
import { download } from "./hub";
import { account, hub } from "./this-pc";
import { Button, Dialog, Fold, Input, Notice, Secret, Segmented, Waiting } from "./ui";

export function Rename({ title, label, hint, max, name: old, save, close }: {
  title: string;
  label: string;
  hint?: string;
  max: number;
  name: string;
  save: (name: string) => Promise<unknown>;
  close: () => void;
}) {
  const [name, type] = useState(old),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function done() {
    wait(true);
    fail("");
    try {
      await save(name.trim());
      close();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <Dialog
      title={title}
      size="s"
      close={close}
      locked={busy}
      foot={
        <>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button kind="primary" type="submit" form="rename" busy={busy} disabled={!name.trim()}>
            Lưu tên
          </Button>
        </>
      }
    >
      <form
        id="rename"
        onSubmit={(e) => {
          e.preventDefault();
          void done();
        }}
      >
        <Input label={label} hint={hint} maxLength={max} value={name} error={error} onChange={type} data-focus />
      </form>
    </Dialog>
  );
}

/* Another PC of the same person, for the older personal Hub */

type Way = "file" | "vps" | "pack";
const ways: { value: Way; label: string; hint: string }[] = [
  { value: "file", label: "Bằng tệp kết nối", hint: "Chép một tệp nhỏ sang máy mới" },
  { value: "vps", label: "Qua VPS", hint: "Khi máy mới đã có khóa VPS" },
  { value: "pack", label: "Bằng gói đầy đủ", hint: "Có cả khóa giải mã. Máy mới cần khóa VPS" },
];
const unlike = "Hai mật khẩu chưa khớp.";
// The file is what nearly everybody needs. Before there is an account, only the
// full package works.
export function AddPc({ member, close }: { member: boolean; close: () => void }) {
  const [signed, know] = useState<boolean>(),
    [picked, take] = useState<Way>("file"),
    [password, type] = useState(""),
    [again, repeat] = useState(""),
    [steps, finish] = useState<string[]>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => void account("state").then((v) => know(!!v.email), (e) => fail(e.message)), []);
  const way = signed === false ? "pack" : picked;
  async function start() {
    if (!member && password !== again) return fail(unlike);
    wait(true);
    fail("");
    const open = "Trên máy mới, giải nén gói Windows rồi mở Open-Hub.vbs trong thư mục ops.";
    // Saves the file, and tells what to do with it.
    const carry = (name: string, data: string, secret: string) => {
      download(name, data);
      finish(["Chép tệp " + name + " vừa tải sang máy mới.", open, "Chọn Dùng tệp kết nối, chọn tệp đó rồi nhập " + secret + "."]);
    };
    const small = "Hub-may-ca-nhan.aimember",
      chosen = "mật khẩu bạn vừa đặt";
    try {
      if (member) carry(small, (await account("deviceFile")).file, "mật khẩu bạn dùng để đăng nhập Hub này");
      else if (way === "pack") carry("Memory-Hub.aimh", (await hub("settings", { action: "pair", pass: password })).data, chosen);
      else if (way === "file") carry(small, (await account("companion", { password })).file, chosen);
      else {
        const { device } = await account("prepareDirect", { password });
        finish([
          open,
          "Chọn Dùng khóa VPS rồi bấm Kiểm tra VPS.",
          "Chọn mã máy " + device + " rồi nhập " + chosen + ". Mã dùng một lần, trong 24 giờ.",
        ]);
      }
      type("");
      repeat("");
    } catch (e) {
      fail((e as Error).message);
    }
    wait(false);
  }
  if (steps)
    // The key makes it a new button, which takes the keyboard.
    return (
      <Dialog title="Làm tiếp trên máy mới" close={close} foot={<Button key="done" kind="primary" autoFocus onClick={close}>Xong</Button>}>
        <ol className="steps">
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        {way !== "vps" && (
          <Notice tone="warn" quiet>
            Giữ tệp và mật khẩu ở hai nơi khác nhau. Ai có cả hai sẽ đọc được dữ liệu của bạn.
          </Notice>
        )}
      </Dialog>
    );
  const secrets = (
    <>
      <Secret
        label="Mật khẩu cho máy mới"
        hint={"Từ 10 ký tự" + (signed ? ", khác mật khẩu của tài khoản." : ".")}
        autoComplete="new-password"
        maxLength={256}
        value={password}
        onChange={type}
        autoFocus
      />
      <Secret
        label="Nhập lại mật khẩu"
        autoComplete="new-password"
        maxLength={256}
        value={again}
        error={error === unlike ? error : ""}
        onChange={repeat}
      />
    </>
  );
  const ready = signed !== undefined && (member || (password.length > 9 && !!again));
  return (
    <Dialog
      title="Thêm máy Windows"
      close={close}
      locked={busy}
      foot={
        <>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          {signed === false ? (
            <Button kind="primary" onClick={() => (location.hash = "#settings/people")}>
              Tạo tài khoản
            </Button>
          ) : (
            <Button kind="primary" type="submit" form="addPc" busy={busy} disabled={!ready}>
              {way === "vps" ? "Cho phép ghép" : "Tải tệp"}
            </Button>
          )}
        </>
      }
    >
      {signed === undefined ? (
        error ? <Notice tone="bad">{error}</Notice> : <Waiting />
      ) : (
        <form
          id="addPc"
          className="folderForm"
          onSubmit={(e) => {
            e.preventDefault();
            void start();
          }}
        >
          <p>
            Máy mới dùng chung cuộc trò chuyện, ghi nhớ và dự án với máy này, nên chỉ thêm máy của chính bạn.
            {!signed && " Hãy tạo tài khoản quản trị trước, rồi bạn chỉ cần chép một tệp nhỏ sang máy mới."}
          </p>
          {signed ? (
            !member && (
              <>
                {secrets}
                <Fold title="Cách khác">
                  <Segmented cards label="Cách ghép" value={way} onChange={take} options={ways} />
                </Fold>
              </>
            )
          ) : (
            <Fold title="Không tạo tài khoản: dùng gói đầy đủ">
              <div className="folderForm">
                <p className="faint">Gói có cả khóa giải mã dữ liệu. Máy mới còn cần khóa VPS.</p>
                {secrets}
                <div className="acts">
                  <Button type="submit" busy={busy} disabled={!ready}>
                    Tải gói đầy đủ
                  </Button>
                </div>
              </div>
            </Fold>
          )}
          {error && error !== unlike && <Notice tone="bad">{error}</Notice>}
        </form>
      )}
    </Dialog>
  );
}
