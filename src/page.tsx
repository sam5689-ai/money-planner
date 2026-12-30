
import { createRoot } from "react-dom/client";
import { useMemo, useState, type ComponentType } from "react";
import { derive, hasAccounts, newPlan, upToDate, type PayRepeat } from "./model";
import { defaultPayday } from "./sample";
import { payFields, settingsForm } from "./forms";
import { Receipts } from "./receipts";
import { MonthChip } from "./month";
import { Chat } from "./chat";
import { closeSample, create, openSample, resolveConflict, toggleTheme, undo, useHash, usePlanner, useTheme, useToday, type Sync } from "./store";
import { Fields, Icon, Sheet, readFields, type Field, type SheetSpec } from "./ui";
import { Accounts, ShortBanner, Bills, Budgets, Debts, Goals, Overview, BankBanner, IncomeBanner, PaydayBanner, Reports, Spending, type ViewProps } from "./views";

const VIEWS: { id: string; label: string; View: ComponentType<ViewProps> }[] = [
  { id: "overview", label: "Overview", View: Overview },
  { id: "accounts", label: "Accounts", View: Accounts },
  { id: "spending", label: "Spending", View: Spending },
  { id: "budgets", label: "Budgets", View: Budgets },
  { id: "bills", label: "Bills", View: Bills },
  { id: "goals", label: "Goals", View: Goals },
  { id: "debts", label: "Debts", View: Debts },
  { id: "reports", label: "Reports", View: Reports },
];

function PlannerPage() {
  const snap = usePlanner();
  const theme = useTheme();
  const today = useToday();
  const hash = useHash();
  const [sheet, setSheet] = useState<SheetSpec | null>(null);
  const [scan, setScan] = useState<File[] | null>(null);
  const [asking, setAsking] = useState(false);
  const plan = useMemo(() => snap.plan && upToDate(snap.plan, today), [snap.plan, today]);
  const d = useMemo(() => (plan ? derive(plan, today) : null), [plan, today]);
  const view = VIEWS.find((v) => v.id === hash) ?? VIEWS[0];

  if (!plan || !d) {
    return (
      <div className="mp" data-theme={theme}>
        {snap.status === "setup" ? <Setup today={today} guest={snap.guest} /> : (
          <main className="mp-wait" role="status">
            {snap.status === "loading" ? "Opening your plan…" : snap.status === "waiting" ? <p>The shared plan isn&apos;t ready yet. Ask the person who invited you to open their Money Planner once. This page opens by itself after that.</p>
              : snap.status === "gone" ? <p>You can&apos;t open the shared plan right now. Ask the person who shared it to check you&apos;re still an Editor.</p> : <>
              <p>Your plan isn&apos;t answering yet. Check your connection. It opens by itself once it does.</p>
              <button className="mp-btn mp-btn-soft" onClick={openSample}>Look around with example money</button></>}
          </main>
        )}
      </div>
    );
  }
  const props: ViewProps = { s: plan, d, open: setSheet, shared: snap.shared, scan: setScan, ask: () => setAsking(true), sample: snap.sample };
  return (
    <div className="mp" data-theme={theme}>
      <a href="#overview" className="mp-home" aria-label="Money Planner">£</a>
      <MonthChip s={plan} today={today} />
      <nav className="mp-nav" aria-label="Money Planner">
        
        <div className="mp-tabs">
          {VIEWS.map((v) => <a key={v.id} href={`#${v.id}`} aria-current={v === view ? "page" : undefined}><Icon name={v.id} /><span>{v.label}</span></a>)}
        </div>
      </nav>
        <div className="mp-tools">
          <button onClick={toggleTheme} aria-label={theme === "dark" ? "Use light mode" : "Use dark mode"} title={theme === "dark" ? "Light mode" : "Dark mode"}><Icon name={theme === "dark" ? "sun" : "moon"} /></button>
          <a href="#accounts" className="mp-phone" aria-label="Accounts" aria-current={view.id === "accounts" ? "page" : undefined}><Icon name="accounts" /></a>
          {!(d.multi && hasAccounts(plan)) && <button onClick={() => setSheet(settingsForm(plan, d))} aria-label={d.multi ? "Bank balance" : "Bank and payday"} title={d.multi ? "Bank balance" : "Bank and payday"}><Icon name="gear" /></button>}
        </div>
      <main className="mp-main">
        {snap.sample && <div className="mp-banner" role="status"><p><b>This is example money.</b> Try anything, nothing is saved.</p><button className="mp-btn" onClick={closeSample}>Set up my own</button></div>}
        {!snap.sample && <SyncBanner sync={snap.sync} />}
        <BankBanner {...props} />
        <PaydayBanner {...props} />
        <IncomeBanner {...props} />
        {view.id === "overview" && <ShortBanner {...props} />}
        <div key={view.id} className="mp-view"><view.View {...props} /></div>
      </main>
      {sheet && <Sheet spec={sheet} onClose={() => setSheet(null)} />}
      {scan && <Receipts s={plan} today={today} sample={snap.sample} files={scan} onClose={() => setScan(null)} />}
      {asking && <Chat s={plan} today={today} sample={snap.sample} onClose={() => setAsking(false)} />}
      <div className="mp-toasts" aria-live="polite">
        {snap.toast && <div key={snap.toast.key} className="mp-toast">{snap.toast.text}{snap.toast.undo && <button onClick={undo}>Undo</button>}</div>}
      </div>
    </div>
  );
}

function SyncBanner({ sync }: { sync: Sync }) {
  if (sync === "conflict") return (
    <div className="mp-banner warn" role="alert"><p><b>Your plan was also changed on another device.</b> Which one do you want to keep?</p>
      <button className="mp-btn" onClick={() => resolveConflict("theirs")}>The other device&apos;s</button>
      <button className="mp-btn mp-btn-quiet" onClick={() => resolveConflict("mine")}>This one</button></div>
  );
  const text: Partial<Record<Sync, [string, string]>> = {
    offline: ["No connection.", "Your changes are kept in this browser and save by themselves once you're back."],
    readonly: ["This page can't save for you.", "Changes stay in this browser only. Ask the owner to share it with you as a Contributor."],
    full: ["There's no room left to save.", "Your changes stay in this browser only."],
    local: ["Saved in this browser only.", "Sign in to Claude to keep your plan across devices."],
  };
  const t = text[sync];
  return t ? <div className="mp-banner warn" role="status"><p><b>{t[0]}</b> {t[1]}</p></div> : null;
}

const STARTERS = ["Food", "Transport", "Fun", "Home", "Clothes", "Gifts"];

// What's typed into the first form survives a reload in this tab.
const DRAFT = "money-planner:setup";
function readDraft(): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
function keepDraft(form: HTMLFormElement) {
  try {
    sessionStorage.setItem(DRAFT, JSON.stringify(Object.fromEntries(new FormData(form))));
  } catch {
    // Not kept, then.
  }
}

function Setup({ today, guest }: { today: string; guest: boolean }) {
  const [draft] = useState(readDraft);
  const fill = (f: Field): Field => ({ ...f, value: draft[f.name] ?? f.value });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const pay = payFields({ next: defaultPayday(today), every: "monthly" }).map(fill);
  const budgets: Field[] = STARTERS.map((name) => ({ name: `b-${name}`, label: name, type: "money" as const, optional: true })).map(fill);
  return (
    <main className="mp-setup">
      <div>
        <h1>Know what&apos;s safe to spend. <em>Every day until payday.</em></h1>
        <p>Start with what&apos;s in the bank and when you&apos;re next paid. You can add bills, goals and debts afterwards.</p>
        <button className="mp-btn mp-btn-soft" onClick={openSample}>Look around with example money</button>
        {guest && <p className="mp-sub">Meant to be sharing someone&apos;s plan? Ask them to make you an Editor, then open this page again.</p>}
      </div>
      <form noValidate className="mp-card mp-paper" onInput={(e) => keepDraft(e.currentTarget)} onSubmit={(e) => {
        e.preventDefault();
        const { values, errors: found } = readFields([...pay, ...budgets], new FormData(e.currentTarget));
        if (!found.next && (values.next as string) <= today) found.next = "Pick a day after today";
        setErrors(found);
        const bad = Object.keys(found)[0];
        if (bad) return (e.currentTarget.elements.namedItem(bad) as HTMLElement | null)?.focus();
        create(newPlan({
          bank: values.bank as number, pay: values.pay as number, payday: values.next as string, every: values.every as PayRepeat,
          budgets: STARTERS.map((name) => ({ name, limit: values[`b-${name}`] as number })).filter((b) => b.limit > 0),
        }));
      }}>
        <h2>Bank and payday</h2>
        <div className="mp-pairs"><Fields fields={pay} errors={errors} /></div>
        <h2>Budgets for each pay period</h2>
        <p className="mp-sub">Leave any you don&apos;t need empty. You can rename them and add others later.</p>
        <div className="mp-pairs three"><Fields fields={budgets} errors={errors} /></div>
        <button className="mp-btn">Start my plan <Icon name="arrow" size={15} /></button>
      </form>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<PlannerPage />);
