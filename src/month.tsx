import { useEffect, useMemo, useRef, useState } from "react";
import { gbp, monthBalance, monthLong, shortDate, type MonthLine, type PlannerState } from "./model";
import { Icon } from "./ui";

const GROUPS: [MonthLine["type"], string][] = [["in", "Money in"], ["bill", "Bills"], ["debt", "Debt payments"], ["sent", "Sent to separate accounts"]];
const pounds = (p: number) => gbp(Math.round(Math.abs(p) / 100) * 100);

/** Always at the top: what the month leaves over, or falls short by. */
export function MonthChip({ s, today }: { s: PlannerState; today: string }) {
  const [open, setOpen] = useState(false);
  const m = useMemo(() => monthBalance(s, today), [s, today]);
  if (!m.lines.length) return null;
  const month = monthLong(today);
  const short = m.left < 0;
  return <>
    <button className={short ? "mp-month short" : "mp-month"} onClick={() => setOpen(true)} aria-label={`${month}: ${pounds(m.left)} ${short ? "short" : "left over"}. See why`} title={`${month}, ${short ? "short" : "left over"}`}>
      <b><Icon name={short ? "down" : "up"} size={13} />{pounds(m.left)}</b><small>{short ? "short" : "left over"}</small>
    </button>
    {open && <MonthSheet m={m} month={month} onClose={() => setOpen(false)} />}
  </>;
}

function MonthSheet({ m, month, onClose }: { m: ReturnType<typeof monthBalance>; month: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = ref.current; el?.showModal(); return () => el?.close(); }, []);
  return (
    <dialog ref={ref} className="mp-sheet mp-month-sheet" aria-label={`${month}, in and out`} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div>
        <h2>{m.left < 0 ? `${month} is ${gbp(-m.left)} short` : `${month} leaves ${gbp(m.left)} over`}</h2>
        {GROUPS.filter(([type]) => m[type] || type === "in" || type === "bill").map(([type, label]) => (
          <details key={type}><summary>{label}<b>{type === "in" || !m[type] ? gbp(m[type]) : gbp(-m[type])}</b></summary>
            <ul>{m.lines.filter((l) => l.type === type).map((l, i) => <li key={i}><span>{shortDate(l.date)}</span><span>{l.name}{l.assumed && " *"}</span><b>{gbp(l.amount)}</b></li>)}</ul></details>
        ))}
        <p className="mp-sub">This is the whole of {month}, paid or not. Everyday spending and goals aren&apos;t counted.</p>
        {m.lines.some((l) => l.assumed) && <p className="mp-sub">* Due earlier this month but not recorded here, so worked out from how often it repeats.</p>}
        <div className="mp-sheet-foot"><span /><button className="mp-btn" onClick={onClose}>Close</button></div>
      </div>
    </dialog>
  );
}
