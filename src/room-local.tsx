// Runs with the AI programs on this PC: fixed steps, one after another.
import { useRef, useState } from "react";
import { ListOrdered } from "lucide-react";
import type { Outgoing } from "./composer";
import type { View } from "./hub";
import { mentions } from "./mentions.mjs";
import { Check, IconButton, Popover, Segmented, ask } from "./ui";

export type Plan = { write: boolean; test: boolean; repair: boolean; after: "review" | "do" };
export const noPlan: Plan = { write: false, test: false, repair: false, after: "review" };

export function LocalTools({ plan, change, locked }: { locked?:string; plan: Plan; change: (p: Plan) => void }) {
  const [open, show] = useState(false),
    button = useRef<HTMLButtonElement>(null);
  const set = (next: Partial<Plan>) => change({ ...plan, ...next });
  return (
    <>
      <IconButton
        ref={button}
        label="Cách làm"
        on={open || plan.write || plan.test}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => show(!open)}
      >
        <ListOrdered />
      </IconButton>
      {open && (
        <Popover
          anchor={button}
          place="top-start"
          role="dialog"
          aria-label="Cách làm"
          className="tuning"
          close={(back) => {
            show(false);
            if (back) button.current?.focus();
          }}
        >
          <Segmented
            label="AI đi sau"
            showLabel
            value={plan.after}
            onChange={(after) => set({ after })}
            options={[
              { value: "review", label: "Phản biện" },
              { value: "do", label: "Làm tiếp" },
            ]}
          />
          <p className="faint">
            {plan.after === "review" ? "AI đi sau xem lại câu trả lời của AI trước." : "AI đi sau làm thêm từ câu trả lời của AI trước."}
          </p>
          {locked ? <p className="faint">{locked}</p> : <>
          <Check checked={plan.write} onChange={(write) => set({ write })} label="Cho Codex sửa tệp trong thư mục" />
          <Check checked={plan.test} onChange={(test) => set({ test })} label="Chạy kiểm thử ở bước cuối" />
          {plan.write && plan.test && (
            <Check checked={plan.repair} onChange={(repair) => set({ repair })} label="Tự sửa khi kiểm thử lỗi" hint="Tối đa 2 vòng" />
          )}
          </>}
        </Popover>
      )}
    </>
  );
}

// The run in the shape the programs on a PC understand, or an error to show.
export async function localRun(m: Outgoing, plan: Plan, data: View, id: string) {
  const parsed = mentions(m.text, []);
  if (parsed.error) throw Error(parsed.error);
  const tagged = parsed.steps.length > 0;
  const flow = tagged ? parsed.steps.map((s) => s.source) : m.people.length ? [...m.people] : ["codex", "antigravity"];
  const modes = tagged ? [] : flow.map((_, i) => (i ? plan.after : "do"));
  if (plan.test && flow.at(-1) !== "test") {
    if (flow.length > 3) throw Error("Mỗi lượt tối đa 4 bước, tính cả kiểm thử.");
    flow.push("test");
  }
  const write = plan.write && flow.includes("codex");
  if (write || flow.includes("test")) {
    if (!data.folder) throw Error("Chọn thư mục của dự án trong Cài đặt trước khi sửa tệp hoặc kiểm thử.");
    const yes = await ask({
      title: write ? "Cho Codex sửa tệp?" : "Chạy kiểm thử?",
      text: [write && "Codex được sửa tệp", flow.includes("test") && "Hub chạy mã của dự án"].filter(Boolean).join(", ") + " trong " + data.folder + ".",
      action: "Duyệt và chạy",
    });
    if (!yes) return;
  }
  return {
    id,
    target: data.target,
    models: data.models,
    folder: data.folder,
    text: m.text,
    flow,
    modes,
    // Nobody was named, so the Hub leaves out programs this PC does not have.
    ...(!tagged && !m.people.length && { auto: true }),
    profileIds: flow.map(() => null),
    exchange: "auto",
    tagged,
    context: true,
    write,
    approved: write || flow.includes("test"),
    repair: write && plan.repair && flow.includes("test"),
    file: m.file,
  };
}
