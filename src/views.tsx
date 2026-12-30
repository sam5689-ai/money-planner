
import { useMemo, useState, type ReactNode } from "react";
import {
  byShop, shopOf, comesIn, isAway, sendTransfer, transfersOf, accountFor, accountName, hasAccounts, signedFor, topUp, addDays, addEntry, bankSeries, diffDays, gbp, getPaid, goalFinish, guessBudget, monthLong, monthRows, monthShort,
  monthYear, moveBudget, MONTHLY_SHARE, nthPayday, payDebt, receiveIncome, setBank, toPence, parseQuick, payBill, relativeDay, removeEntry, setAside, shortDate, simulateDebt, tightest,
  type Entry, type BudgetView, type Derived, type DueBill, type Finish, type PlannerState,
} from "./model";
import { Donut, LineChart, Ring, Water, type Point, type Slice } from "./charts";
import { accountForm, assignForm, findTransfer, regularForm, transferForm, unplaced, billForm, budgetForm, debtForm, goalForm, incomeForm } from "./forms";
import { AskButton } from "./chat";
import { PhotoView, ScanButton, WhatYouBuy } from "./receipts";
import { update } from "./store";
import { Bar, Card, Dots, Empty, Icon, Pill, Stepper, colorVar, type SheetSpec } from "./ui";

export interface PartProps { s: PlannerState; d: Derived; open: (spec: SheetSpec | null) => void; shared?: boolean }
export interface ViewProps extends PartProps { scan: (files: File[]) => void; ask: () => void; sample: boolean }

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const add = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function Headline({ main, aside, facts = [], action }: { main: string; aside?: string; facts?: ReactNode[]; action?: ReactNode }) {
  return (
    <div className="mp-headline">
      <div>
        <h1>{main} {aside && <em>{aside}</em>}</h1>
        {facts.length > 0 && <p>{facts.map((f, i) => <span key={i}>{f}</span>)}</p>}
      </div>
      {action}
    </div>
  );
}

function finishText(f: Finish, today: string) {
  return f.paydays === null ? "Not at this rate" : f.paydays === 0 ? "This period" : shortDate(f.date!, today);
}

/** Plans with several incomes run by the month, not by payday. */
const words = (d: Derived) => (d.multi ? { one: "month", many: "months" } : { one: "payday", many: "paydays" });

// ---------- Overview ----------

function QuickAdd({ s, d, scan, ask }: ViewProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  // Starts on whichever account was spent from last.
  const account = accountFor(s, chosen ?? s.ledger.findLast((e) => e.kind === "spend" && accountName(s, e.account) && !isAway(s, e.account))?.account);
  return (
    <form className="mp-quick" onSubmit={(e) => {
      e.preventDefault();
      const q = parseQuick(text);
      setError(!q);
      if (!q) return;
      const away = isAway(s, account);
      const ref = q.income || away ? undefined : guessBudget(s, q.name);
      const budget = s.budgets.find((b) => b.id === ref)?.name;
      update((x) => addEntry(x, { date: d.today, kind: q.income ? "income" : "spend", name: q.name, amount: q.amount, ref, account }),
        q.income ? `${gbp(q.amount)} added to ${accountName(s, account) ?? "your bank"}`
          : `${q.name} ${gbp(q.amount)} added${budget ? ` to ${budget}` : away ? ` to ${accountName(s, account)}` : s.budgets.length ? ". Pick its budget under Spending" : ""}`);
      setText("");
    }}>
      <div className={error ? "mp-quick-box bad" : "mp-quick-box"}>
        <input value={text} onChange={(e) => { setText(e.target.value); setError(false); }} aria-label="Add spending"
          aria-invalid={error} aria-describedby="quick-note" placeholder="Add spending, like coffee 4.50" autoComplete="off" />
        <button className="mp-btn">Add <Icon name="arrow" size={15} /></button>
      </div>
      <small id="quick-note" className={error ? "mp-error" : undefined}>
        {error ? "Type a name and an amount, like coffee 4.50" : "Start with + for money coming in"}
      </small>
      <div className="mp-helpers"><AskButton onPress={ask} /><ScanButton onPick={scan} /></div>
      {hasAccounts(s) && <label className="mp-from">Account <select aria-label="Account" value={account} onChange={(e) => setChosen(e.target.value)}>{s.accounts!.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
    </form>
  );
}

function BankCard({ s, d, height, title = "Money in the bank" }: { s: PlannerState; d: Derived; height?: number; title?: string }) {
  const [week, setWeek] = useState(false);
  const from = week ? addDays(d.today, -6) : d.start > addDays(d.today, -1) ? addDays(d.today, -1) : d.start;
  const to = week ? addDays(d.today, 7) : d.payday > d.today ? d.payday : addDays(d.today, 7);
  const series = useMemo(() => bankSeries(s, from, to, d.today), [s, from, to, d.today]);
  const ahead = series.map((p, i) => ({ p, i })).filter(({ p }) => p.date >= d.today && (d.multi || p.date < d.payday));
  const low = ahead.reduce((a, b) => (b.p.balance < a.p.balance ? b : a), ahead[0] ?? { p: series[0], i: 0 });
  const now = series.findIndex((p) => p.date === d.today);
  const points: Point[] = series.map((p, i) => ({
    value: p.balance, bar: p.future ? p.bills : p.spent, future: p.future,
    label: <>{i === low.i && p.future ? "Lowest " : ""}<b>{gbp(p.balance)}</b> {relativeDay(p.date, d.today)}{p.spent + p.bills > 0 ? `, ${gbp(p.spent + p.bills)} out` : ""}</>,
  }));
  if (s.needsBank) return <Card tone="rose" icon="line" title={title}><Empty>Add today&apos;s balance and this shows where it goes over the next month.</Empty></Card>;
  return (
    <Card tone="rose" icon="line" title={title} aside={
      <div className="mp-switch" role="group" aria-label="Range">
        <button aria-pressed={week} onClick={() => setWeek(true)}>Week</button>
        <button aria-pressed={!week} onClick={() => setWeek(false)}>{d.multi ? "Month" : "Pay period"}</button>
      </div>}>
      <LineChart stepped points={points} rest={low.i} dots={[now]} height={height}
        ends={[shortDate(from), "Today", to === d.payday && !d.multi ? "Payday" : shortDate(to)]}
        summary={`${title}, day by day. Dotted is planned bills and pay.`} />
    </Card>
  );
}

function PayBill({ item, className = "mp-tick" }: { item: DueBill; className?: string }) {
  return (
    <button className={className} aria-label={item.kind === "income" ? `Mark ${item.bill.name} received` : `Mark ${item.bill.name} paid`} title={item.kind === "income" ? "Mark received" : "Mark paid"}
      onClick={() => tickBill(item)}><Icon name="check" size={14} />{className !== "mp-tick" && "Mark paid"}</button>
  );
}
function tickBill({ bill, kind }: DueBill) {
  if (kind === "income") return update((s) => receiveIncome(s, bill.id, bill.amount, todayNow()), `${bill.name} arrived. ${gbp(bill.amount)} added to the bank.`);
  if (kind === "move") return update((s) => sendTransfer(s, bill.id, todayNow()), `${gbp(bill.amount)} moved, ${bill.name}`);
  if (kind === "debt") return update((s) => payDebt(s, bill.id, todayNow()), `${bill.name} paid. ${gbp(bill.amount)} left the bank.`);
  // The date is read at press time so a page left open overnight stays right.
  update((s) => payBill(s, bill.id, todayNow()), `${bill.name} paid. ${gbp(bill.amount)} left the bank.`);
}
const todayNow = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())).toISOString().slice(0, 10);
};

function DateTag({ date, today, unsure }: { date: string; today: string; unsure?: boolean }) {
  if (unsure) return <>{shortDate(date)}<span className="mp-guess" title="This date is a guess">?</span></>;
  return date < today ? <Pill kind="warn">Late, {shortDate(date)}</Pill> : <>{relativeDay(date, today)}</>;
}

/** Only a bill's earliest unpaid date can be ticked; the rest wait their turn. */
const firstOf = (list: DueBill[], i: number) => list.findIndex((x) => x.bill.id === list[i].bill.id) === i;

export function Overview(p: ViewProps) {
  const { s, d, open } = p;
  const hot = tightest(d);
  const next = d.agenda.find((a) => !comesIn(a));
  const latest = s.ledger.filter((e) => e.kind === "spend" && !isAway(s, e.account)).sort((a, b) => b.date.localeCompare(a.date) || s.ledger.indexOf(b) - s.ledger.indexOf(a)).slice(0, 4);
  const status = s.needsBank ? <Pill>Needs your balance</Pill> : d.safe < 0 ? <Pill kind="warn">Short</Pill>
    : d.budgetTotal - d.spent > d.safe ? <Pill>Tight</Pill> : <Pill kind="lime">On track</Pill>;
  const parts: [string, number][] = d.multi
    ? [["Bank", d.bank], ["Money in", d.incomeDue], ["Bills", -d.billsDue], ["Debts", -d.debtsDue]]
    : [["Bank", d.bank], ["Bills", -d.billsDue], ["Goals", -d.goalsHome], ["Debts", -d.debtsDue]];
  return (
    <div className="mp-overview">
      <div className="mp-col">
        <div className="mp-hero">
          <p className="mp-date">{longDate(d.today)}{p.shared && ", shared plan"}</p>
          <h1>{s.needsBank ? "What's in the bank today?" : d.safe < 0 ? `You're ${gbp(-d.safe)} short ${d.multi ? `by ${shortDate(d.lowDate!)}` : "before payday"}.` : d.perDay === 0 ? `Hold off spending until ${d.multi ? "more comes in" : "payday"}.` : `You can spend ${gbp(d.perDay)} a day.`}{" "}
            <em>{s.needsBank ? "Then you'll see what's safe." : d.safe < 0 ? "Something can wait." : hot ? `Go easy on ${hot.name.toLowerCase()}.` : "You're on pace."}</em></h1>
          <p>{next ? <>{next.bill.name} takes <b>{gbp(next.bill.amount)}</b> {next.date < d.today ? "and is late" : /^T/.test(relativeDay(next.date, d.today)) ? relativeDay(next.date, d.today).toLowerCase() : `on ${shortDate(next.date)}`}</> : "No bills left before payday"}</p>
          <QuickAdd {...p} />
        </div>
        <div className="mp-o-bank"><BankCard s={s} d={d} /></div>
        <Card tone="violet" icon="goals" title="Goals" className="mp-o-goals" aside={<span className="mp-soft">{d.goalsDue > 0 ? `${gbp(d.goalsDue)} still to save` : "All set aside"}</span>}>
          {d.goals.length ? (
            <div className="mp-goal-tiles">
              {d.goals.slice(0, 3).map((g) => {
                const amount = Math.min(2000, g.left);
                return (
                  <div key={g.id}>
                    <div className="mp-badge" style={{ "--p": `${Math.min(100, (g.saved / g.target) * 100)}%` } as React.CSSProperties}><span>{Math.floor(Math.min(1, g.saved / g.target) * 100)}%</span></div>
                    <b>{g.name}</b>
                    <small>{gbp(g.saved)} of {gbp(g.target)}</small>
                    {amount > 0 ? <button onClick={() => update((x) => setAside(x, "goal", [{ id: g.id, name: g.name, amount }], d.today), `${gbp(amount)} set aside for ${g.name}`)}>Add {gbp(amount)} <Icon name="arrow" size={13} /></button> : <small>Reached</small>}
                  </div>
                );
              })}
            </div>
          ) : <Empty>Saving for something? <button className="mp-link" onClick={() => open(goalForm(s))}>Add a goal</button></Empty>}
        </Card>
      </div>

      <div className="mp-col">
        <Card tone="ocean" icon="shield" title="Safe to spend" aside={status} className="mp-o-safe">
          <Water level={1 - d.used} />
          <div className="mp-safe">
            <div><Dots>{s.needsBank ? "£?" : gbp(d.safe)}</Dots><p>{d.multi ? <>{s.needsBank ? "Add your balance to see this" : `your tightest day is ${shortDate(d.lowDate!)}`}</> : <>until payday, {shortDate(d.payday)}</>}</p></div>
            <Ring value={d.used} />
          </div>
          <dl className={d.multi ? "mp-parts wide" : "mp-parts"}>{parts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{k === "Bank" && s.needsBank ? "£?" : gbp(d.multi ? Math.round(v / 100) * 100 : v)}</dd></div>)}</dl>
          {d.multi && <p className="mp-foot">Up to {shortDate(d.payday)}. Budgets come out of what&apos;s safe.</p>}
        </Card>
        <Card icon="budgets" title="Budgets" className="mp-o-budgets" aside={d.budgets.length > 0 && <Pill>{leftText(d.budgetTotal - d.spent)}</Pill>}>
          {d.budgets.length ? <>
            <Donut size={190} stroke={20} total={d.budgetTotal} slices={budgetSlices(d)} label="Spent by budget">
              <b>{gbp(d.spent)}</b><small>of {gbp(d.budgetTotal)}</small><em>{plural(diffDays(d.today, s.pay.next), "day")} left</em>
            </Donut>
            <ul className="mp-lines">
              {d.budgets.map((b) => (
                <li key={b.id}>
                  <div><span><i className="mp-swatch" style={{ background: colorVar(b.color) }} />{b.name}</span><span>{b.week && "this week "}<b>{gbp((b.week ?? b).spent)}</b> / {gbp(b.week ? b.week.limit : b.limitNow)}</span></div>
                  <Bar value={part(b)} color={colorVar(b.color)} />
                </li>
              ))}
              {d.unbudgeted > 0 && <li><div><span><i className="mp-swatch" style={{ background: "var(--ink-3)" }} />No budget</span><b>{gbp(d.unbudgeted)}</b></div></li>}
            </ul>
          </> : <Empty>Give your spending some limits. <button className="mp-link" onClick={() => open(budgetForm(s))}>Add a budget</button></Empty>}
        </Card>
      </div>

      <div className="mp-col">
        <Card icon="bills" title="Coming up" className="mp-o-coming">
          {d.multi ? <>
            <p className="mp-sub">{gbp(d.billsDue + d.debtsDue)} out and {gbp(d.incomeDue)} in by {shortDate(d.payday)}</p>
            <ul className="mp-coming">
              {d.agenda.slice(0, 12).map((b, i, all) => (
                <li key={b.bill.id + b.date} className={comesIn(b) ? "in" : undefined}>
                  <span><DateTag date={b.date} today={d.today} unsure={b.bill.unsure} /></span><b>{b.bill.name}</b><span>{comesIn(b) ? "+" : ""}{gbp(b.bill.amount)}</span>
                  {firstOf(all, i) ? <PayBill item={b} /> : <i />}
                </li>
              ))}
              {d.agenda.length > 12 && <li className="mp-payday"><a className="mp-link" href="#bills">See all {d.agenda.length}</a></li>}
            </ul>
          </> : <>
          <p className="mp-sub">{d.billsDue ? `${gbp(d.billsDue)} to pay before payday` : "Nothing to pay before payday"}</p>
          <ul className="mp-coming">
            {d.due.slice(0, 7).map((b, i, all) => (
              <li key={b.bill.id + b.date} className={i === 0 ? "first" : undefined}>
                <span><DateTag date={b.date} today={d.today} /></span><b>{b.bill.name}</b><span>{gbp(b.bill.amount)}</span>
                {firstOf(all, i) ? <PayBill item={b} /> : <i />}
              </li>
            ))}
            {d.due.length > 7 && <li><a className="mp-link" href="#bills">{plural(d.due.length - 7, "more bill")}</a></li>}
            <li className="mp-payday"><Pill kind="lime">Payday {shortDate(d.payday)} <b>+{gbp(s.pay.amount)}</b></Pill></li>
            {d.later.slice(0, 2).map((b) => (
              <li key={b.bill.id + b.date} className="later"><span>{relativeDay(b.date, d.today)}</span><b>{b.bill.name}</b><span>{gbp(b.bill.amount)}</span><i /></li>
            ))}
          </ul>
          </>}
          {!s.bills.length && <button className="mp-btn mp-btn-soft" onClick={() => open(billForm(s, d.today))}><Icon name="plus" size={15} /> Add a bill</button>}
        </Card>
        <Card tone="forest" icon="spending" title="Latest" className="mp-o-latest" aside={<a className="mp-outline" href="#spending">View all</a>}>
          {latest.length ? <ul className="mp-latest">
            {latest.map((e) => <li key={e.id}><span><b>{e.name}</b><small>{s.budgets.find((b) => b.id === e.ref)?.name ?? "No budget"}</small></span><span><b>{gbp(e.amount)}</b><small>{relativeDay(e.date, d.today)}</small></span></li>)}
          </ul> : <Empty>What you spend shows up here.</Empty>}
        </Card>
      </div>
    </div>
  );
}

const longDate = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const part = (b: BudgetView) => {
  const limit = b.week ? b.week.limit : b.limitNow;
  const spent = (b.week ?? b).spent;
  return limit > 0 ? spent / limit : spent ? 1 : 0;
};
const leftText = (n: number) => (n >= 0 ? `${gbp(n)} left` : `${gbp(-n)} over`);
function budgetSlices(d: Derived): Slice[] {
  return d.budgets.map((b) => ({ id: b.id, name: b.name, value: b.spent, color: b.color, text: gbp(b.spent) }));
}

/** Shown once payday arrives, until the money is recorded. */
export function IncomeBanner({ d, open }: ViewProps) {
  const [first, ...more] = d.incomeWaiting;
  if (!first) return null;
  const { bill } = first;
  return (
    <div className="mp-banner" role="status">
      <p><b>{bill.name} was due {first.date === d.today ? "today" : shortDate(first.date)}.</b> Has {gbp(bill.amount)} arrived?{more.length ? ` Then ${plural(more.length, "more")} to check.` : ""}</p>
      <button className="mp-btn" onClick={() => tickBill(first)}>Yes, add it</button>
      <button className="mp-btn mp-btn-quiet" onClick={() => open({
        title: `How much from ${bill.name}?`, submit: "Add it",
        fields: [{ name: "amount", label: "Arrived this time", type: "money", min: 1 }],
        onSubmit: (v) => update((x) => receiveIncome(x, bill.id, v.amount as number, d.today), `${gbp(v.amount as number)} added to the bank.`),
      })}>A different amount</button>
    </div>
  );
}

/** For a plan that was set up without a balance. */
export function BankBanner({ s, d }: ViewProps) {
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  if (!s.needsBank) return null;
  return (
    <form className="mp-banner" onSubmit={(e) => {
      e.preventDefault();
      const amount = toPence(text);
      setBad(amount === null);
      if (amount !== null) update((x) => setBank(x, amount, d.today), "Balance saved");
    }}>
      <p><b>One thing left: today&apos;s bank balance.</b> {bad ? "Enter an amount, like 240 or -150." : "Use a minus if you're overdrawn."}</p>
      <label className="mp-balance">£<input value={text} onChange={(e) => setText(e.target.value)} aria-label="Bank balance today" aria-invalid={bad} autoComplete="off" /></label>
      <button className="mp-btn">Save</button>
      <a className="mp-btn mp-btn-quiet" href="#accounts">I have several accounts</a>
    </form>
  );
}

export function PaydayBanner({ s, d, open }: ViewProps) {
  if (!d.payIsDue) return null;
  return (
    <div className="mp-banner" role="status">
      <p><b>{d.payday === d.today ? "It's payday." : `Payday was ${shortDate(d.payday)}.`}</b> Has {gbp(s.pay.amount)} arrived?</p>
      <button className="mp-btn" onClick={() => update((x) => getPaid(x, x.pay.amount, d.today), `${gbp(s.pay.amount)} added. A new pay period has started.`)}>Yes, add it</button>
      <button className="mp-btn mp-btn-quiet" onClick={() => open({
        title: "How much arrived?", submit: "Add pay",
        fields: [{ name: "amount", label: "Pay this time", type: "money", min: 1 }],
        onSubmit: (v) => update((x) => getPaid(x, v.amount as number, d.today), `${gbp(v.amount as number)} added. A new pay period has started.`),
      })}>A different amount</button>
    </div>
  );
}

// ---------- Spending ----------

/** On a phone the shops sit below their payments, so bring those into view. */
const showLine = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });

export function Spending({ s, d, scan, sample }: ViewProps) {
  const [photo, setPhoto] = useState<Entry | null>(null);
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [split, setSplit] = useState<"budget" | "shop">("budget");
  const [shop, setShop] = useState<string | null>(null);
  const known = new Set(s.budgets.map((b) => b.id));
  const refOf = (ref?: string) => (ref && known.has(ref) ? ref : "none");
  const source = all ? s.ledger : s.ledger.filter((e) => e.date >= d.start);
  const shops = byShop(source.filter((e) => !isAway(s, e.account)));
  const at = shop ? shops.find((x) => x.id === shop) ?? { id: shop, name: shop[0].toUpperCase() + shop.slice(1), total: 0, visits: 0 } : null;
  const rows = source
    .filter((e) => (!shop || (e.kind === "spend" && !isAway(s, e.account) && shopOf(e.name) === shop)) && (all || (e.kind === "spend" && !isAway(s, e.account))) && (!focus || !isAway(s, e.account)) && (!focus || (e.kind === "spend" && refOf(e.ref) === focus)) && e.name.toLowerCase().includes(query.trim().toLowerCase()))
    .map((e, i) => ({ e, i }))
    .sort((a, b) => b.e.date.localeCompare(a.e.date) || b.i - a.i)
    .map((r) => r.e);
  const [limit, setLimit] = useState(40);
  const groups = [...d.budgets.map((b) => ({ id: b.id, name: b.name, value: b.spent, color: colorVar(b.color) })), { id: "none", name: "No budget", value: d.unbudgeted, color: "var(--ink-3)" }]
    .filter((g) => g.value > 0).sort((a, b) => b.value - a.value);
  const days = Array.from({ length: diffDays(d.start, d.today) + 1 }, (_, i) => addDays(d.start, i));
  let running = 0;
  const points: Point[] = days.map((day) => {
    const n = add(d.spends.filter((e) => e.date === day).map((e) => e.amount));
    running += n;
    return { value: running, bar: n, label: <><b>{gbp(running)}</b> by {relativeDay(day, d.today).replace("Today", "today").replace("Yesterday", "yesterday")}{n ? `, ${gbp(n)} that day` : ""}</> };
  });
  const average = days.length > 0 ? Math.round(d.spent / days.length / 100) * 100 : 0;
  return <>
    {photo && <PhotoView entry={photo} onClose={() => setPhoto(null)} />}
    <Headline action={<ScanButton onPick={scan} className="mp-btn" />} main={d.spent ? `${gbp(d.spent)} spent since ${shortDate(d.start)}.` : "Nothing spent yet."} aside={groups[0] && `Mostly ${groups[0].id === "none" ? "outside a budget" : groups[0].name.toLowerCase()}.`}
      facts={[<><b>{gbp(average)}</b> a day so far</>, <><b>{gbp(d.perDay)}</b> a day from here</>, d.multi ? <><b>{plural(diffDays(d.today, s.pay.next), "day")}</b> left this month</> : <><b>{plural(d.daysLeft, "day")}</b> to payday</>]} />
    <div className="mp-grid">
      <Card tone="rose" icon="line" title="Adding up" className="w8">
        {points.length > 1 ? <LineChart points={points} rest={points.length - 1} ends={[shortDate(d.start), "Today"]} summary="Total spent, day by day" />
          : <Empty>The line starts tomorrow.</Empty>}
      </Card>
      <Card tone="ocean" icon="shield" title="Safe to spend" className="w4">
        <Water level={1 - d.used} /><Dots>{s.needsBank ? "£?" : gbp(d.safe)}</Dots><p>{d.multi ? `your tightest day is ${shortDate(d.lowDate!)}` : `${plural(d.daysLeft, "day")} until payday, ${shortDate(d.payday)}`}</p>
      </Card>
      <Card icon="spending" title={at ? at.name : all ? "Everything" : d.multi ? "This month" : "This pay period"} className="w8" aside={
        <div className="mp-switch paper" role="group" aria-label="Which entries"><button aria-pressed={!all} onClick={() => setAll(false)}>This period</button><button aria-pressed={all} onClick={() => setAll(true)}>Everything</button></div>}>
        <label className="mp-search"><Icon name="search" size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search entries" /><b>{all && !focus && !shop ? plural(rows.length, "entry").replace("entrys", "entries") : gbp(add(rows.map((e) => e.amount)))}</b></label>
        {at && <p key={at.id} className="mp-at" ref={showLine}><span><b>{gbp(at.total)}</b> {all ? "in all" : d.multi ? "this month" : "this pay period"}, {plural(at.visits, "payment")}{at.visits > 1 && `, about ${gbp(Math.round(at.total / at.visits / 100) * 100)} each`}</span>
          <button className="mp-link" onClick={() => setShop(null)}>Show every shop</button></p>}
        {rows.length ? <ul className="mp-entries">
          {rows.slice(0, limit).map((e) => (
            <li key={e.id}>
              <input type="date" value={e.date} max={d.today} aria-label={`Date for ${e.name}`} disabled={e.kind !== "spend"}
                onChange={(ev) => { const v = ev.target.value; if (v && v <= d.today && v >= "2000-01-01") update((x) => ({ ...x, ledger: x.ledger.map((o) => (o.id === e.id ? { ...o, date: v } : o)) })); }} />
              <div className="mp-what"><b>{e.name}</b>{(e.photo || e.lines?.length) && <button className="mp-link" aria-label={`Receipt for ${e.name}`} onClick={() => setPhoto(e)}><Icon name="spending" size={14} />Receipt</button>}{hasAccounts(s) && e.account && (e.kind === "spend" && accountName(s, e.account) ? (
                <select value={e.account} aria-label={`Account for ${e.name}`} onChange={(ev) => { const account = ev.target.value; update((x) => ({ ...x, ledger: x.ledger.map((o) => (o.id === e.id ? { ...o, account } : o)) })); }}>
                  {s.accounts!.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
              ) : e.kind !== "move" && <small>{accountName(s, e.account) ?? "Removed account"}</small>)}</div>
              {e.kind === "spend" && !isAway(s, e.account) ? (
                <select value={refOf(e.ref)} aria-label={`Budget for ${e.name}`} onChange={(ev) => {
                  const ref = ev.target.value === "none" ? undefined : ev.target.value;
                  update((x) => ({ ...x, ledger: x.ledger.map((o) => (o.id === e.id ? { ...o, ref } : o)) }));
                }}><option value="none">No budget</option>{s.budgets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
              ) : <span className="mp-kind">{KIND[e.kind]}</span>}
              <span className="amt">{e.kind === "income" ? `+${gbp(e.amount)}` : gbp(e.amount)}</span>
              <button className="mp-round" aria-label={`Delete ${e.name}`} onClick={() => update((x) => removeEntry(x, e.id), `${e.name} deleted`)}><Icon name="trash" size={15} /></button>
            </li>
          ))}
        </ul> : <Empty>{query || focus || shop ? "Nothing matches." : "Add your first one from the Overview."}</Empty>}
        {rows.length > limit && <button className="mp-btn mp-btn-soft" onClick={() => setLimit(limit + 100)}>Show more</button>}
      </Card>
      <Card icon="budgets" title="Where it goes" className="w4" aside={
        <div className="mp-switch paper" role="group" aria-label="Split spending by"><button aria-pressed={split === "budget"} onClick={() => { setSplit("budget"); setShop(null); }}>Budgets</button><button aria-pressed={split === "shop"} onClick={() => { setSplit("shop"); setFocus(null); }}>Shops</button></div>}>
        {split === "shop" ? (shops.length ? <>
          <ul className="mp-legend mp-shops">{shops.slice(0, 12).map((x) => (
            <li key={x.id}><button aria-pressed={shop === x.id} onClick={() => { setShop(shop === x.id ? null : x.id); setQuery(""); }}><span>{x.name}<small>{plural(x.visits, "payment")}</small></span><b>{gbp(x.total)}</b></button></li>
          ))}</ul>
          <p className="mp-note">{all ? "Everything so far" : d.multi ? "This month" : "This pay period"}. Press a shop to see its payments</p>
        </> : <Empty>Nothing to split up yet.</Empty>) : groups.length ? <div className="mp-where">
          <Donut size={150} stroke={16} total={d.spent} slices={budgetSlices(d)} focus={focus} label="Spending by budget" />
          <ul className="mp-legend">{groups.map((g) => (
            <li key={g.id}><button aria-pressed={focus === g.id} onClick={() => setFocus(focus === g.id ? null : g.id)}><i className="mp-swatch" style={{ background: g.color }} />{g.name}<b>{gbp(g.value)}</b></button></li>
          ))}</ul>
          <p className="mp-note">Press a name to see its payments</p>
        </div> : <Empty>Nothing to split up yet.</Empty>}
      </Card>
      <WhatYouBuy s={s} today={d.today} sample={sample} entries={source.filter((e) => !isAway(s, e.account))} period={all ? "Everything so far" : d.multi ? "This month" : "This pay period"} />
    </div>
  </>;
}
const KIND = { spend: "Spending", bill: "Bill", goal: "Goal", debt: "Debt", income: "Money in", adjust: "Correction", move: "Moved" };

// ---------- Accounts ----------

/** Says when an account won't cover what's due from it, and offers to fix it. */
export function ShortBanner({ s, d, open }: ViewProps) {
  const [first, ...more] = d.accounts.filter((a) => a.short).sort((a, b) => a.short!.localeCompare(b.short!));
  if (!first) return null;
  const fix = topUp(d, first);
  return (
    <div className="mp-banner warn" role="status">
      <p><b>{shortText(first, d)}</b>{more.length ? ` ${plural(more.length, "other account")} will too.` : ""}</p>
      {fix && <button className="mp-btn" onClick={() => open(transferForm(s, d.today, { from: fix.from.id, to: first.id, amount: fix.amount }))}>Move {gbp(fix.amount)} from {fix.from.name}</button>}
      <a className="mp-btn mp-btn-quiet" href="#accounts">See accounts</a>
    </div>
  );
}
const shortText = (a: Derived["accounts"][number], d: Derived) =>
  a.balance < 0 ? `${a.name} is ${gbp(-a.balance)} overdrawn.` : `${a.name} will run ${gbp(-a.low)} short${a.short! > d.today ? `, from ${shortDate(a.short!)}` : ""}.`;

export function Accounts({ s, d, open }: ViewProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const newAccount = <button className="mp-btn" onClick={() => open(accountForm(s, d.today))}><Icon name="plus" size={15} /> Add an account</button>;
  const a = d.accounts.find((x) => x.id === picked) ?? d.accounts[0];
  if (!a) return <><Headline main="No accounts yet." aside="Add each one with its balance." action={newAccount} /><Card><Empty>Once they&apos;re in, every payment comes out of the right account, and you&apos;ll see if one is about to run short. Your accounts added together replace {s.needsBank ? "the single bank balance" : `the ${gbp(d.bank)} you have as one balance now`}.</Empty></Card></>;
  const short = d.accounts.filter((x) => x.short);
  const waiting = unplaced(s);
  const away = d.accounts.filter((x) => x.away);
  const regular = transfersOf(s).filter((t) => !t.done).sort((x, y) => x.next.localeCompare(y.next));
  const history = s.ledger.map((e, i) => ({ e, i, n: signedFor(e, a.id) })).filter((x) => x.n).sort((x, y) => y.e.date.localeCompare(x.e.date) || y.i - x.i).slice(0, 12);
  return <>
    <Headline main={`${gbp(d.bank)} in ${plural(d.accounts.length - away.length, "account")}.`} aside={short.length ? `${short.length === 1 ? short[0].name : plural(short.length, "account")} will run short.` : "Each one covers what's due."}
      facts={[<>Looking ahead to <b>{shortDate(d.payday)}</b></>, ...away.map((x) => <>{x.name} is separate, with <b>{gbp(x.balance)}</b></>), <>Everyday spending isn&apos;t counted ahead</>]} action={newAccount} />
    {waiting > 0 && <div className="mp-banner" role="status"><p><b>{plural(waiting, "regular payment")} with no account chosen.</b> {waiting === 1 ? "It uses" : "They use"} {d.accounts[0].name} until you choose.</p><button className="mp-btn" onClick={() => open(assignForm(s))}>Choose accounts</button></div>}
    <div className="mp-grid">
      <Card icon="accounts" title="Your accounts" className="w12" aside={d.accounts.length > 1 && <button className="mp-btn mp-btn-small" onClick={() => open(transferForm(s, d.today))}><Icon name="swap" size={14} /> Move money</button>}>
        <ul className="mp-accounts">{d.accounts.map((x) => {
          const fix = topUp(d, x);
          return <li key={x.id}>
            <div className="mp-row"><button className="mp-name" onClick={() => open(accountForm(s, d.today, x))}><b>{x.name} <Icon name="edit" size={13} /></b></button>{x.away && <Pill>Separate</Pill>}<b className="mp-sum">{gbp(x.balance)}</b></div>
            <small>{x.out || x.in ? `${gbp(x.out)} due out, ${gbp(x.in)} due in` : "Nothing due"}</small>
            {x.short && <p><Pill kind="warn">{x.balance < 0 ? "Overdrawn" : `${gbp(-x.low)} short${x.short > d.today ? ` from ${shortDate(x.short)}` : ""}`}</Pill>{fix && <button className="mp-link" onClick={() => open(transferForm(s, d.today, { from: fix.from.id, to: x.id, amount: fix.amount }))}>Top up</button>}</p>}
          </li>;
        })}</ul>
      </Card>
      {away.map((x) => <AwayCard key={x.id} a={x} {...{ s, d, open }} />)}
      {d.accounts.length > 1 && <Card icon="swap" title="Regular transfers" className={away.length % 2 ? "w6" : "w12"} aside={<button className="mp-btn mp-btn-small" onClick={() => open(regularForm(s, d.today))}><Icon name="plus" size={14} /> Add transfer</button>}>
        {regular.length ? <ul className="mp-bills">{regular.map((t) => <li key={t.id}><button className="mp-name" onClick={() => open(regularForm(s, d.today, t))}><span><b>{t.name} <Icon name="edit" size={13} /></b><small><DateTag date={t.next} today={d.today} />{t.auto && ", automatic"}</small></span></button><span>{gbp(t.amount)}</span><PayBill item={{ bill: t, date: t.next, kind: "move" }} /></li>)}</ul>
          : <Empty>Send money between accounts on a set date? Add it, and both accounts will plan for it.</Empty>}
      </Card>}
      <Card icon="bills" title="Coming up" className="w6" aside={<select className="mp-pick" value={a.id} aria-label="Show account" onChange={(e) => setPicked(e.target.value)}>{d.accounts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}>
        {a.items.length ? <ul className="mp-coming">{a.items.map((b, i, all) => <li key={b.bill.id + b.date} className={comesIn(b) ? "in" : undefined}>
          <span><DateTag date={b.date} today={d.today} unsure={b.bill.unsure} /></span><b>{b.bill.name}</b><span>{comesIn(b) ? "+" : ""}{gbp(b.bill.amount)}</span>{firstOf(all, i) ? <PayBill item={b} /> : <i />}</li>)}</ul>
          : <Empty>Nothing due from {a.name} by {shortDate(d.payday)}.</Empty>}
        <button className="mp-btn mp-btn-soft mp-push" onClick={() => open(assignForm(s))}>Change which account pays what</button>
      </Card>
      <Card tone="forest" icon="line" title={`Latest in ${a.name}`} className="w6">
        {history.length ? <ul className="mp-latest">{history.map(({ e, n }) => <li key={e.id}><span><b>{e.name}</b><small>{relativeDay(e.date, d.today)}</small></span><span><b>{n > 0 ? "+" : "−"}{gbp(Math.abs(n))}</b>{e.kind === "move" && <button className="mp-link" onClick={() => update((x) => removeEntry(x, e.id), "Move undone")}>Undo move</button>}</span></li>)}</ul>
          : <Empty>What goes in and out shows up here.</Empty>}
      </Card>
    </div>
  </>;
}

/** Whether a separate account pays for itself, and what it needs if not. */
function AwayCard({ a, s, d, open }: PartProps & { a: Derived["accounts"][number] }) {
  const { income, sent, out } = a.usual;
  const left = income + sent - out;
  const fix = topUp(d, a);
  const rows: [string, number][] = [["Its own income", income], ["Sent from your other accounts", sent], ["Bills and other money out", -out]];
  return (
    <Card tone="ocean" icon="accounts" title={a.name} className="w6" aside={<Pill kind={left < 0 ? "warn" : "lime"}>{!income && !sent && !out ? "Nothing regular yet" : left < 0 ? "Doesn't cover itself" : income >= out ? "Pays for itself" : "Covered by what you send"}</Pill>}>
      <Dots>{gbp(Math.abs(left))}</Dots><p>{left < 0 ? "short" : "left over"} in a usual month</p>
      <ul className="mp-legend plain">{rows.map(([k, v]) => <li key={k}><span>{k}<b>{gbp(v)}</b></span></li>)}</ul>
      <p className="mp-push">{a.short ? <>Needs <b>{gbp(-a.low)}</b> {a.short > d.today ? `by ${shortDate(a.short)}` : "now"} to cover what&apos;s due up to {shortDate(d.payday)}.</> : <>There&apos;s enough in it for everything due up to {shortDate(d.payday)}.</>}</p>
      {fix && <div><button className="mp-btn mp-btn-white mp-btn-small" onClick={() => open(transferForm(s, d.today, { from: fix.from.id, to: a.id, amount: fix.amount }))}>Send {gbp(fix.amount)} from {fix.from.name}</button></div>}
    </Card>
  );
}

// ---------- Budgets ----------

export function Budgets({ s, d, open }: ViewProps) {
  const hot = tightest(d);
  const left = d.budgetTotal - d.spent;
  const newBudget = <button className="mp-btn" onClick={() => open(budgetForm(s))}><Icon name="plus" size={15} /> Add a budget</button>;
  if (!d.budgets.length) return <><Headline main="No budgets yet." aside="Start with food." action={newBudget} /><Card><Empty>A budget is a limit for one kind of spending, by the week or for the whole period.</Empty></Card></>;
  return <>
    <Headline main={left >= 0 ? `${gbp(left)} left in budgets.` : `${gbp(-left)} over budget.`} aside={hot ? `Go easy on ${hot.name.toLowerCase()}.` : "All on pace."}
      facts={[<><b>{gbp(d.budgetTotal)}</b> in all</>, <><b>{Math.round(d.elapsed * 100)}%</b> of the {d.multi ? "month" : "pay period"} gone</>, <><b>{Math.round(d.used * 100)}%</b> spent</>]} action={newBudget} />
    <div className="mp-grid">
      <Card icon="budgets" title="All budgets" className="w8" aside={<Pill>{gbp(d.budgetTotal)} in all</Pill>}>
        <ul className="mp-budgets">
          {d.budgets.map((b) => (
            <li key={b.id}>
              <div className="mp-row">
                <button className="mp-name" onClick={() => open(budgetForm(s, s.budgets.find((x) => x.id === b.id)))}><i className="mp-swatch" style={{ background: colorVar(b.color) }} /><span><b>{b.name} <Icon name="edit" size={13} /></b><small>{b.week ? `${leftText(b.week.left)} this week, to ${shortDate(b.week.end)}` : leftText(b.left)}{!b.week && b.limitNow !== b.limit ? `, ${gbp(Math.abs(b.limitNow - b.limit))} moved ${b.limitNow > b.limit ? "in" : "out"}` : ""}</small></span></button>
                <Stepper value={b.limit} by={1000} label={`${b.name} limit`} note={b.week ? "a week" : d.multi ? "a month" : "a period"} onChange={(limit) => update((x) => ({ ...x, budgets: x.budgets.map((o) => (o.id === b.id ? { ...o, limit } : o)) }))} />
              </div>
              <Bar value={part(b)} color={colorVar(b.color)} label={`${gbp((b.week ?? b).spent)} of ${gbp(b.week ? b.week.limit : b.limitNow)} spent`} />
              {b.week && <p className="mp-weekly"><span>{gbp(b.spent)} of {gbp(b.limitNow)} {d.multi ? `for ${monthLong(d.start)}` : "this pay period"}</span><span>{+(diffDays(d.start, s.pay.next) / 7).toFixed(2)} weeks</span></p>}
            </li>
          ))}
        </ul>
      </Card>
      <MoveMoney key={d.start} d={d} />
    </div>
  </>;
}

function MoveMoney({ d }: { d: Derived }) {
  const room = (b: BudgetView) => (b.week ? Math.min(b.left, b.week.left) : b.left);
  const most = [...d.budgets].sort((a, b) => room(b) - room(a));
  const [from, setFrom] = useState(most[0]?.id);
  const [to, setTo] = useState(most.at(-1)?.id);
  const [amount, setAmount] = useState(1000);
  const source = d.budgets.find((b) => b.id === from) ?? most[0];
  const target = d.budgets.find((b) => b.id === to && b.id !== source.id) ?? d.budgets.find((b) => b.id !== source.id);
  if (!target) return <Card tone="forest" icon="swap" title="Move money" className="w4"><Empty>Add a second budget to move money between them.</Empty></Card>;
  const free = Math.max(0, Math.floor(room(source) / 100) * 100);
  const value = Math.min(amount, free);
  return (
    <Card tone="forest" icon="swap" title="Move money" className="w4" aside={<Pill kind="lime">{gbp(free)} free</Pill>}>
      <Dots>{gbp(value)}</Dots>
      <div className="mp-push">
        <div className="mp-pair">
          <label>From<select value={source.id} onChange={(e) => setFrom(e.target.value)}>{d.budgets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label>To<select value={target.id} onChange={(e) => setTo(e.target.value)}>{d.budgets.filter((b) => b.id !== source.id).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        </div>
        <Slider label="Amount to move" value={value} max={free} by={free >= 1000 ? 500 : 100} text={gbp(value)} onChange={setAmount} />
        <button className="mp-btn mp-btn-white" disabled={value <= 0} onClick={() => update((x) => moveBudget(x, source.id, target.id, value, d.today), `${gbp(value)} moved from ${source.name} to ${target.name}, just for now`)}>Move {gbp(value)}</button>
      </div>
    </Card>
  );
}

function Slider({ label, value, max, by, text, onChange }: { label: string; value: number; max: number; by: number; text: string; onChange: (n: number) => void }) {
  return <input type="range" className="mp-range" aria-label={label} aria-valuetext={text} min={0} max={Math.max(by, Math.ceil(max / by) * by)} step={by} value={value} disabled={max <= 0}
    style={{ "--p": `${max > 0 ? Math.min(100, (value / Math.max(by, Math.ceil(max / by) * by)) * 100) : 0}%` } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />;
}

// ---------- Bills ----------

export function Bills({ s, d, open }: ViewProps) {
  const newBill = <button className="mp-btn" onClick={() => open(billForm(s, d.today))}><Icon name="plus" size={15} /> Add a bill</button>;
  // Debt payments on a fixed day are due like any bill.
  const due = d.multi ? d.agenda.filter((a) => !comesIn(a)) : d.due;
  const dueSum = add(due.map((b) => b.bill.amount));
  const home = s.bills.filter((b) => !isAway(s, b.account));
  const sending = transfersOf(s).filter((t) => isAway(s, t.to) && !isAway(s, t.account));
  const paid = s.ledger.filter((e) => (e.kind === "bill" || (e.kind === "debt" && e.due) || (e.kind === "move" && e.due && isAway(s, e.to))) && !isAway(s, e.account) && e.date >= d.start).reverse();
  if (!s.bills.length && !paid.length) return <><Headline main="No bills yet." aside="Rent is a good place to start." action={newBill} /><Card><Empty>Add what goes out regularly. Safe to spend keeps that money back for you.</Empty></Card></>;
  const enough = d.multi ? d.safe >= 0 : d.bank >= dueSum;
  const next = d.agenda.find((a) => !comesIn(a)) ?? d.later[0];
  const total = due.length + paid.length;
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(d.today, i);
    return { date, amount: add([...d.agenda.filter((a) => !comesIn(a)), ...d.later].filter((b) => b.date === date).map((b) => b.bill.amount)) };
  });
  const peak = Math.max(...week.map((w) => w.amount), 1);
  const monthly = Math.round(add([...home, ...sending].filter((b) => !b.done).map((b) => b.amount * MONTHLY_SHARE[b.repeat])));
  const rest = home.filter((b) => !b.done && b.next >= d.payday).sort((a, b) => a.next.localeCompare(b.next));
  return <>
    <Headline main={dueSum ? `${gbp(dueSum)} of bills left.` : "Bills are done."} aside={s.needsBank ? undefined : !dueSum ? "Nothing until payday." : enough ? "You have enough." : `You're ${gbp(d.multi ? -d.safe : dueSum - d.bank)} short.`}
      facts={[...(next ? [<>{next.bill.name} is next, <b>{relativeDay(next.date, d.today)}</b></>] : []), d.multi ? <><b>{gbp(d.incomeDue)}</b> coming in by {shortDate(d.payday)}</> : <><b>{gbp(d.bank - dueSum)}</b> in the bank after bills</>]} action={newBill} />
    <div className="mp-grid">
      <Card tone="ocean" icon="bills" title="Bills paid" className="w3" aside={s.needsBank ? undefined : enough ? <Pill kind="lime">Covered</Pill> : <Pill kind="warn">Short</Pill>}>
        <Water level={total ? paid.length / total : 1} /><Dots>{`${paid.length}/${total}`}</Dots><p>{d.multi ? "paid this month" : "this pay period"}</p>
        <p className="mp-foot">{gbp(dueSum)} left to pay</p>
      </Card>
      <Card tone="violet" icon="bills" title={next ? next.bill.name : "Next bill"} className="w4" aside={next && <Pill>{relativeDay(next.date, d.today)}</Pill>}>
        {next && <div className="mp-row"><Dots>{gbp(next.bill.amount)}</Dots><PayBill item={next} className="mp-btn mp-btn-white mp-btn-small" /></div>}
        <div className="mp-week" role="img" aria-label={`Next 7 days: ${week.filter((w) => w.amount).map((w) => `${shortDate(w.date)} ${gbp(w.amount)}`).join(", ") || "no bills"}`}>
          {week.map((w, i) => <div key={w.date} title={`${shortDate(w.date)}: ${gbp(w.amount)}`}><span style={{ height: `${w.amount ? 12 + (w.amount / peak) * 88 : 4}%` }} className={w.amount ? (i < 2 ? "soon" : "due") : ""} /><small>{new Date(w.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short" })}</small></div>)}
        </div>
        <p className="mp-foot">{gbp(add(week.map((w) => w.amount)))} due in these 7 days</p>
      </Card>
      <div className="w5"><BankCard s={s} d={d} title="Bank after bills" /></div>
      <Card icon="line" title="Money in" className="w12" aside={<button className="mp-btn mp-btn-small" onClick={() => open(incomeForm(s, d.today))}><Icon name="plus" size={14} /> Add money in</button>}>
        <ul className="mp-bills cols">{[...(s.incomes ?? [])].filter((i) => !i.done).sort((a, b) => a.next.localeCompare(b.next)).map((i) => {
          const last = i.auto ? s.ledger.findLast((e) => e.auto && e.ref === i.id && diffDays(e.date, d.today) <= 31) : undefined;
          return (
            <li key={i.id}><div>
              <button className="mp-name" onClick={() => open(incomeForm(s, d.today, i))}><span><b>{i.name} <Icon name="edit" size={13} /></b><small><DateTag date={i.next} today={d.today} unsure={i.unsure} />{i.auto && ", automatic"}{hasAccounts(s) && `, ${accountName(s, accountFor(s, i.account))}`}</small></span></button>
              {last && <small className="mp-came">Added {relativeDay(last.date, d.today).replace("Today", "today").replace("Yesterday", "yesterday")} <button className="mp-link" aria-label={`${i.name} didn't arrive`} onClick={() => update((x) => removeEntry(x, last.id), `${i.name} taken back out. ${gbp(last.amount)} left the bank.`)}>Didn&apos;t arrive?</button></small>}
            </div><span>+{gbp(i.amount)}</span><PayBill item={{ bill: i, date: i.next, kind: "income" }} /></li>
          );
        })}</ul>
        {!d.multi && <p className="mp-sub">{gbp(s.pay.amount)} on payday, {shortDate(s.pay.next)}. Paid by more than one person or on more than one date? Add the others here.</p>}
      </Card>
      <Card icon="bills" title="All bills" className="w8" aside={<Pill>{gbp(monthly)} a month</Pill>}>
        <div className={d.multi ? "mp-two stack" : "mp-two"}>
          <BillList title={d.multi ? `By ${shortDate(d.payday)}` : "Before payday"} total={dueSum} items={due} s={s} d={d} open={open} />
          {(!d.multi || rest.length > 0) && <BillList title={d.multi ? "Later" : "After payday"} items={rest.map((bill) => ({ bill, date: bill.next }))} s={s} d={d} open={open} />}
        </div>
      </Card>
      <Card tone="forest" icon="check" title="Paid" className="w4" aside={<span className="mp-soft">{gbp(add(paid.map((e) => e.amount)))}</span>}>
        {paid.length ? <ul className="mp-latest">{paid.map((e) => <li key={e.id}><span><b>{e.name}</b><small>{relativeDay(e.date, d.today)}</small></span><span><b>{gbp(e.amount)}</b><button className="mp-link" onClick={() => update((x) => removeEntry(x, e.id), `${e.name} marked unpaid`)}>Unpay</button></span></li>)}</ul>
          : <Empty>Tick a bill and it moves here.</Empty>}
      </Card>
      {d.accounts.filter((a) => a.away).map((a) => {
        const items = a.items.filter((i) => !comesIn(i));
        const later = s.bills.filter((b) => !b.done && b.account === a.id && b.next >= d.payday).sort((x, y) => x.next.localeCompare(y.next));
        return <Card key={a.id} icon="bills" title={`${a.name} bills`} className="w12" aside={<Pill>Separate</Pill>}>
          <div className="mp-two stack"><BillList title={`By ${shortDate(d.payday)}`} total={add(items.map((i) => i.bill.amount))} items={items} s={s} d={d} open={open} />
            {later.length > 0 && <BillList title="Later" items={later.map((bill) => ({ bill, date: bill.next }))} s={s} d={d} open={open} />}</div>
        </Card>;
      })}
    </div>
  </>;
}

function BillList({ title, total, items, s, d, open }: PartProps & { title: string; total?: number; items: DueBill[] }) {
  return <div>
    <h3>{title}{total !== undefined && <b>{gbp(total)}</b>}</h3>
    {items.length ? <ul className={d.multi ? "mp-bills cols" : "mp-bills"}>{items.map((b, i) => (
      <li key={b.bill.id + b.date}><button className="mp-name" onClick={() => open(b.kind === "move" ? regularForm(s, d.today, findTransfer(s, b.bill.id)) : b.kind === "debt" ? debtForm(s, d.debts.find((x) => x.id === b.bill.id)) : billForm(s, d.today, b.bill))}><span><b>{b.bill.name} <Icon name="edit" size={13} /></b><small><DateTag date={b.date} today={d.today} unsure={b.bill.unsure} />{hasAccounts(s) && b.kind !== "move" && `, ${accountName(s, accountFor(s, b.bill.account))}`}{b.bill.note && `, ${b.bill.note}`}</small></span></button><span>{gbp(b.bill.amount)}</span>{firstOf(items, i) ? <PayBill item={b} /> : <i />}</li>
    ))}</ul> : <Empty>None.</Empty>}
  </div>;
}

// ---------- Goals ----------

export function Goals({ s, d, open }: ViewProps) {
  const w = words(d);
  const newGoal = <button className="mp-btn" onClick={() => open(goalForm(s))}><Icon name="plus" size={15} /> Add a goal</button>;
  if (!d.goals.length) return <><Headline main="No goals yet." aside="What are you saving for?" action={newGoal} /><Card><Empty>Set a target and an amount to save each time, and see the date you&apos;ll get there.</Empty></Card></>;
  const left = add(d.goals.map((g) => g.left));
  const saved = add(d.goals.map((g) => Math.min(g.saved, g.target)));
  const target = add(d.goals.map((g) => g.target));
  const active = d.goals.filter((g) => g.left > 0);
  const perPay = add(active.map((g) => g.perPay));
  const sorted = active.filter((g) => g.finish.paydays !== null).sort((a, b) => a.finish.paydays! - b.finish.paydays!);
  const first = sorted[0];
  const last = sorted.at(-1);
  const stuck = active.length > sorted.length;
  const n = Math.min(last?.finish.paydays ?? 0, 240);
  const points: Point[] = [{ value: saved, label: <><b>{gbp(saved)}</b> today</> }];
  for (let i = 0; i <= n; i++) {
    const at = add(d.goals.map((g) => Math.min(g.target, g.saved + g.pending + i * g.perPay)));
    const done = active.filter((g) => g.finish.paydays === i).map((g) => g.name);
    points.push({ value: at, label: <>{i ? shortDate(nthPayday(s, i), d.today) : "This period"} <b>{gbp(at)}</b>{done.length ? `, ${done.join(" and ")}` : ""}</> });
  }
  const share = s.pay.amount ? Math.round((perPay / s.pay.amount) * 100) : 0;
  return <>
    <Headline main={left ? `${gbp(left)} left to save.` : "Every goal reached."} aside={first ? `${first.name} comes first.` : undefined}
      facts={[<><b>{gbp(perPay)}</b> each {w.one}</>, ...(last ? [<>{stuck ? "The rest" : "All"} reached by <b>{last.finish.paydays ? monthYear(last.finish.date!) : "now"}</b></>] : []), ...(stuck ? [<>{plural(active.length - sorted.length, "goal")} with nothing going in</>] : [])]} action={newGoal} />
    <div className="mp-grid">
      <Card tone="rose" icon="line" title="The way there" className="w8" aside={last && last.finish.paydays! > 0 && <Pill kind="lime">{shortDate(last.finish.date!, d.today)}</Pill>}>
        {last ? <><div className="mp-figure"><Dots>{last.finish.paydays!}</Dots><p>{w.many} until<br />the last one is reached</p></div>
          <LineChart height={150} points={points} rest={points.length - 1} dots={[...new Set(sorted.map((g) => g.finish.paydays! + 1))].filter((i) => i < points.length)} ends={["Today", n ? shortDate(nthPayday(s, n), d.today) : "Now"]} summary="Total saved, payday by payday" /></>
          : <Empty>{left ? "Put something in regularly to see the date." : "Nothing left to save for."}</Empty>}
      </Card>
      <Card tone="ocean" icon="goals" title="Saved so far" className="w4" aside={<Pill kind="lime">{Math.floor((saved / target) * 100)}% there</Pill>}>
        <Water level={saved / target} /><Dots>{gbp(saved)}</Dots><p>of {gbp(target)}</p><p className="mp-foot">{gbp(d.bank)} more in the bank</p>
      </Card>
      <Card icon="budgets" title={`Each ${w.one}`} className="w4" aside={<Pill>{share}% of pay</Pill>}>
        <Dots>{gbp(perPay)}</Dots>
        <ul className="mp-legend plain">{active.map((g) => <li key={g.id}><span>{g.name}<b>{gbp(g.perPay)}</b></span></li>)}</ul>
        <button className="mp-btn mp-push" disabled={!d.goalsDue} onClick={() => update((x) => setAside(x, "goal", d.goals.map((g) => ({ id: g.id, name: g.name, amount: g.pending })), d.today), `${gbp(d.goalsDue)} set aside`)}>{d.goalsDue ? <>Add {gbp(d.goalsDue)} now <Icon name="arrow" size={15} /></> : "Done for now"}</button>
      </Card>
      <SaveMore {...{ s, d }} />
      <Card icon="goals" title="All goals" className="w4">
        <ul className="mp-bills">{d.goals.map((g) => <li key={g.id} className="tall"><button className="mp-name" onClick={() => open(goalForm(s, g))}><span><b>{g.name} <Icon name="edit" size={13} /></b><small>{g.left ? <>{gbp(g.saved)} of {gbp(g.target)}, {finishText(g.finish, d.today).replace(/^[TN]/, (c) => c.toLowerCase())}</> : "Reached"}</small></span></button>
          <Stepper value={g.perPay} by={500} label={`${g.name} each ${w.one}`} note={`a ${w.one}`} onChange={(v) => update((x) => ({ ...x, goals: x.goals.map((o) => (o.id === g.id ? { ...o, perPay: v } : o)) }))} />
          <Bar value={g.saved / g.target} color="var(--c1)" label={`${gbp(g.saved)} of ${gbp(g.target)}`} /></li>)}</ul>
      </Card>
    </div>
  </>;
}

function SaveMore({ s, d }: { s: PlannerState; d: Derived }) {
  const w = words(d);
  const active = d.goals.filter((g) => g.left > g.pending);
  const [id, setId] = useState<string | null>(null);
  const [extra, setExtra] = useState(2000);
  const g = active.find((x) => x.id === id) ?? active[0];
  if (!g) return <Card tone="forest" icon="spark" title="Save a bit more" className="w4"><Empty>Nothing left to speed up.</Empty></Card>;
  const perPay = g.perPay + extra;
  const now = g.finish;
  const faster = goalFinish(s, g.left, Math.min(g.left, g.pending + extra), perPay);
  const gain = now.paydays === null || faster.paydays === null ? null : now.paydays - faster.paydays;
  return (
    <Card tone="forest" icon="spark" title="Save a bit more" className="w4" aside={<Pill kind="lime">+{gbp(extra)}</Pill>}>
      <div className="mp-figure"><Dots>{gain ?? faster.paydays ?? 0}</Dots><p>{gain === null ? <>{w.many} to reach<br />{g.name}</> : <>{gain === 1 ? w.one : w.many} sooner<br />for {g.name}</>}</p></div>
      {active.length > 1 && <Chips items={active} value={g.id} onChange={setId} label="Goal" />}
      <div className="mp-push">
        <Race now={now} then={faster} text={`With ${gbp(extra)} more`} today={d.today} />
        <Slider label={`Extra each ${w.one}`} value={extra} max={20000} by={500} text={`${gbp(extra)} more`} onChange={setExtra} />
        <button className="mp-btn mp-btn-white" disabled={!extra} onClick={() => { update((x) => ({ ...x, goals: x.goals.map((o) => (o.id === g.id ? { ...o, perPay } : o)) }), `${g.name} now gets ${gbp(perPay)} a ${w.one}`); setExtra(0); }}>Save {gbp(perPay)} a {w.one}</button>
      </div>
    </Card>
  );
}

function Chips({ items, value, onChange, label }: { items: { id: string; name: string }[]; value: string; onChange: (id: string) => void; label: string }) {
  return <div className="mp-chips" role="group" aria-label={label}>{items.map((x) => <button key={x.id} aria-pressed={x.id === value} onClick={() => onChange(x.id)}>{x.name}</button>)}</div>;
}

function Race({ now, then, text, today }: { now: Finish; then: Finish; text: string; today: string }) {
  const width = now.paydays === null || then.paydays === null ? 1 : Math.max(0.04, (then.paydays + 1) / (now.paydays + 1));
  return <div className="mp-race">
    <p><span>Now</span><b>{finishText(now, today)}</b></p><Bar value={1} color="rgba(255,255,255,.45)" label="Now" />
    <p><span>{text}</span><b>{finishText(then, today)}</b></p><Bar value={width} color="var(--lime)" label={text} />
  </div>;
}

// ---------- Debts ----------

export function Debts({ s, d, open }: ViewProps) {
  const w = words(d);
  const newDebt = <button className="mp-btn" onClick={() => open(debtForm(s))}><Icon name="plus" size={15} /> Add a debt</button>;
  if (!d.debts.length) return <><Headline main="No debts here." aside="Long may it last." action={newDebt} /><Card><Empty>Add a loan or card to see the date it&apos;s gone and what the interest costs.</Empty></Card></>;
  const owed = add(d.debts.map((x) => x.owed));
  const original = add(d.debts.map((x) => Math.max(x.original, x.owed)));
  const active = d.debts.filter((x) => x.owed > 0);
  const ending = active.filter((x) => x.finish.paydays !== null).sort((a, b) => a.finish.paydays! - b.finish.paydays!);
  const stuck = active.filter((x) => x.finish.paydays === null);
  const many = d.debts.length > 8;
  const groups = [...new Set(d.debts.map((x) => x.group ?? ""))];
  const last = ending.at(-1);
  const interest = add(ending.map((x) => x.interest));
  const planned = add(active.map((x) => x.perPay));
  const n = Math.min(last?.finish.paydays ?? 0, 400);
  const sims = ending.map((x) => simulateDebt(x.owed, x.pending, x.apr, x.perPay, s.pay.every).balances);
  const ownStart = add(ending.map((x) => x.owed));
  const points: Point[] = [{ value: ownStart, label: <><b>{gbp(ownStart)}</b> today</> }];
  for (let i = 0; i <= n; i++) {
    const at = add(sims.map((b) => b[i] ?? 0));
    const gone = ending.filter((x) => x.finish.paydays === i).map((x) => x.name);
    points.push({ value: at, label: <>{i ? monthShort(nthPayday(s, i)) + " " + nthPayday(s, i).slice(0, 4) : "This period"} <b>{gbp(at)}</b>{gone.length ? `, ${gone.join(" and ")} gone` : ""}</> });
  }
  return <>
    <Headline main={owed ? `${gbp(owed)} left to pay off.` : "You're debt free."} aside={ending[0] && `${ending[0].name} goes first.`}
      facts={owed ? [<><b>{gbp(planned)}</b> planned each {w.one}</>, stuck.length > 2 ? <><b>{stuck.length}</b> with no end date yet</> : stuck.length ? <>{stuck.map((x) => x.name).join(" and ")} won&apos;t clear at this rate</> : last && <>Debt free by <b>{last.finish.paydays ? monthYear(last.finish.date!) : "now"}</b></>, ...(interest ? [<>About <b>{gbp(interest)}</b> of interest to come</>] : [])] : []} action={newDebt} />
    <div className="mp-grid">
      <Card tone="rose" icon="line" title="Down to zero" className="w8" aside={last && !stuck.length && <Pill kind="lime">{last.finish.paydays ? `${monthShort(last.finish.date!)} ${last.finish.date!.slice(0, 4)}` : "This period"}</Pill>}>
        {last ? <><div className="mp-figure"><Dots>{last.finish.paydays!}</Dots><p>{w.many} until<br />{stuck.length ? "the ones with a date are gone" : "the last one is gone"}</p></div>
          <LineChart height={150} points={points} rest={points.length - 1} dots={[...new Set(ending.map((x) => x.finish.paydays! + 1))].filter((i) => i < points.length)} ends={["Today", n ? monthYear(nthPayday(s, n)) : "Now"]} summary="Total owed, payday by payday" /></>
          : <Empty>{owed ? "Payments need to be more than the interest to get anywhere. Raise one below." : "All clear."}</Empty>}
      </Card>
      <Card tone="ocean" icon="debts" title="Paid off so far" className="w4" aside={<Pill kind="lime">{original ? Math.floor(((original - owed) / original) * 100) : 100}% done</Pill>}>
        <Water level={original ? owed / original : 0} /><Dots>{gbp(original - owed)}</Dots><p>of {gbp(original)}</p><p className="mp-foot">The water is what you still owe</p>
      </Card>
      <PayMore {...{ s, d }} wide={many} />
      <Card icon="percent" title="Interest to come" className={many ? "w6" : "w3"} aside={<Pill>estimate</Pill>}>
        <Dots>{gbp(interest)}</Dots>
        <ul className="mp-legend plain">{active.filter((x) => !many || x.apr > 0).map((x) => <li key={x.id}><span>{x.name}<b>{x.finish.paydays === null ? "Never ends" : gbp(x.interest)}</b></span></li>)}</ul>
        {many && !active.some((x) => x.apr > 0) && <p className="mp-sub">No interest rates added yet. Press a debt to add one.</p>}
        <p className="mp-note">Added at each payment at the yearly rate. Your lender may work it out differently.</p>
      </Card>
      <Card icon="debts" title="All debts" className={many ? "w12" : "w5"} aside={d.debtsNow > 0 ? <button className="mp-btn mp-btn-small" onClick={() => update((x) => setAside(x, "debt", d.debts.filter((o) => !o.next).map((o) => ({ id: o.id, name: o.name, amount: o.pending })), d.today), `${gbp(d.debtsNow)} paid off`)}>Pay {gbp(d.debtsNow)} now</button> : <Pill>{many ? `${active.length} to clear` : "Paid this period"}</Pill>}>
        {groups.map((g) => <div key={g || "all"} className="mp-group">
          {g && <h3>{g}<b>{gbp(add(d.debts.filter((x) => x.group === g).map((x) => x.owed)))}</b></h3>}
          <ul className={many ? "mp-bills cols" : "mp-bills"}>{d.debts.filter((x) => (x.group ?? "") === g).map((x) => <li key={x.id} className="tall"><button className="mp-name" onClick={() => open(debtForm(s, x))}><span><b>{x.name} <Icon name="edit" size={13} /></b><small>{x.owed ? <>{gbp(x.owed)} left{x.apr || !many ? `, ${x.apr ? `${x.apr}%` : "no"} interest` : ""}, {x.finish.paydays === null ? (x.perPay ? "never gone at this rate" : "no payments yet") : `gone ${x.finish.paydays ? monthShort(x.finish.date!) + " " + x.finish.date!.slice(0, 4) : "this period"}`}</> : "Gone"}{x.owed > 0 && x.next && <>, next <DateTag date={x.next} today={d.today} unsure={x.unsure} /></>}</small>{x.note && <small className="mp-notetext">{x.note}</small>}</span></button>
          <Stepper value={x.perPay} by={500} label={`${x.name} each ${w.one}`} note={`a ${w.one}`} onChange={(v) => update((p) => ({ ...p, debts: p.debts.map((o) => (o.id === x.id ? { ...o, perPay: v } : o)) }))} />
          <Bar value={x.original ? 1 - x.owed / Math.max(x.original, x.owed) : 1} color="var(--c0)" label={`${gbp(x.owed)} left of ${gbp(x.original)}`} /></li>)}</ul>
        </div>)}
      </Card>
    </div>
  </>;
}

function PayMore({ s, d, wide }: { s: PlannerState; d: Derived; wide?: boolean }) {
  const w = words(d);
  // Dearest interest first: that's where extra money does the most.
  const active = d.debts.filter((x) => x.owed > x.pending).sort((a, b) => b.apr - a.apr || b.perPay - a.perPay);
  const [id, setId] = useState<string | null>(null);
  const [extra, setExtra] = useState(3000);
  const x = active.find((o) => o.id === id) ?? active[0];
  if (!x) return <Card tone="forest" icon="spark" title="Pay a bit more" className={wide ? "w6" : "w4"}><Empty>Nothing left to speed up.</Empty></Card>;
  const perPay = x.perPay + extra;
  const sim = simulateDebt(x.owed, Math.min(x.owed, x.pending + extra), x.apr, perPay, s.pay.every);
  const then: Finish = sim.paydays === null ? { paydays: null, date: null } : { paydays: sim.paydays, date: sim.paydays ? nthPayday(s, sim.paydays) : d.payday };
  const never = x.finish.paydays === null;
  const less = never || sim.interest === null ? null : Math.max(0, x.interest - sim.interest);
  const sooner = never || then.paydays === null ? null : x.finish.paydays! - then.paydays;
  return (
    <Card tone="forest" icon="spark" title="Pay a bit more" className={wide ? "w6" : "w4"} aside={<Pill kind="lime">+{gbp(extra)}</Pill>}>
      <div className="mp-figure">{less ? <><Dots>{gbp(Math.round(less / 100) * 100)}</Dots><p>less interest<br />on {x.name}</p></>
        : sooner !== null ? <><Dots>{sooner}</Dots><p>{sooner === 1 ? w.one : w.many} sooner<br />for {x.name}</p></>
          : <p>{then.paydays === null ? `${x.name} still won't clear` : `Enough to clear ${x.name}`}</p>}</div>
      {active.length > 6 ? <select value={x.id} aria-label="Debt" onChange={(e) => setId(e.target.value)}>{active.map((o) => <option key={o.id} value={o.id}>{o.name}, {gbp(o.owed)}</option>)}</select>
        : active.length > 1 && <Chips items={active} value={x.id} onChange={setId} label="Debt" />}
      <div className="mp-push">
        <Race now={x.finish} then={then} text={`With ${gbp(extra)} more`} today={d.today} />
        <Slider label={`Extra each ${w.one}`} value={extra} max={20000} by={500} text={`${gbp(extra)} more`} onChange={setExtra} />
        <button className="mp-btn mp-btn-white" disabled={!extra} onClick={() => { update((p) => ({ ...p, debts: p.debts.map((o) => (o.id === x.id ? { ...o, perPay } : o)) }), `${x.name} now gets ${gbp(perPay)} a ${w.one}`); setExtra(0); }}>Pay {gbp(perPay)} a {w.one}</button>
      </div>
    </Card>
  );
}

// ---------- Reports ----------

export function Reports({ s, d }: ViewProps) {
  const rows = useMemo(() => monthRows(s, d.today), [s, d.today]);
  const [picked, setPicked] = useState<string | null>(null);
  if (!rows.length) return <><Headline main="Nothing to report yet." aside="Give it a few weeks." /><Card><Empty>Each month&apos;s money in, bills, spending and what you kept will build up here.</Empty></Card></>;
  const row = rows.find((r) => r.month === picked) ?? rows[0];
  const current = d.today.slice(0, 7);
  const full = rows.filter((r) => r.month !== current);
  const best = full.length ? full.reduce((a, b) => (b.kept > a.kept ? b : a)) : null;
  const good = best && best.kept > 0;
  const kept = add(rows.map((r) => r.kept));
  const oldest = [...rows].reverse();
  const peak = Math.max(...rows.flatMap((r) => [r.income, r.bills + r.debts + r.spending]), 1);
  const out = (r: typeof row) => r.bills + r.debts + r.spending;
  const parts = [
    { id: "bills", name: "Bills", value: row.bills, color: 0 }, { id: "spend", name: "Spending", value: row.spending, color: 1 },
    { id: "debts", name: "Debts", value: row.debts, color: 3 }, { id: "kept", name: "Kept", value: Math.max(0, row.kept), color: 2 },
  ];
  const name = (m: string) => monthLong(m + "-01");
  const widest = Math.max(...rows.map((r) => Math.abs(r.kept)), 1);
  return <>
    <Headline main={good ? `${name(best.month)} was your best month.` : `${name(rows[0].month)} so far.`} aside={good ? `You kept ${gbp(best.kept)}.` : undefined}
      facts={[<><b>{gbp(kept)}</b> kept since {name(oldest[0].month)}</>, <>Money saved for goals counts as kept</>, ...(d.accounts.some((a) => a.away) ? [<>Separate accounts are left out. Money sent to them is under Bills</>] : [])]} />
    <div className="mp-grid">
      <Card tone="rose" icon="reports" title="Month by month" className="w12" aside={<span className="mp-key"><i />In<i className="out" />Out</span>}>
        <div className="mp-figure"><Dots>{gbp(kept)}</Dots><p>kept in all<br />since {name(oldest[0].month)}</p></div>
        <div className="mp-months">{oldest.map((r) => (
          <button key={r.month} aria-pressed={r.month === row.month} onClick={() => setPicked(r.month)} aria-label={`${name(r.month)}: ${gbp(r.income)} in, ${gbp(out(r))} out`}>
            <span className="mp-tip still">{gbp(r.income)} in, {gbp(out(r))} out</span>
            <span className="bars"><i style={{ height: `${(r.income / peak) * 100}%` }} /><i className="out" style={{ height: `${(out(r) / peak) * 100}%` }} /></span>{monthShort(r.month + "-01")}
          </button>))}</div>
      </Card>
      <Card icon="bills" title="The numbers" className="w8" aside={<Pill>Press a month</Pill>}>
        <div className="mp-scroll"><table className="mp-table"><thead><tr><th>Month</th><th>In</th><th>Bills</th><th>Debts</th><th>Spending</th><th>Kept</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.month} className={r.month === row.month ? "on" : undefined} onClick={() => setPicked(r.month)}>
            <th scope="row"><button aria-pressed={r.month === row.month}>{name(r.month)}{r.month === current && " so far"}</button></th><td>{gbp(r.income)}</td><td>{gbp(r.bills)}</td><td>{gbp(r.debts)}</td><td>{gbp(r.spending)}</td>
            <td><span className="mp-kept"><i style={{ width: `${(Math.abs(r.kept) / widest) * 70}px`, background: r.kept < 0 ? "var(--bad)" : "var(--c2)" }} />{gbp(r.kept)}</span></td></tr>)}</tbody></table></div>
      </Card>
      <Card icon="budgets" title={name(row.month)} className="w4" aside={<Pill>Where it went</Pill>}>
        <Dots>{gbp(row.income)}</Dots><p className="mp-sub">came in</p>
        <div className="mp-where"><Donut size={130} stroke={14} total={Math.max(row.income, out(row))} slices={parts.map((p) => ({ ...p, text: gbp(p.value) }))} label={name(row.month)} />
          <ul className="mp-legend plain">{parts.map((p) => <li key={p.id}><span><i className="mp-swatch" style={{ background: colorVar(p.color) }} />{p.name}<b>{gbp(p.id === "kept" ? row.kept : p.value)}</b></span></li>)}</ul></div>
      </Card>
    </div>
  </>;
}

