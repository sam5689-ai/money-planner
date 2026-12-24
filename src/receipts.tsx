import { useEffect, useRef, useState } from "react";
import { accountFor, gbp, hasAccounts, isAway, shortDate, toPence, type Entry, type PlannerState } from "./model";
import { addFound, flagRepeats, getPhotos, getScanner, prepare, question, readAnswer, type Approved, type Found, type Scanner } from "./scan";
import { say, update } from "./store";
import { Icon } from "./ui";

const TYPES = "image/jpeg,image/png,image/webp";
const MOST = 20;

/** Hidden wherever Claude can't look at pictures. */
export function ScanButton({ onPick, label = "Scan receipts", className = "mp-btn mp-btn-soft" }: { onPick: (files: File[]) => void; label?: string; className?: string }) {
  const [able, setAble] = useState(false);
  useEffect(() => { void getScanner().then((x) => setAble(Boolean(x))); }, []);
  if (!able) return null;
  return (
    <label className={`${className} mp-scan`}>
      <Icon name="camera" size={17} />{label}
      <input type="file" accept={TYPES} multiple onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = "";
        if (files.length) onPick(files);
      }} />
    </label>
  );
}

interface Shot { id: number; file: File; url: string; status: "waiting" | "reading" | "done" | "failed"; error?: string; receipt?: boolean; keep?: Blob; items: Found[] }

const WHY: Record<string, string> = {
  image_rejected: "This picture couldn't be opened. Try a JPG or PNG, or a screenshot of it.",
  rate_limited: "Claude is busy, or you've reached your Claude usage limit. Try again later.",
  not_granted: "Claude wasn't allowed to look. Reload the page to be asked again.",
  sampling_disabled: "Claude isn't available on this account.",
  session_expired: "Sign in to Claude again, then retry.",
  refused: "Claude wouldn't read this picture.",
};
/** No point trying the rest after one of these. */
const STOP = ["rate_limited", "not_granted", "sampling_disabled", "session_expired", "images_unavailable", "not_declared", "capability_disabled", "capability_removed"];

let count = 0;
const shot = (file: File): Shot => ({ id: ++count, file, url: URL.createObjectURL(file), status: "waiting", items: [] });

export function Receipts({ s, today, sample, files, onClose }: { s: PlannerState; today: string; sample: boolean; files: File[]; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [counted, setCounted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sure, setSure] = useState(false);
  const [missing, setMissing] = useState(false);
  const [tooMany, setTooMany] = useState(false);
  const list = useRef<Shot[]>([]);
  const plan = useRef(s);
  plan.current = s;
  const stop = useRef<AbortController>(null!);
  const working = useRef(false);

  const put = (next: Shot[]) => { list.current = next; setShots(next); };
  const change = (id: number, x: Partial<Shot>) => put(list.current.map((o) => (o.id === id ? { ...o, ...x } : o)));

  /** One at a time: each picture is a separate question on the person's own Claude account. */
  async function work() {
    if (working.current) return;
    working.current = true;
    const { signal } = stop.current;
    let next: Shot | undefined;
    while (!signal.aborted && (next = list.current.find((x) => x.status === "waiting"))) {
      const { id, file } = next;
      change(id, { status: "reading", error: undefined });
      try {
        const scanner = await getScanner();
        if (!scanner) throw { code: "images_unavailable" };
        const { keep, items, receipt } = await read(scanner, file, signal);
        if (signal.aborted) break;
        change(id, { status: "done", keep, receipt, items: flagRepeats(items, plan.current, list.current.filter((x) => x.id !== id).flatMap((x) => x.items)) });
      } catch (e) {
        if (signal.aborted) break;
        const code = (e as { code?: string })?.code ?? "";
        const error = WHY[code] ?? "This one couldn't be read. Try again, or take a clearer photo.";
        change(id, { status: "failed", error });
        if (STOP.includes(code)) put(list.current.map((x) => (x.status === "waiting" ? { ...x, status: "failed", error } : x)));
      }
    }
    working.current = false;
  }

  async function read(scanner: Scanner, file: File, signal: AbortSignal) {
    const { keep, send } = await prepare(file, scanner.pieces);
    const answer = readAnswer(await scanner.sample.json(question(plan.current, today, send.length), { images: send, signal }), plan.current, today);
    if (!answer) throw { code: "invalid_json" };
    return { keep, ...answer };
  }

  const more = (extra: File[]) => {
    const room = MOST - list.current.length;
    setTooMany(extra.length > room);
    put([...list.current, ...extra.slice(0, room).map(shot)]);
    void work();
  };

  useEffect(() => {
    stop.current = new AbortController();
    working.current = false;
    more(files);
    const el = box.current;
    el?.showModal();
    return () => {
      stop.current.abort();
      list.current.forEach((x) => URL.revokeObjectURL(x.url));
      el?.close();
    };
  }, []);

  const account = accountFor(s, chosen ?? s.ledger.findLast((e) => e.kind === "spend" && !isAway(s, e.account))?.account);
  const away = isAway(s, account);
  const busy = shots.some((x) => x.status === "waiting" || x.status === "reading");
  const ticked = shots.flatMap((x) => x.items.filter((f) => f.on));
  const total = ticked.reduce((n, f) => n + (f.amount ?? 0), 0);
  const old = ticked.some((f) => f.date < today);

  const edit = (id: number, item: string, x: Partial<Found>) => {
    setMissing(false);
    change(id, { items: list.current.find((o) => o.id === id)!.items.map((f) => (f.id === item ? { ...f, ...x } : f)) });
  };

  const close = () => {
    if (saving) return;
    if (ticked.length && !sure) return setSure(true);
    onClose();
  };

  async function save() {
    if (ticked.some((f) => !f.amount)) return setMissing(true);
    setSaving(true);
    // Receipts keep their photo. Bank screenshots show far more than one payment, so they don't.
    const photos = sample ? null : await getPhotos();
    const ready: Approved[] = [];
    let lost = 0;
    for (const x of list.current) {
      const on = x.items.filter((f) => f.on);
      if (!on.length) continue;
      let photo: string | undefined;
      if (x.receipt && x.keep && !sample) {
        photo = await photos?.upload(x.keep).then((r) => r.id, () => undefined);
        if (!photo) lost++;
      }
      ready.push(...on.map((f) => ({ ...f, photo })));
    }
    update((p) => addFound(p, ready, account, old && counted),
      `${ready.length === 1 ? `${ready[0].name} ${gbp(total)}` : `${ready.length} payments, ${gbp(total)},`} added${lost ? `. ${lost === 1 ? "A photo" : `${lost} photos`} couldn't be kept` : ""}`);
    onClose();
  }

  return (
    <dialog ref={box} className="mp-sheet mp-receipts" aria-label="Scan receipts" onCancel={(e) => { e.preventDefault(); close(); }}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className="mp-receipts-head"><h2>Check, then add</h2>
          <p role="status">{busy ? `Claude is reading ${shots.length === 1 ? "your picture" : `picture ${Math.min(shots.length, shots.filter((x) => x.status === "done" || x.status === "failed").length + 1)} of ${shots.length}`}…` : "Claude can misread things, so look over the amounts."}</p></div>
        <ul className="mp-shots">
          {shots.map((x) => (
            <li key={x.id}>
              <a href={x.url} target="_blank" rel="noreferrer" className="mp-thumb"><img src={x.url} alt={`Picture ${x.file.name}`} /></a>
              <div>
                {x.status === "waiting" && <p className="mp-sub">Waiting</p>}
                {x.status === "reading" && <p className="mp-sub mp-reading">Reading…</p>}
                {x.status === "failed" && <p className="mp-error">{x.error} <button type="button" className="mp-link" onClick={() => { change(x.id, { status: "waiting" }); void work(); }}>Try again</button></p>}
                {x.status === "done" && !x.items.length && <p className="mp-sub">No spending found in this picture.</p>}
                {x.items.map((f) => (
                  <fieldset key={f.id} className={f.on ? "mp-found" : "mp-found off"} disabled={saving}>
                    <input type="checkbox" checked={f.on} aria-label={`Add ${f.name}`} onChange={(e) => edit(x.id, f.id, { on: e.target.checked })} />
                    <input value={f.name} maxLength={80} aria-label="Name" onChange={(e) => edit(x.id, f.id, { name: e.target.value })} />
                    <Pounds value={f.amount} label={`Amount for ${f.name}`} bad={missing && f.on && !f.amount} onChange={(amount) => edit(x.id, f.id, { amount })} />
                    <input type="date" value={f.date} max={today} min="2000-01-01" aria-label={`Date for ${f.name}`} onChange={(e) => { const v = e.target.value; if (v && v <= today && v >= "2000-01-01") edit(x.id, f.id, { date: v }); }} />
                    {!away && <select value={f.ref ?? ""} aria-label={`Budget for ${f.name}`} onChange={(e) => edit(x.id, f.id, { ref: e.target.value || undefined })}>
                      <option value="">No budget</option>{s.budgets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
                    {f.note && <small>{f.note}</small>}
                  </fieldset>
                ))}
              </div>
            </li>
          ))}
        </ul>
        {tooMany && <p className="mp-error">That's more than {MOST} pictures. Add these, then scan the rest.</p>}
        <ScanButton onPick={more} label="Add more pictures" />
        {hasAccounts(s) && <label className="mp-from">Paid from <select value={account} onChange={(e) => setChosen(e.target.value)}>{s.accounts!.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
        {old && <label className="mp-counted"><input type="checkbox" checked={counted} onChange={(e) => setCounted(e.target.checked)} />
          <span><b>My balance already counts these</b><small>{counted ? "Your balance stays as it is." : `${gbp(total)} will come off your balance. Tick this if it had already left when you last typed your balance in.`}</small></span></label>}
        {missing && <p className="mp-error" role="alert">Type the missing amount, or untick that one.</p>}
        <div className="mp-sheet-foot"><span />
          <button type="button" className="mp-btn mp-btn-quiet" disabled={saving} onClick={close}>{sure ? "Press again to throw away" : "Cancel"}</button>
          <button className="mp-btn" disabled={saving || busy || !ticked.length}>{saving ? "Saving…" : ticked.length ? `Add ${ticked.length === 1 ? "it" : ticked.length}, ${gbp(total)}` : "Add"}</button>
        </div>
      </form>
    </dialog>
  );
}

function Pounds({ value, label, bad, onChange }: { value: number | null; label: string; bad: boolean; onChange: (v: number | null) => void }) {
  const [text, setText] = useState(value === null ? "" : (value / 100).toFixed(2));
  return <span className={bad ? "mp-pounds bad" : "mp-pounds"}>£<input value={text} inputMode="decimal" aria-label={label} aria-invalid={bad} placeholder="0.00"
    onChange={(e) => { setText(e.target.value); const p = toPence(e.target.value); onChange(p && p > 0 ? p : null); }} /></span>;
}

/** The kept photo of a receipt. */
export function PhotoView({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [gone, setGone] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => { const el = box.current; el?.showModal(); return () => el?.close(); }, []);
  const remove = async () => {
    if (!sure) return setSure(true);
    const photos = await getPhotos();
    const done = gone || (await photos?.delete(entry.photo!).then(() => true, () => false));
    onClose();
    if (!done) return say("That photo couldn't be deleted. Only the person who added it, or the owner, can.");
    update((s) => ({ ...s, ledger: s.ledger.map((e) => { if (e.photo !== entry.photo) return e; const { photo: _, ...rest } = e; return rest; }) }));
    say("Photo deleted");
  };
  return (
    <dialog ref={box} className="mp-sheet mp-photo" aria-label={`Receipt for ${entry.name}`} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div><h2>{entry.name}, {gbp(entry.amount)}</h2><p className="mp-sub">{shortDate(entry.date)}</p>
        {gone ? <p className="mp-empty">This photo isn&apos;t there any more.</p> : <img src={`/_blob/${entry.photo}`} alt={`Receipt from ${entry.name}`} onError={() => setGone(true)} />}
        <div className="mp-sheet-foot"><button className="mp-btn mp-btn-quiet" onClick={() => void remove()}>{sure ? "Press again, this can't be undone" : "Delete photo"}</button><span /><button className="mp-btn" onClick={onClose}>Close</button></div></div>
    </dialog>
  );
}
