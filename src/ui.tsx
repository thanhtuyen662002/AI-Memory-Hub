// The Hub's own controls. Screens never use a browser's default select,
// checkbox, dialog, tooltip or confirm box.
import {
  Component,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Check as Tick,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Copy as CopyIcon,
  Eye,
  EyeOff,
  FileUp,
  Info,
  LoaderCircle,
  Search as SearchIcon,
  TriangleAlert,
  X,
} from "lucide-react";

export const cx = (...names: (string | false | null | undefined)[]) =>
  names.filter(Boolean).join(" ");
export type Tone = "info" | "good" | "warn" | "bad";

/* Buttons */

export function Spinner({ label }: { label?: string }) {
  return (
    <LoaderCircle
      className="spinner"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    />
  );
}
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: "plain" | "primary" | "quiet" | "danger";
  size?: "s" | "m";
  icon?: ReactNode;
  busy?: boolean;
  wide?: boolean;
  ref?: RefObject<HTMLButtonElement | null>;
};
export function Button({
  kind = "plain",
  size = "m",
  icon,
  busy,
  wide,
  className,
  children,
  disabled,
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={cx("btn", kind, size === "s" && "small", wide && "wide", className)}
      // A busy one keeps the focus. The browser takes it from a disabled one.
      disabled={disabled && !busy}
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      onClick={busy ? (e) => e.preventDefault() : onClick}
      {...rest}
    >
      {busy ? <Spinner /> : icon}
      {children && <span>{children}</span>}
    </button>
  );
}
// An icon alone always has a name for a screen reader and a tooltip for others.
export function IconButton({
  label,
  tip,
  size = "m",
  on,
  className,
  children,
  ...rest
}: Omit<ButtonProps, "kind" | "icon" | "busy" | "wide"> & {
  label: string;
  tip?: string;
  on?: boolean;
}) {
  return (
    <button
      type="button"
      className={cx("iconBtn", size === "s" && "small", on && "on", className)}
      aria-label={label}
      data-tip={tip ?? label}
      {...rest}
    >
      {children}
    </button>
  );
}

/* Floating layer: menus, lists and pickers. It sits in the top layer, so no
   scroll area or dialog can cut it off. */

type Place = "bottom-start" | "bottom-end" | "top-start" | "top-end";
export function Popover({
  anchor,
  close,
  place = "bottom-start",
  fit,
  className,
  children,
  ...rest
}: {
  anchor: RefObject<HTMLElement | null>;
  close: (refocus: boolean) => void;
  place?: Place;
  // As wide as the control that opened it, or wider when that is too narrow to read.
  fit?: boolean;
  className?: string;
  children: ReactNode;
  id?: string;
  role?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-multiselectable"?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const shut = useRef(close);
  shut.current = close;
  useLayoutEffect(() => {
    const el = box.current!,
      from = anchor.current;
    if (!from) return;
    el.showPopover();
    // A menu and a small window take the keyboard, and only what is shown can.
    if (rest.role === "menu") el.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    if (rest.role === "dialog") {
      const first = el.querySelector<HTMLElement>("input, button, textarea");
      (first && !(first.matches("input") && matchMedia("(pointer: coarse)").matches) ? first : el).focus({ preventScroll: true });
    }
    const settle = () => {
      const a = from.getBoundingClientRect(),
        gap = 6,
        edge = 8;
      el.style.minWidth = fit ? Math.min(a.width, innerWidth - edge * 2) + "px" : "";
      el.style.maxWidth = a.width > 260 ? el.style.minWidth : "";
      el.style.maxHeight = "";
      const { height } = el.getBoundingClientRect();
      const below = innerHeight - a.bottom - gap - edge,
        above = a.top - gap - edge;
      const wants = place.startsWith("top") ? "top" : "bottom";
      const up = wants === "top" ? above >= height || above > below : below < height && above > below;
      el.style.maxHeight = Math.min(innerHeight - 2 * edge, Math.max(120, up ? above : below)) + "px";
      // A scrollbar can change the width after the height is limited.
      const {width: finalWidth, height: tall} = el.getBoundingClientRect();
      const left = place.endsWith("end") ? a.right - finalWidth : a.left;
      el.style.left = Math.max(edge, Math.min(left, innerWidth - finalWidth - edge)) + "px";
      const top = up ? a.top - gap - tall : a.bottom + gap;
      el.style.top = Math.max(edge, Math.min(top, innerHeight - tall - edge)) + "px";
    };
    settle();
    const outside = (e: Event) => {
      const t = e.target as Node;
      if (!el.contains(t) && !from.contains(t)) shut.current(false);
    };
    // Close this layer only, never the dialog underneath, and first the list that is open inside it.
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || el.querySelector(".popover")) return;
      e.preventDefault();
      e.stopPropagation();
      shut.current(true);
    };
    const scrolled = (e: Event) => {
      if (!el.contains(e.target as Node)) settle();
    };
    const grown = new ResizeObserver(settle);
    grown.observe(el);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key, true);
    addEventListener("resize", settle);
    addEventListener("scroll", scrolled, true);
    return () => {
      grown.disconnect();
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key, true);
      removeEventListener("resize", settle);
      removeEventListener("scroll", scrolled, true);
    };
  }, [anchor, place, fit]);
  return (
    <div ref={box} popover="manual" tabIndex={-1} className={cx("popover", className)} {...rest}>
      {children}
    </div>
  );
}

export type Choice<T extends string = string> = {
  value: T;
  label: string;
  hint?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
};
// Typing the first letters jumps to an option, without tone marks.
const plain = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");

export function Select<T extends string>({
  label,
  hideLabel,
  hint,
  value,
  options,
  onChange,
  placeholder = "Chọn",
  disabled,
  place,
  quiet,
  icon,
  className,
}: {
  label: string;
  hideLabel?: boolean;
  hint?: ReactNode;
  value: T;
  options: Choice<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  place?: Place;
  // Without a border, for use inside a toolbar.
  quiet?: boolean;
  icon?: ReactNode;
  className?: string;
}) {
  const id = useId(),
    button = useRef<HTMLButtonElement>(null),
    list = useRef<HTMLDivElement>(null),
    typed = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false),
    [at, move] = useState(-1);
  const chosen = options.find((o) => o.value === value);
  const show = () => {
    if (disabled) return;
    move(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const hide = () => setOpen(false);
  const take = (o?: Choice<T>) => {
    if (!o || o.disabled) return;
    hide();
    button.current?.focus();
    if (o.value !== value) onChange(o.value);
  };
  useEffect(() => {
    if (open) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, at]);
  const step = (n: number) => {
    let i = at;
    for (let k = 0; k < options.length; k++) {
      i = (i + n + options.length) % options.length;
      if (!options[i].disabled) return move(i);
    }
  };
  function key(e: KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "ArrowDown") step(1);
    else if (e.key === "ArrowUp") step(-1);
    else if (e.key === "Home") move(options.findIndex((o) => !o.disabled));
    else if (e.key === "End") move(options.findLastIndex((o) => !o.disabled));
    else if (e.key === "Enter" || e.key === " ") take(options[at]);
    else if (e.key === "Escape") {
      e.stopPropagation();
      hide();
    } else if (e.key === "Tab") return hide();
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const now = Date.now(),
        t = typed.current;
      t.text = (now - t.at < 700 ? t.text : "") + plain(e.key);
      t.at = now;
      const i = options.findIndex((o) => !o.disabled && plain(o.label).startsWith(t.text));
      if (i >= 0) move(i);
    } else return;
    e.preventDefault();
  }
  return (
    <div className={cx("field", className)}>
      <span className={hideLabel ? "sr" : "fieldLabel"} id={id + "l"}>
        {label}
      </span>
      <button
        ref={button}
        type="button"
        role="combobox"
        className={cx("select", quiet && "quietSelect")}
        aria-labelledby={id + "l " + id + "v"}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id + "o" : undefined}
        aria-activedescendant={open && at >= 0 ? id + "o" + at : undefined}
        aria-describedby={hint ? id + "h" : undefined}
        disabled={disabled}
        data-value={value}
        onClick={() => (open ? hide() : show())}
        onKeyDown={key}
      >
        {chosen?.icon ?? icon}
        <span id={id + "v"} className={chosen ? "" : "blank"}>
          {chosen?.label ?? placeholder}
        </span>
        <ChevronDown className="chevron" />
      </button>
      {hint && (
        <small id={id + "h"} className="fieldHint">
          {hint}
        </small>
      )}
      {open && (
        <Popover
          anchor={button}
          close={(refocus) => {
            hide();
            if (refocus) button.current?.focus();
          }}
          fit
          place={place}
          id={id + "o"}
          role="listbox"
          aria-labelledby={id + "l"}
          className="listbox"
        >
          <div ref={list} role="presentation">
            {options.map((o, i) => (
              <div
                key={o.value}
                id={id + "o" + i}
                role="option"
                className="option"
                aria-selected={o.value === value}
                aria-disabled={o.disabled || undefined}
                data-active={i === at}
                data-value={o.value}
                onPointerMove={() => i !== at && !o.disabled && move(i)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => take(o)}
              >
                {o.icon}
                <span>
                  <span>{o.label}</span>
                  {o.hint && <small>{o.hint}</small>}
                </span>
                {o.value === value && <Tick className="tick" />}
              </div>
            ))}
          </div>
        </Popover>
      )}
    </div>
  );
}

export type Action = {
  label: string;
  hint?: ReactNode;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  // A thin line above, to separate a group.
  apart?: boolean;
  run: () => void;
};
export function Menu({
  label,
  items,
  children,
  place = "bottom-end",
  className,
  size,
  disabled,
  text,
}: {
  label: string;
  items: (Action | false | null | undefined)[];
  // The icon, or the whole content when `text` is set.
  children: ReactNode;
  place?: Place;
  className?: string;
  size?: "s" | "m";
  disabled?: boolean;
  text?: boolean;
}) {
  const button = useRef<HTMLButtonElement>(null),
    id = useId();
  const [open, setOpen] = useState(false);
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const rows = items.filter((x): x is Action => !!x);
  function key(e: KeyboardEvent<HTMLDivElement>) {
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled)")],
      i = all.indexOf(document.activeElement as HTMLElement);
    const to = {
      ArrowDown: (i + 1) % all.length,
      ArrowUp: (i - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[e.key];
    if (e.key === "Tab") return close(false);
    if (to === undefined) return;
    e.preventDefault();
    all[to]?.focus();
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className={cx(text ? "btn" : "iconBtn", size === "s" && "small", open && "on", className)}
        aria-label={label}
        data-tip={open || text ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={disabled}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown") return;
          e.preventDefault();
          setOpen(true);
        }}
      >
        {children}
      </button>
      {open && (
        <Popover anchor={button} close={close} place={place} id={id} role="menu" aria-label={label} className="menu">
          <div role="presentation" onKeyDown={key}>
            {rows.map((x) => (
              <button
                key={x.label}
                type="button"
                role={x.checked === undefined ? "menuitem" : "menuitemcheckbox"}
                aria-checked={x.checked}
                tabIndex={-1}
                className={cx("option", x.danger && "danger", x.apart && "apart")}
                disabled={x.disabled}
                onClick={() => {
                  close();
                  x.run();
                }}
              >
                {x.icon}
                <span>
                  <span>{x.label}</span>
                  {x.hint && <small>{x.hint}</small>}
                </span>
                {x.checked && <Tick className="tick" />}
              </button>
            ))}
          </div>
        </Popover>
      )}
    </>
  );
}

/* Choices */

function Mark2({ hint, label, id }: { label: ReactNode; hint?: ReactNode; id: string }) {
  return (
    <span className="choiceText">
      <span id={id + "l"}>{label}</span>
      {hint && <small id={id + "h"}>{hint}</small>}
    </span>
  );
}
type Toggle = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  className?: string;
};
export function Switch({ checked, onChange, label, hint, disabled, className }: Toggle) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      className={cx("choice switchRow", className)}
      aria-checked={checked}
      aria-labelledby={id + "l"}
      aria-describedby={hint ? id + "h" : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <Mark2 {...{ id, label, hint }} />
      <i className="switch" />
    </button>
  );
}
export function Check({ checked, onChange, label, hint, disabled, className }: Toggle) {
  const id = useId();
  return (
    <button
      type="button"
      role="checkbox"
      className={cx("choice", className)}
      aria-checked={checked}
      aria-labelledby={id + "l"}
      aria-describedby={hint ? id + "h" : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <i className="check">{checked && <Tick />}</i>
      <Mark2 {...{ id, label, hint }} />
    </button>
  );
}
// One of a few options, all visible. `cards` gives each its own row with a hint.
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  cards,
  disabled,
  showLabel,
}: {
  label: string;
  value: T;
  options: Choice<T>[];
  onChange: (value: T) => void;
  cards?: boolean;
  disabled?: boolean;
  showLabel?: boolean;
}) {
  const id = useId();
  function key(e: KeyboardEvent<HTMLDivElement>) {
    const n = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!n) return;
    e.preventDefault();
    const open = options.filter((o) => !o.disabled),
      i = open.findIndex((o) => o.value === value),
      next = open[(i + n + open.length) % open.length];
    if (!next) return;
    onChange(next.value);
    e.currentTarget.querySelector<HTMLElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus();
  }
  return (
    <div className="field">
      {showLabel && (
        <span className="fieldLabel" id={id}>
          {label}
        </span>
      )}
      <div
        role="radiogroup"
        className={cards ? "cards" : "segmented"}
        onKeyDown={key}
        {...(showLabel ? { "aria-labelledby": id } : { "aria-label": label })}
      >
        {options.map((o, i) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              data-value={o.value}
              tabIndex={on || (!i && !options.some((x) => x.value === value)) ? 0 : -1}
              disabled={disabled || o.disabled}
              onClick={() => !on && onChange(o.value)}
            >
              {o.icon}
              <span>
                <span>{o.label}</span>
                {cards && o.hint && <small>{o.hint}</small>}
              </span>
              {cards && <i className="radio" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* Text entry */

export function Field({
  label,
  hint,
  error,
  hideLabel,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  hideLabel?: boolean;
  className?: string;
  children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cx("field", className)}>
      <label className={hideLabel ? "sr" : "fieldLabel"} htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        "aria-describedby": hint || error ? id + "h" : undefined,
        "aria-invalid": error ? true : undefined,
      })}
      {(error || hint) && (
        <small key={error ? "e" : "h"} id={id + "h"} role={error ? "alert" : undefined} className={error ? "fieldError" : "fieldHint"}>
          {error || hint}
        </small>
      )}
    </div>
  );
}
type Words = {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  hideLabel?: boolean;
  onChange?: (value: string) => void;
};
export function Input({
  label,
  hint,
  error,
  hideLabel,
  onChange,
  className,
  ...rest
}: Words & Omit<InputHTMLAttributes<HTMLInputElement>, "onChange">) {
  return (
    <Field {...{ label, hint, error, hideLabel, className }}>
      {(p) => <input className="input" onChange={(e) => onChange?.(e.target.value)} {...p} {...rest} />}
    </Field>
  );
}
// Grows with its text, from `rows` lines up to half the screen.
export function Area({
  label,
  hint,
  error,
  hideLabel,
  onChange,
  className,
  rows = 3,
  ...rest
}: Words & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange">) {
  return (
    <Field {...{ label, hint, error, hideLabel, className }}>
      {(p) => (
        <textarea
          className="input area"
          rows={rows}
          style={{ "--rows": rows } as CSSProperties}
          onChange={(e) => onChange?.(e.target.value)}
          {...p}
          {...rest}
        />
      )}
    </Field>
  );
}
// `what` completes the button's name, for example "mật khẩu".
export function Secret({
  label,
  hint,
  error,
  hideLabel,
  onChange,
  what = "mật khẩu",
  ...rest
}: Words & { what?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "type">) {
  const [shown, show] = useState(false);
  return (
    <Field {...{ label, hint, error, hideLabel }}>
      {(p) => (
        <span className="input withButton">
          <input
            type={shown ? "text" : "password"}
            spellCheck={false}
            autoCapitalize="off"
            onChange={(e) => onChange?.(e.target.value)}
            {...p}
            {...rest}
          />
          <IconButton
            size="s"
            label={(shown ? "Ẩn " : "Hiện ") + what}
            onClick={() => show(!shown)}
            disabled={rest.disabled}
          >
            {shown ? <EyeOff /> : <Eye />}
          </IconButton>
        </span>
      )}
    </Field>
  );
}
export function SearchBox({
  label,
  value,
  onChange,
  onKeyDown,
  autoFocus,
  busy,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  autoFocus?: boolean;
  busy?: boolean;
}) {
  const box = useRef<HTMLInputElement>(null);
  return (
    <span className="input searchBox">
      {busy ? <Spinner /> : <SearchIcon aria-hidden="true" />}
      <input
        ref={box}
        type="text"
        role="searchbox"
        aria-label={label}
        placeholder={label}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.preventDefault();
            e.stopPropagation();
            onChange("");
          }
          onKeyDown?.(e);
        }}
      />
      {value && (
        <IconButton
          size="s"
          label="Xóa nội dung tìm"
          onClick={() => {
            onChange("");
            box.current?.focus();
          }}
        >
          <X />
        </IconButton>
      )}
    </span>
  );
}
export function FileDrop({
  label,
  hint,
  accept,
  multiple,
  disabled,
  onFiles,
}: {
  label: string;
  hint?: ReactNode;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    [over, hover] = useState(false);
  return (
    <button
      type="button"
      className={cx("fileDrop", over && "over")}
      disabled={disabled}
      onClick={() => input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        hover(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && hover(false)}
      onDrop={(e) => {
        e.preventDefault();
        hover(false);
        const files = [...e.dataTransfer.files];
        if (files.length && !disabled) onFiles(multiple ? files : files.slice(0, 1));
      }}
    >
      <FileUp aria-hidden="true" />
      <span>
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <input
        ref={input}
        type="file"
        hidden
        tabIndex={-1}
        accept={accept}
        multiple={multiple}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const files = [...(e.target.files || [])];
          // The same file can be chosen again after a change.
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </button>
  );
}
export function CopyBox({ label, value, hideLabel }: { label: string; value: string; hideLabel?: boolean }) {
  const [done, mark] = useState(false);
  return (
    <Field label={label} hideLabel={hideLabel}>
      {(p) => (
        <span className="input withButton">
          <input readOnly value={value} onFocus={(e) => e.target.select()} {...p} />
          <IconButton
            size="s"
            label={done ? "Đã sao chép" : "Sao chép"}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(value);
                mark(true);
                setTimeout(() => mark(false), 1800);
              } catch {
                toast("Trình duyệt không cho sao chép. Hãy chọn và sao chép bằng tay.", "warn");
              }
            }}
          >
            {done ? <Tick /> : <CopyIcon />}
          </IconButton>
        </span>
      )}
    </Field>
  );
}

/* Showing things */

const toneIcon = { info: Info, good: CircleCheck, warn: TriangleAlert, bad: CircleAlert };
export function Notice({
  tone = "info",
  children,
  action,
  close,
  quiet,
}: {
  tone?: Tone;
  children: ReactNode;
  action?: ReactNode;
  close?: () => void;
  // For text that is part of the page and not news.
  quiet?: boolean;
}) {
  const Icon = toneIcon[tone];
  return (
    <div className={cx("notice", tone)} role={quiet ? undefined : tone === "bad" ? "alert" : "status"}>
      <Icon aria-hidden="true" />
      <div>{children}</div>
      {action}
      {close && (
        <IconButton size="s" label="Đóng thông báo" onClick={close}>
          <X />
        </IconButton>
      )}
    </div>
  );
}
export function Badge({ tone, children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("badge", tone)}>{children}</span>;
}
export function Meter({
  label,
  value,
  tone,
  hideLabel,
  text,
}: {
  label: string;
  // From 0 to 100.
  value: number;
  tone?: Tone;
  hideLabel?: boolean;
  text?: ReactNode;
}) {
  const now = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="meter">
      {!hideLabel && (
        <div className="meterText">
          <span>{label}</span>
          <span>{text ?? now + "%"}</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={now}
        aria-valuemin={0}
        aria-valuemax={100}
        className={cx("track", tone)}
      >
        <i style={{ width: now + "%" } as CSSProperties} />
      </div>
    </div>
  );
}
export function Fold({
  title,
  children,
  open: start = false,
  side,
  className,
}: {
  title: ReactNode;
  children: ReactNode;
  open?: boolean;
  side?: ReactNode;
  className?: string;
}) {
  const id = useId(),
    [open, set] = useState(start);
  return (
    <div className={cx("fold", open && "open", className)}>
      <button type="button" className="foldHead" aria-expanded={open} aria-controls={id} onClick={() => set(!open)}>
        <ChevronDown className="chevron" />
        <span>{title}</span>
        {side}
      </button>
      {open && (
        <div id={id} className="foldBody">
          {children}
        </div>
      )}
    </div>
  );
}
export function Empty({ icon, title, children }: { icon?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <b>{title}</b>
      {children}
    </div>
  );
}
// A mistake in one part must not take the whole page away.
export class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <Empty icon={<TriangleAlert />} title="Phần này gặp lỗi">
        <p>Dữ liệu của bạn vẫn còn. Tải lại trang để tiếp tục.</p>
        <Button onClick={() => location.reload()}>Tải lại trang</Button>
      </Empty>
    );
  }
}
export function Waiting({ label = "Đang tải…", lines = 3 }: { label?: string; lines?: number }) {
  return (
    <div className="waiting" role="status">
      <span className="sr">{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
}

/* Dialogs */

// The open dialogs, the newest last. Their order in the page may be another one.
const opened: HTMLDialogElement[] = [];
// Told when the uppermost one changes.
let stacked: ((top?: HTMLDialogElement) => void) | undefined;
export function Dialog({
  title,
  close,
  size = "m",
  foot,
  children,
  className,
  locked,
  back,
}: {
  title: string;
  close: () => void;
  size?: "s" | "m" | "l" | "xl";
  foot?: ReactNode;
  children: ReactNode;
  className?: string;
  // While true, a click outside or Escape does not lose what was typed.
  locked?: boolean;
  // A step up, for a dialog with pages. Only shown on small screens.
  back?: { label: string; run: () => void };
}) {
  const box = useRef<HTMLDialogElement>(null),
    id = useId(),
    pressed = useRef<EventTarget | null>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const back = document.activeElement as HTMLElement | null;
    if (!el.open) el.showModal();
    opened.push(el);
    stacked?.(el);
    // The browser would pick the close button.
    el.querySelector<HTMLElement>("[data-focus]")?.focus();
    return () => {
      opened.splice(opened.indexOf(el), 1);
      stacked?.(opened.at(-1));
      el.close();
      if (back?.isConnected) back.focus();
    };
  }, []);
  // Pressed again and again, Escape closes a dialog without asking the page. A
  // button that is working loses the keyboard, so the whole page has to listen.
  useEffect(() => {
    if (!locked) return;
    const stay = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && opened.at(-1) === box.current) e.preventDefault();
    };
    document.addEventListener("keydown", stay, true);
    return () => document.removeEventListener("keydown", stay, true);
  }, [locked]);
  return (
    <dialog
      ref={box}
      className={cx("dialog", size, className)}
      aria-labelledby={id}
      onCancel={(e) => {
        // Only this dialog's own request, not one from a file picker inside it.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!locked) close();
      }}
      // The back gesture of a phone does not ask either.
      onClose={(e) => {
        if (e.target !== e.currentTarget) return;
        if (locked) e.currentTarget.showModal();
        else close();
      }}
      onPointerDown={(e) => (pressed.current = e.target)}
      onClick={(e) => {
        // The click must also start on the backdrop, so selecting text is safe.
        if (e.target === e.currentTarget && pressed.current === e.currentTarget && !locked) close();
      }}
    >
      <div className="dialogBox">
        <div className="dialogHead">
          {back && (
            <IconButton className="dialogBack" label={back.label} onClick={back.run}>
              <ArrowLeft />
            </IconButton>
          )}
          <h2 id={id}>{title}</h2>
          <IconButton label="Đóng" onClick={close}>
            <X />
          </IconButton>
        </div>
        <div className="dialogBody">{children}</div>
        {foot && <div className="dialogFoot">{foot}</div>}
      </div>
    </dialog>
  );
}

type Question = {
  title: string;
  text?: ReactNode;
  action: string;
  cancel?: string;
  danger?: boolean;
};
type Pending = Question & { answer: (yes: boolean) => void };
let question: ((q: Pending) => void) | undefined;
// Replaces the browser's confirm box. Resolves false when dismissed.
export const ask = (q: Question) =>
  new Promise<boolean>((answer) => {
    if (question) question({ ...q, answer });
    else answer(false);
  });

type Message = { id: number; text: string; tone: Tone; action?: { label: string; run: () => void } };
let announce: ((m: Message) => void) | undefined;
let count = 0;
// `action` is for taking something back, and gives a little more time.
export function toast(text: string, tone: Tone = "good", action?: Message["action"]) {
  announce?.({ id: ++count, text, tone, action });
}

// Mount once, at the root of each page.
export function Overlays() {
  const [q, setQ] = useState<Pending>(),
    [notes, setNotes] = useState<Message[]>([]),
    [host, move] = useState<HTMLElement>();
  const shelf = useRef<HTMLDivElement>(null);
  useEffect(() => {
    question = (next) =>
      setQ((old) => {
        old?.answer(false);
        return next;
      });
    announce = (m) => {
      // More than two would cover the page they speak about.
      setNotes((all) => [...all.filter((x) => x.text !== m.text).slice(-1), m]);
      const long = m.action || m.tone === "warn" || m.tone === "bad";
      setTimeout(() => setNotes((all) => all.filter((x) => x.id !== m.id)), long ? 7000 : 3600);
    };
    stacked = move;
    move(opened.at(-1));
    return () => {
      question = announce = stacked = undefined;
    };
  }, []);
  useLayoutEffect(() => {
    const el = shelf.current;
    if (!el) return;
    // Reopen, so a new message always lies above the newest dialog.
    if (el.matches(":popover-open")) el.hidePopover();
    // With a dialog that is just closing goes its place. The next one follows at once.
    if (notes.length && el.isConnected) el.showPopover();
  }, [notes, host]);
  const done = (yes: boolean) => {
    q?.answer(yes);
    setQ(undefined);
  };
  return (
    <>
      {q && (
        <Dialog
          title={q.title}
          size="s"
          close={() => done(false)}
          foot={
            <>
              <Button data-focus={q.danger || undefined} onClick={() => done(false)}>
                {q.cancel || "Hủy"}
              </Button>
              <Button
                kind={q.danger ? "danger" : "primary"}
                data-focus={!q.danger || undefined}
                onClick={() => done(true)}
              >
                {q.action}
              </Button>
            </>
          }
        >
          {q.text}
        </Dialog>
      )}
      {/* An open dialog locks everything outside of it, also the button in a message. */}
      {createPortal(
        <div ref={shelf} popover="manual" className="toasts" role="status" aria-live="polite">
        {notes.map((m) => {
          const Icon = toneIcon[m.tone];
          return (
            <p key={m.id} className={cx("toast", m.tone)}>
              <Icon aria-hidden="true" />
              {m.text}
              {m.action && (
                <Button
                  size="s"
                  kind="quiet"
                  onClick={() => {
                    setNotes((all) => all.filter((x) => x.id !== m.id));
                    m.action!.run();
                  }}
                >
                  {m.action.label}
                </Button>
              )}
            </p>
          );
        })}
        </div>,
        host || document.body,
      )}
      <Tips />
    </>
  );
}
// One tooltip for every element with data-tip. The name for screen readers
// is the element's own label, so this stays hidden from them.
function Tips() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current!;
    let timer = 0,
      owner: Element | null = null;
    const hide = () => {
      clearTimeout(timer);
      owner = null;
      if (el.matches(":popover-open")) el.hidePopover();
    };
    const show = (target: Element, wait: number) => {
      const text = target.getAttribute("data-tip");
      if (!text || target === owner) return;
      hide();
      owner = target;
      timer = window.setTimeout(() => {
        if (!target.isConnected) return hide();
        el.textContent = text;
        el.showPopover();
        const a = target.getBoundingClientRect(),
          b = el.getBoundingClientRect();
        const top = a.top - b.height - 7;
        el.style.left = Math.max(6, Math.min(a.left + a.width / 2 - b.width / 2, innerWidth - b.width - 6)) + "px";
        el.style.top = (top < 6 ? a.bottom + 7 : top) + "px";
      }, wait);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const target = (e.target as Element).closest?.("[data-tip]");
      if (target) show(target, 380);
      else hide();
    };
    const focus = (e: FocusEvent) => {
      const target = e.target as Element;
      if (target.matches?.("[data-tip]:focus-visible")) show(target, 120);
      else hide();
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("focusin", focus);
    document.addEventListener("keydown", hide, true);
    addEventListener("scroll", hide, true);
    return () => {
      hide();
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("keydown", hide, true);
      removeEventListener("scroll", hide, true);
    };
  }, []);
  return <div ref={box} popover="manual" className="tip" aria-hidden="true" />;
}
