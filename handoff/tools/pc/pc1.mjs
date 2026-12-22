import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { sample } from "./world.mjs";
import { run } from "./view.mjs";
// Settings of the Windows program: conversations, tools, this PC.
export function talk(home, id, n = 3) {
  const line = {
    codex: (i, role, text) => ({ timestamp: new Date().toISOString(), type: "response_item", payload: { type: "message", role, content: [{ type: role === "user" ? "input_text" : "output_text", text }] } }),
    claudecode: (i, role, text) => ({ type: role, uuid: "u" + i, timestamp: new Date().toISOString(), message: { role, content: text } }),
  }[id];
  for (let k = 0; k < n; k++) {
    const file = id === "codex"
      ? join(home, ".codex/sessions/2026/12/2" + k, "rollout-2026-12-2" + k + "T10-00-00-" + "0000000" + k + "-1111-4111-8111-111111111111.jsonl")
      : join(home, ".claude/projects/D--Web", "0000000" + k + "-2222-4222-8222-222222222222.jsonl");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, [["user", "Viết giúp mình hàm tính tổng giỏ hàng số " + k], ["assistant", "Đây là hàm total."]].map(([r, t], i) => JSON.stringify(line(k * 10 + i, r, t))).join("\n") + "\n");
  }
}
if (import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop()))
  await run(sample, async (w, v) => {
    const { pc } = w;
    talk(pc.home, "codex");
    talk(pc.home, "claudecode", 5);
    const { url } = await pc.open();
    const p = await v.page(url);
    await p.getByText("Mọi thứ đã khớp").waitFor();
    await p.getByRole("button", { name: "Cài đặt" }).click();
    const nav = p.getByRole("navigation", { name: "Các mục cài đặt" });
    console.log((await nav.innerText()).split("\n").join(" | "));
    await nav.getByRole("button", { name: "Hội thoại trên máy này" }).click();
    await p.getByRole("switch", { name: "Lưu hội thoại Codex" }).waitFor();
    await v.all(p, "sources-pc");
    // Turn one on with the whole history, in another project.
    await p.getByRole("switch", { name: "Lưu hội thoại Codex" }).click();
    await p.getByRole("button", { name: "Bắt đầu lưu" }).waitFor();
    await v.all(p, "sources-begin", { large: [1440], tall: 844 });
    await p.getByRole("radio", { name: /Cả lịch sử cũ/ }).click();
    await p.getByRole("button", { name: "Bắt đầu lưu" }).click();
    await p.locator(".toast", { hasText: "Đang lưu Codex vào" }).waitFor();
    await p.getByText(/6 tin/).waitFor();
    await v.shot(p, "sources-on");
    console.log(JSON.stringify(pc.hub.inbox.settings.codex, (k, x) => (k === "offsets" ? undefined : x)));
    console.log(pc.hub.log.pending);
    // Another place for it, and what stays behind.
    await p.getByRole("button", { name: "Đổi nơi lưu hoặc lấy lịch sử cũ · Codex" }).click();
    await p.getByRole("button", { name: "Lưu thay đổi" }).waitFor();
    await p.getByRole("dialog").last().getByRole("button", { name: /Lưu vào dự án/ }).or(p.getByRole("combobox", { name: "Lưu vào dự án" })).first().click();
    await p.locator(".popover").getByText("Website bán hàng").first().click();
    await v.shot(p, "sources-change");
    await p.getByRole("button", { name: "Lưu thay đổi" }).click();
    await p.locator(".toast", { hasText: "Đang lưu Codex vào Website bán hàng." }).waitFor();
    await p.getByRole("switch", { name: "Lưu hội thoại Codex" }).click();
    await p.getByText("Đã dừng lưu Codex.").waitFor();
    console.log((await p.locator("li.line", { hasText: "Codex" }).first().innerText()).replaceAll("\n", " | "));
    await p.getByRole("switch", { name: "Lưu hội thoại Codex" }).click();
    await p.getByText("Đang lưu tiếp Codex.").waitFor();
    // The window reader, as an experiment.
    await p.getByText("Thử nghiệm: đọc cửa sổ").click();
    await v.shot(p, "sources-window");
    await nav.getByRole("button", { name: "Công cụ AI trên máy" }).click();
    await p.getByText("Bản 0.98.0").waitFor();
    await v.all(p, "tools-pc");
    console.log(pc.asked.filter((a) => a.id.startsWith("settings/") && a.id !== "settings/state").map(({ id, op, action, ...a }) => id + " " + JSON.stringify(a)));
  });
