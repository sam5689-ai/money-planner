
import { useState, type ReactNode } from "react";
import { colorVar } from "./ui";

export interface Point { value: number; label: ReactNode; bar?: number; future?: boolean }

/**
 * A line across a dark card, with optional daily bars behind it. Solid is
 * what happened, dotted is what's planned. Hover, tap, or use the arrow keys.
 */
export function LineChart({ points, rest, dots = [], stepped, ends, summary, height = 170 }: {
  points: Point[]; rest: number; dots?: number[]; stepped?: boolean; ends: ReactNode[]; summary: string; height?: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const n = points.length;
  if (n < 2) return null;
  const max = Math.max(...points.map((p) => p.value), 1);
  const min = Math.min(...points.map((p) => p.value), 0);
  const x = (i: number) => (i / (n - 1)) * 100;
  const y = (v: number) => 94 - ((v - min) / (max - min || 1)) * 74;
  const path = (from: number, to: number) => {
    let d = `M${x(from)} ${y(points[from].value)}`;
    for (let i = from + 1; i <= to; i++) d += stepped ? `H${x(i)}V${y(points[i].value)}` : `L${x(i)} ${y(points[i].value)}`;
    return d;
  };
  const firstFuture = points.findIndex((p) => p.future);
  const split = firstFuture === -1 ? n - 1 : Math.max(0, firstFuture - 1);
  const maxBar = Math.max(...points.map((p) => p.bar ?? 0), 1);
  const shown = Math.min(active ?? rest, n - 1);
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - box.left) / box.width) * (n - 1)))));
  };
  return (
    <div className="mp-chart">
      <div className="mp-plot" style={{ height }} role="slider" tabIndex={0} aria-label={summary}
        aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={shown} aria-valuetext={plain(points[shown].label)}
        onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          const move = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!move) return;
          e.preventDefault();
          setActive(Math.max(0, Math.min(n - 1, shown + move)));
        }}>
        {points.map((p, i) => p.bar ? (
          <span key={i} className={i === shown ? "mp-daybar on" : "mp-daybar"}
            style={{ left: `${x(i)}%`, width: `min(12px, ${60 / n}%)`, height: `${Math.max(4, (p.bar / maxBar) * 45)}%` }} />
        ) : null)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {split > 0 && <path d={`${path(0, split)}V100H0Z`} fill="white" opacity="0.1" />}
          {split > 0 && <path d={path(0, split)} className="mp-line" />}
          {split < n - 1 && <path d={path(split, n - 1)} className="mp-line mp-line-future" />}
        </svg>
        {dots.map((i) => <span key={i} className="mp-dot" style={{ left: `${x(i)}%`, top: `${y(points[i].value)}%` }} />)}
        <span className="mp-dot mp-dot-on" style={{ left: `${x(shown)}%`, top: `${y(points[shown].value)}%` }} />
        <span className="mp-tip" style={{ left: `${x(shown)}%`, top: `${y(points[shown].value)}%`, transform: `translate(${-x(shown)}%, calc(-100% - 12px))` }}>
          {points[shown].label}
        </span>
      </div>
      <div className="mp-ends">{ends.map((e, i) => <span key={i}>{e}</span>)}</div>
    </div>
  );
}

function plain(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(plain).join("");
  if (node && typeof node === "object" && "props" in node) return plain((node.props as { children?: ReactNode }).children);
  return "";
}

export interface Slice { id: string; name: string; value: number; color: number; text: string }

/** Slices of `total`; whatever isn't covered stays as a pale track. */
export function Donut({ slices, total, size, stroke, children, focus, label }: {
  slices: Slice[]; total: number; size: number; stroke: number; children?: ReactNode; focus?: string | null; label: string;
}) {
  const r = (size - stroke) / 2;
  const around = 2 * Math.PI * r;
  const whole = Math.max(total, slices.reduce((n, s) => n + s.value, 0), 1);
  const gap = stroke + 3;
  const shown = slices.filter((s) => s.value > 0);
  const starts = shown.map((_, i) => shown.slice(0, i).reduce((n, s) => n + s.value, 0));
  return (
    <div className="mp-donut" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${shown.map((s) => `${s.name} ${s.text}`).join(", ") || "nothing yet"}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        {shown.map((s, i) => {
          const len = (s.value / whole) * around;
          // Rounded caps add a stroke's width, so the drawn arc is shorter by that much.
          const arc = Math.max(0.01, len - (shown.length === 1 && s.value === whole ? 0 : gap));
          return (
            <circle key={s.id} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colorVar(s.color)}
              strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${arc} ${around}`}
              strokeDashoffset={-((starts[i] / whole) * around + gap / 2)} transform={`rotate(-90 ${size / 2} ${size / 2})`}
              opacity={focus && focus !== s.id ? 0.25 : 1}><title>{`${s.name}: ${s.text}`}</title></circle>
          );
        })}
      </svg>
      {children && <div className="mp-donut-mid">{children}</div>}
    </div>
  );
}

export function Ring({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  const c = 2 * Math.PI * 42;
  return (
    <div className="mp-ring">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42" className="mp-ring-track" />
        <circle cx="50" cy="50" r="42" className="mp-ring-fill" strokeDasharray={`${Math.min(1, value) * c} ${c}`} transform="rotate(-90 50 50)" />
      </svg>
      <div><b>{pct}%</b><small>used</small></div>
    </div>
  );
}

/** Water filling a card to `level` (0–1). */
export function Water({ level }: { level: number }) {
  const wave = "M0 8 C 25 0 25 0 50 8 S 75 16 100 8 S 125 0 150 8 S 175 16 200 8 V 200 H 0 Z";
  return (
    <div className="mp-water" style={{ transform: `translateY(${(1 - Math.min(0.92, Math.max(0.06, level))) * 100}%)` }} aria-hidden="true">
      <svg viewBox="0 0 200 100" preserveAspectRatio="none"><path d={wave} /></svg>
      <svg viewBox="0 0 200 100" preserveAspectRatio="none"><path d={wave} /></svg>
    </div>
  );
}
