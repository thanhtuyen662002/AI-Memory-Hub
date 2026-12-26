// Who gets the next message.
import { useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Sparkles, UserRoundPlus } from "lucide-react";
import { AgentName } from "./agent-tags";
import { when } from "./feed";
import type { Account, View } from "./hub";
import { Mark, title } from "./marks";
import { handles } from "./mentions.mjs";
import { Popover, cx } from "./ui";

// On a PC the AIs are the programs installed there, not accounts on the VPS.
const programs: Account[] = Object.entries(handles)
  .filter(([id]) => id !== "test")
  .map(([id, name]) => ({ id, agent: id, tag: name, name }));
export const useRoster = (data?: View) =>
  useMemo(
    () => (data?.target && data.target !== "cloud" ? programs : (data?.accounts || []).filter((p) => p.enabled !== false)),
    [data?.target, data?.accounts],
  );

// What the owner should know before choosing somebody.
export function standing(p: Account): { text: string; tone: "" | "warn" | "bad" } {
  if (p.state === "login") return { text: "Cần đăng nhập lại", tone: "bad" };
  if (p.state === "blocked" || p.left === 0)
    return { text: "Hết hạn mức" + (p.reset && p.reset > Date.now() ? " đến " + when(p.reset) : ""), tone: "bad" };
  if (p.method === "api") return { text: "Tính phí theo lượt", tone: "" };
  if (p.left === undefined) return { text: "", tone: "" };
  return p.left <= 20 ? { text: "Sắp hết · còn " + p.left + "%", tone: "warn" } : { text: "Còn " + p.left + "%", tone: "" };
}

export function PeoplePicker({
  people,
  chosen,
  toggle,
  auto,
  connect,
  ordered,
}: {
  people: Account[];
  // In order. The first one leads.
  chosen: string[];
  toggle: (id: string) => void;
  auto: () => void;
  connect?: () => void;
  // On a computer they work one after another. This says who does when nobody is chosen.
  ordered?: string;
}) {
  const [open, show] = useState(false),
    button = useRef<HTMLButtonElement>(null);
  const names = chosen.map((id) => people.find((p) => p.id === id)).filter((p): p is Account => !!p);
  const text = names.length
    ? names
        .slice(0, 2)
        .map((p) => p.name)
        .join(", ") + (names.length > 2 ? " +" + (names.length - 2) : "")
    : "Tự động";
  return (
    <>
      <button
        ref={button}
        type="button"
        className={cx("tool", open && "on")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={"Người nhận: " + text}
        data-tip={open ? undefined : "Chọn AI nhận tin"}
        onClick={() => show(!open)}
      >
        {names.length ? names.slice(0, 3).map((p) => <Mark key={p.id} id={p.agent} />) : <Sparkles />}
        <span>
          <AgentName name={text} />
        </span>
        <ChevronDown className="chevron" />
      </button>
      {open && (
        <Popover
          anchor={button}
          close={(back) => {
            show(false);
            if (back) button.current?.focus();
          }}
          place="top-start"
          role="dialog"
          aria-label="Chọn AI nhận tin"
          className="picker"
        >
          <button type="button" className="option" role="checkbox" aria-checked={!names.length} onClick={auto}>
            <Sparkles />
            <span>
              <span>Tự động</span>
              <small>{ordered || "Hub chọn người phụ trách. Người đó tự gọi thêm AI khi cần."}</small>
            </span>
            <i className="radio" />
          </button>
          <p className="pickHint">
            {ordered ? "Làm lần lượt theo thứ tự chọn, tối đa 4." : "Chọn bao nhiêu cũng được, mọi người làm cùng lúc. Người đầu tiên phụ trách."}
          </p>
          {people.map((p) => {
            const at = chosen.indexOf(p.id),
              now = standing(p);
            return (
              <button
                key={p.id}
                type="button"
                className="option"
                role="checkbox"
                aria-checked={at >= 0}
                // Who has to sign in first refuses every message.
                disabled={at < 0 && ((!!ordered && names.length >= 4) || p.state === "login")}
                onClick={() => toggle(p.id)}
              >
                <Mark id={p.agent} />
                <span>
                  <span>
                    <AgentName name={p.name} />
                  </span>
                  {(title[p.agent] !== p.name || now.text) && (
                    <small>
                      {title[p.agent] !== p.name && title[p.agent]}
                      {title[p.agent] !== p.name && now.text && " · "}
                      <em className={now.tone}>{now.text}</em>
                    </small>
                  )}
                </span>
                <i className="check">{at >= 0 && (names.length > 1 ? at + 1 : <Check />)}</i>
              </button>
            );
          })}
          {connect && (
            <button type="button" className="option apart" onClick={() => (show(false), connect())}>
              <UserRoundPlus />
              <span>Quản lý tài khoản AI</span>
            </button>
          )}
        </Popover>
      )}
    </>
  );
}
