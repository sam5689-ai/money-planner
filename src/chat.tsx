import { useEffect, useRef, useState } from "react";
import { monthBalance, monthLong, addMonths, type PlannerState } from "./model";
import { instructions } from "./brief";
import { Icon } from "./ui";

type Turn = { role: "user" | "assistant"; content: string };
/** Kept while the page is open, so closing the box doesn't lose the conversation. Never saved. */
let kept: { sample: boolean; turns: Turn[] } = { sample: false, turns: [] };
/** Older turns drop off, as each question sends them all again. */
const REMEMBER = 12;

const getSample = async () => (await window.claude?.use("sample").catch(() => null)) ?? null;

export function AskButton({ onPress }: { onPress: () => void }) {
  const [able, setAble] = useState(false);
  useEffect(() => { void getSample().then((x) => setAble(Boolean(x))); }, []);
  return able ? <button type="button" className="mp-btn mp-btn-soft" onClick={onPress}><Icon name="chat" size={17} />Ask Claude</button> : null;
}

const WHY: Record<string, string> = {
  rate_limited: "Claude is busy, or you've reached your Claude usage limit. Try again later.",
  not_granted: "Claude wasn't allowed to answer. Reload the page to be asked again.",
  sampling_disabled: "Claude isn't available on this account.",
  session_expired: "Sign in to Claude again, then retry.",
  refused: "Claude wouldn't answer that one. Try asking another way.",
};
const plain = (x: string) => x.replace(/\*\*|__|^#+ /gm, "");

export function Chat({ s, today, sample, onClose }: { s: PlannerState; today: string; sample: boolean; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  if (kept.sample !== sample) kept = { sample, turns: [] };
  const [turns, show] = useState<Turn[]>(kept.turns);
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState("");
  const asking = useRef<AbortController | null>(null);
  const setTurns = (t: Turn[]) => { kept = { sample, turns: t }; show(t); };

  useEffect(() => {
    const el = box.current;
    el?.showModal();
    return () => { asking.current?.abort(); el?.close(); };
  }, []);
  useEffect(() => { if (end.current && (turns.length || error)) end.current.scrollTop = end.current.scrollHeight; }, [turns, answer, error]);

  async function ask(question: string) {
    const q = question.trim().slice(0, 2000);
    if (!q || asking.current) return;
    const before = kept.turns;
    const control = (asking.current = new AbortController());
    setTurns([...before, { role: "user", content: q }]);
    setText("");
    setError("");
    setAnswer("");
    try {
      const claude = await getSample();
      if (!claude) throw { code: "sampling_disabled" };
      if (control.signal.aborted) throw { code: "cancelled" };
      const recent = before.slice(-REMEMBER);
      const r = await claude([{ role: "user", content: instructions(s, today) }, ...recent, { role: "user", content: q }],
        { signal: control.signal, cache: false, onText: (x) => setAnswer(plain(x.text)) });
      setTurns([...before, { role: "user", content: q }, { role: "assistant", content: plain(r.text) + (r.truncated ? "\n\n(Cut short. Ask for less at a time.)" : "") }]);
    } catch (e) {
      // Leaves the question ready to send again.
      setTurns(before);
      const code = (e as { code?: string })?.code ?? "";
      if (code !== "cancelled") setError(WHY[code] ?? "Something went wrong. Try again.");
      setText(q);
    } finally {
      asking.current = null;
      setAnswer(null);
      field.current?.focus();
    }
  }

  const month = monthLong(today);
  const ideas = [
    `Why ${monthBalance(s, today).left < 0 ? `are we short in ${month}` : `isn't there more left over in ${month}`}?`,
    `Can we afford £500 in ${monthLong(addMonths(today.slice(0, 7) + "-01", 2))}?`,
    "Which months ahead look tight?",
    "Where could we cut back?",
  ];
  const busy = answer !== null;
  return (
    <dialog ref={box} className="mp-sheet mp-chat" aria-label="Ask Claude" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div>
        <header><h2>Ask Claude</h2>
          {turns.length > 0 && !busy && <button className="mp-btn mp-btn-quiet" onClick={() => { setTurns([]); setError(""); }}>Start again</button>}
          <button className="mp-btn mp-btn-soft" onClick={onClose}>Close</button></header>
        <div className="mp-turns" ref={end} aria-live="polite" aria-busy={busy}>
          {!turns.length && <><p className="mp-sub">Ask anything about your money. Claude reads your plan to answer, using your own Claude allowance. It can get things wrong and can&apos;t change your plan.</p>
            <div className="mp-ideas">{ideas.map((x) => <button key={x} onClick={() => void ask(x)}>{x}</button>)}</div></>}
          {turns.map((t, i) => <p key={i} className={t.role === "user" ? "you" : "claude"}>{t.content}</p>)}
          {busy && <p className={answer ? "claude" : "claude mp-reading"}>{answer || "Looking at your plan…"}</p>}
          {error && <p className="mp-error" role="alert">{error}</p>}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
          <input ref={field} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label="Your question" placeholder="Ask about your money" autoComplete="off" />
          {/* Separate keys, or pressing Stop turns that same button into Ask and sends again. */}
          {busy ? <button key="stop" type="button" className="mp-btn" onClick={() => asking.current?.abort()}>Stop</button> : <button key="ask" className="mp-btn" disabled={!text.trim()}>Ask</button>}
        </form>
      </div>
    </dialog>
  );
}
