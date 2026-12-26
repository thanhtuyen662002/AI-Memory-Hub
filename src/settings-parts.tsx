// The two shapes every settings screen is made of.
import { useState, type ReactNode } from "react";
import type { Room } from "./room-state";
import { Button, Dialog, Notice, cx, type Tone } from "./ui";

export function Group({
  title,
  hint,
  action,
  children,
}: {
  title?: ReactNode;
  hint?: ReactNode;
  // One control for the whole group, on the right of the title.
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="group">
      {(title || action) && (
        <header>
          <div>
            {title && <h3>{title}</h3>}
            {hint && <p>{hint}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
export const Lines = ({ children, label }: { children: ReactNode; label?: string }) => (
  <ul className="lines" aria-label={label}>
    {children}
  </ul>
);
export function Line({
  icon,
  title,
  hint,
  badge,
  tone,
  children,
  below,
}: {
  icon?: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
  badge?: ReactNode;
  // Colours the hint, for a state that needs attention.
  tone?: Tone;
  // Controls on the right. They move below the text when space is short.
  children?: ReactNode;
  // Full width, under the row.
  below?: ReactNode;
}) {
  return (
    <li className="line">
      <div className="lineRow">
        {icon && <span className="lineIcon">{icon}</span>}
        <div className="lineMain">
          <div className="lineText">
            <span className="lineTitle">
              <b>{title}</b>
              {badge}
            </span>
            {hint && <small className={cx(tone)}>{hint}</small>}
          </div>
          {children && <div className="lineSide">{children}</div>}
        </div>
      </div>
      {below}
    </li>
  );
}
// What was chosen while AIs were at work and waits for them to finish.
export const Soon = ({ room, kind, of }: { room: Room; kind: "folder" | "target" | "allow" | "root"; of?: string }) => (
  <>
    {room.data?.later?.filter((x) => x.kind === kind && (of === undefined || x.of === of)).map((x) => (
      <Notice key={x.kind + x.of}>
        <span className="anywhere">{x.say}</span>
      </Notice>
    ))}
  </>
);
// What takes more room than a line opens in a window of its own, from a button
// that is always there. Nothing in the settings hides behind a small arrow.
export function Opens({ label, title, name, size, children }: {
  label: string;
  title: string;
  // Said after the label, where many buttons are called the same.
  name?: string;
  size?: "s" | "m" | "l";
  children: ReactNode;
}) {
  const [open, show] = useState(false);
  return (
    <>
      <Button size="s" aria-label={name && (name.startsWith(label) ? name : label + " · " + name)} onClick={() => show(true)}>
        {label}
      </Button>
      {open && (
        <Dialog title={title} size={size} close={() => show(false)} foot={<Button onClick={() => show(false)}>Đóng</Button>}>
          <div className="formStack">{children}</div>
        </Dialog>
      )}
    </>
  );
}
