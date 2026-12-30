
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { gbp, toPence } from "./model";

const PATHS: Record<string, ReactNode> = {
  overview: <><rect x="4" y="4" width="7" height="9" rx="1.5" /><rect x="13" y="4" width="7" height="5" rx="1.5" /><rect x="4" y="15" width="7" height="5" rx="1.5" /><rect x="13" y="11" width="7" height="9" rx="1.5" /></>,
  accounts: <><path d="M4 7a2 2 0 0 1 2-2h11v3" /><rect x="4" y="8" width="16" height="11" rx="2" /><path d="M20 12h-4a1.5 1.5 0 0 0 0 3h4" /></>,
  spending: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  budgets: <><path d="M12 3a9 9 0 1 0 9 9h-9z" /><path d="M16 3.5A9 9 0 0 1 20.5 8H16z" /></>,
  bills: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8 3v4M16 3v4" /></>,
  goals: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
  debts: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 11h18M7 15h3" /></>,
  reports: <path d="M5 20v-7M12 20V4M19 20v-11" />,
  shield: <><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" /><path d="M9 12l2 2 4-4" /></>,
  line: <><path d="M4 4v16h16" /><path d="M7 14l4-4 3 3 5-6" /></>,
  swap: <path d="M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7" />,
  spark: <path d="M12 3l2 6 6 3-6 3-2 6-2-6-6-3 6-3z" />,
  percent: <><path d="M6 18L18 6" /><circle cx="7.5" cy="7.5" r="2.5" /><circle cx="16.5" cy="16.5" r="2.5" /></>,
  chat: <path d="M4 5h16v11H11l-5 4v-4H4z" />,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="M5 13l4 4L19 7" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  search: <><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></>,
  moon: <path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></>,
  gear: <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>,
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

export type Tone = "paper" | "ocean" | "rose" | "violet" | "forest";

export function Card({ tone = "paper", icon, title, aside, children, className = "", style }: {
  tone?: Tone; icon?: string; title?: string; aside?: ReactNode; children: ReactNode; className?: string; style?: CSSProperties;
}) {
  return (
    <section className={`mp-card mp-${tone} ${className}`} style={style} aria-label={title}>
      {title && (
        <header className="mp-card-head">
          <h2>{icon && <Icon name={icon} />}{title}</h2>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

export const Pill = ({ children, kind = "plain" }: { children: ReactNode; kind?: "plain" | "lime" | "warn" }) => (
  <span className={`mp-pill mp-pill-${kind}`}>{children}</span>
);

/** The big dot-matrix figure. */
export const Dots = ({ children, small }: { children: string | number; small?: boolean }) => (
  <span className={small ? "mp-dots mp-dots-small" : "mp-dots"}>{children}</span>
);

export const colorVar = (slot: number) => `var(--c${slot % 8})`;

export function Bar({ value, color, label }: { value: number; color: string; label?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className="mp-bar" role="img" aria-label={label ?? `${pct}%`}>
      <span style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="mp-empty">{children}</p>;

export function Stepper({ value, by, onChange, label, note }: {
  value: number; by: number; onChange: (v: number) => void; label: string; note?: string;
}) {
  return (
    <div className="mp-stepper" role="group" aria-label={label}>
      <button type="button" className="mp-round" disabled={value <= 0} aria-label={`${label}: less`}
        onClick={() => onChange(Math.max(0, Math.ceil(value / by - 1) * by))}><Icon name="minus" size={14} /></button>
      <span aria-live="polite"><b>{gbp(value)}</b>{note && <small>{note}</small>}</span>
      <button type="button" className="mp-round" aria-label={`${label}: more`}
        onClick={() => onChange(Math.floor(value / by + 1) * by)}><Icon name="plus" size={14} /></button>
    </div>
  );
}

// ---------- pop-up forms ----------

export interface Field {
  name: string;
  label: string;
  type: "text" | "money" | "date" | "select" | "percent";
  value?: string;
  options?: { value: string; label: string }[];
  hint?: string;
  optional?: boolean;
  allowNegative?: boolean;
  /** For money: smallest amount accepted, in pence. */
  min?: number;
}
/** Money comes back in pence, percent as a number, everything else as text. */
export type Values = Record<string, string | number>;

export function readFields(fields: Field[], data: FormData): { values: Values; errors: Record<string, string> } {
  const values: Values = {};
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const raw = String(data.get(f.name) ?? "").trim();
    if (f.type === "money") {
      const p = raw === "" && f.optional ? 0 : toPence(raw);
      if (p === null) errors[f.name] = "Enter an amount, like 24.50";
      else if (p < 0 && !f.allowNegative) errors[f.name] = "This can't be below zero";
      else if (f.min && p < f.min) errors[f.name] = "Enter an amount above zero";
      else values[f.name] = p;
    } else if (f.type === "percent") {
      const n = raw === "" ? 0 : Number(raw.replace("%", ""));
      if (!(n >= 0 && n <= 1000)) errors[f.name] = "Enter a rate, like 19.9";
      else values[f.name] = n;
    } else {
      if (!raw && !f.optional) errors[f.name] = f.type === "date" ? "Pick a date" : "Fill this in";
      values[f.name] = raw.slice(0, 80);
    }
  }
  return { values, errors };
}

export function Fields({ fields, errors }: { fields: Field[]; errors: Record<string, string> }) {
  const id = useId();
  return fields.map((f) => {
    const fid = `${id}-${f.name}`;
    const shared = {
      id: fid, name: f.name, defaultValue: f.value ?? "",
      "aria-invalid": Boolean(errors[f.name]), "aria-describedby": `${fid}-note`,
    };
    return (
      <div key={f.name} className="mp-field">
        <label htmlFor={fid}>{f.label}</label>
        {f.type === "select" ? (
          <select {...shared}>{f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        ) : (
          <span className="mp-input">
            {f.type === "money" && <i>£</i>}
            <input {...shared} type={f.type === "date" ? "date" : "text"} autoComplete="off"
              inputMode={f.type === "percent" || (f.type === "money" && !f.allowNegative) ? "decimal" : undefined} />
            {f.type === "percent" && <i>%</i>}
          </span>
        )}
        <small id={`${fid}-note`} className={errors[f.name] ? "mp-error" : undefined}>{errors[f.name] ?? f.hint}</small>
      </div>
    );
  });
}

export interface SheetSpec {
  title: string;
  fields: Field[];
  submit: string;
  onSubmit: (v: Values) => void;
  remove?: { label: string; onRemove: () => void };
}

export function Sheet({ spec, onClose }: { spec: SheetSpec; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sure, setSure] = useState(false);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog ref={ref} className="mp-sheet" aria-label={spec.title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form noValidate onSubmit={(e) => {
        e.preventDefault();
        const read = readFields(spec.fields, new FormData(e.currentTarget));
        setErrors(read.errors);
        const bad = Object.keys(read.errors)[0];
        if (bad) return (e.currentTarget.elements.namedItem(bad) as HTMLElement | null)?.focus();
        onClose();
        spec.onSubmit(read.values);
      }}>
        <h2>{spec.title}</h2>
        <Fields fields={spec.fields} errors={errors} />
        <div className="mp-sheet-foot">
          {spec.remove && (
            <button type="button" className="mp-btn mp-btn-quiet" onClick={() => {
              if (!sure) return setSure(true);
              onClose();
              spec.remove?.onRemove();
            }}>{sure ? "Press again to confirm" : spec.remove.label}</button>
          )}
          <span />
          <button type="button" className="mp-btn mp-btn-quiet" onClick={onClose}>Cancel</button>
          <button type="submit" className="mp-btn">{spec.submit}</button>
        </div>
      </form>
    </dialog>
  );
}
