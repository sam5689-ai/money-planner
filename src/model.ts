// The Money Planner's data and arithmetic. Pure functions only: no fetch, no
// React, no clock (callers pass `today`), so every figure can be checked on
// its own. All money is whole pence; all dates are local "YYYY-MM-DD".

export type Repeat = "once" | "weekly" | "fortnightly" | "fourweekly" | "monthly" | "quarterly" | "yearly";
export type PayRepeat = "weekly" | "fortnightly" | "fourweekly" | "monthly";
export type EntryKind = "spend" | "bill" | "goal" | "debt" | "income" | "adjust" | "move";

/** One thing that moved the bank balance. `amount` is positive except for "adjust", which is signed. */
/** One thing on a receipt. Short names, as a year of shopping holds thousands of them. */
export interface Line { /** name */ n: string; /** paid for it, in pence */ a: number; /** group, from GROUPS */ k: string;
  /** How many, for things sold singly. Left out for loose or weighed food, whose price varies. */
  q?: number }
export const GROUPS: Record<string, string> = {
  veg: "Fruit and veg", meat: "Meat and fish", dairy: "Dairy and eggs", bread: "Bread and bakery", cupboard: "Cupboard food", frozen: "Frozen food", ready: "Ready meals",
  snack: "Snacks and sweets", drink: "Drinks", alcohol: "Alcohol", baby: "Baby", wash: "Toiletries", clean: "Cleaning and household", home: "Home and garden", clothes: "Clothes",
  toys: "Toys and gifts", pets: "Pets", health: "Health", out: "Eating out", travel: "Travel and fuel", other: "Other",
};

export interface Entry {
  id: string;
  date: string;
  kind: EntryKind;
  name: string;
  amount: number;
  /** Budget, bill, goal or debt this belongs to. */
  ref?: string;
  /** For bills: the due date this payment settled, so undoing can put it back. */
  due?: string;
  /** For paydays: the pay period as it was before, so undoing can put it back. */
  prev?: { start: string; next: string };
  /** The bank account it left or reached. Entries from before accounts were added have none. */
  account?: string;
  /** For money moved between accounts: where it went. */
  to?: string;
  /** What the receipt listed. Empty when it was looked at and nothing could be read. */
  lines?: Line[];
  /** The kept photo of its receipt. */
  photo?: string;
  /** Added by itself on its due date, so removing it means it never came. */
  auto?: boolean;
}

/** A bank account. Its balance is `opening` plus every entry that names it. */
export interface Account { id: string; name: string; opening: number;
  /** Runs on its own: not in the bank total, safe to spend, budgets or reports. */
  separate?: boolean }
export interface Budget { id: string; name: string; limit: number; color: number;
  /** The limit is for each week, Sunday to Saturday, rather than the whole period. */
  weekly?: boolean }
/** Money moved between budgets, for one pay period only. */
export interface Shift { period: string; from: string; to: string; amount: number;
  /** The week it was moved in, for budgets kept by the week. */
  week?: string }
export interface Bill {
  id: string; name: string; amount: number; next: string; repeat: Repeat; day: number; done?: boolean;
  note?: string;
  /** The date is a placeholder nobody has confirmed. */
  unsure?: boolean;
  account?: string;
}
/** One regular source of money, when there's more than a single payday. */
export interface Income extends Bill {
  /** Goes into the bank on its date without asking. */
  auto?: boolean;
}
/** Money that goes from one account (`account`) to another on a regular date. */
export interface Transfer extends Income { account: string; to: string }
export interface Goal { id: string; name: string; target: number; before: number; perPay: number; account?: string }
export interface Debt { id: string; name: string; original: number; before: number; apr: number; perPay: number;
  note?: string;
  /** Heading it's listed under, such as "Loans". */
  group?: string;
  /** Set when payments leave on a fixed day; otherwise the money is set aside straight away. */
  next?: string; day?: number; unsure?: boolean; account?: string }

export interface PlannerState {
  v: 1;
  /** Balance before anything in the ledger; bank = opening + ledger. Unused once there are accounts. */
  opening: number;
  pay: { amount: number; next: string; start: string; every: PayRepeat; day: number; account?: string };
  /** With any of these, the bank total is the sum of their balances. */
  accounts?: Account[];
  transfers?: Transfer[];
  budgets: Budget[];
  shifts: Shift[];
  bills: Bill[];
  /** With any of these, budgets run by calendar month and `pay` just marks the months. */
  incomes?: Income[];
  /** Set up without knowing the bank balance yet. */
  needsBank?: boolean;
  goals: Goal[];
  debts: Debt[];
  ledger: Entry[];
}

export const MAX_BUDGETS = 8;
export const MAX_ACCOUNTS = 20;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// ---------- dates ----------

const DAY = 86_400_000;
const toMs = (d: string) => Date.parse(d + "T00:00:00Z");
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function localToday(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
export const addDays = (d: string, n: number) => toIso(toMs(d) + n * DAY);
export const diffDays = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / DAY);
export const dayOf = (d: string) => Number(d.slice(8, 10));

/** `day` is the intended day of the month, so 31 Jan → 28 Feb → 31 Mar rather than sticking at 28. */
export function addMonths(d: string, n: number, day = dayOf(d)): string {
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7)) - 1 + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return toIso(Date.UTC(y, m, Math.min(day, last)));
}

/** The Sunday on or before a date. */
export const weekStart = (d: string) => addDays(d, -new Date(toMs(d)).getUTCDay());

export function step(d: string, every: Repeat, day: number, n = 1): string {
  switch (every) {
    case "weekly": return addDays(d, 7 * n);
    case "fortnightly": return addDays(d, 14 * n);
    case "fourweekly": return addDays(d, 28 * n);
    case "monthly": return addMonths(d, n, day);
    case "quarterly": return addMonths(d, 3 * n, day);
    case "yearly": return addMonths(d, 12 * n, day);
    case "once": return d;
  }
}

const PAYS_PER_YEAR: Record<PayRepeat, number> = { weekly: 52, fortnightly: 26, fourweekly: 13, monthly: 12 };

/** The nth payday from now: 1 is the next one. */
export const nthPayday = (s: PlannerState, n: number) => step(s.pay.next, s.pay.every, s.pay.day, n - 1);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const shortDate = (d: string, today?: string) =>
  `${dayOf(d)} ${MONTHS[Number(d.slice(5, 7)) - 1]}${today && d.slice(0, 4) !== today.slice(0, 4) && diffDays(today, d) > 180 ? " " + d.slice(0, 4) : ""}`;
export const monthYear = (d: string) => `${MONTHS_LONG[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
export const monthShort = (d: string) => MONTHS[Number(d.slice(5, 7)) - 1];
export const monthLong = (d: string) => MONTHS_LONG[Number(d.slice(5, 7)) - 1];
export function relativeDay(d: string, today: string): string {
  const n = diffDays(today, d);
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : shortDate(d, today);
}

/** How many times a month something comes round, on average. */
export const MONTHLY_SHARE: Record<Repeat, number> = { weekly: 52 / 12, fortnightly: 26 / 12, fourweekly: 13 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12, once: 0 };
export const hasIncomes = (s: PlannerState) => Boolean(s.incomes?.length);

/** With several incomes, moves the plan on to the current calendar month. Otherwise changes nothing. */
export function rollMonth(s: PlannerState, today: string): PlannerState {
  if (!s.incomes?.length) return s;
  const start = today.slice(0, 7) + "-01";
  const amount = Math.round(s.incomes.filter((i) => !i.done && !isAway(s, i.account)).reduce((n, i) => n + i.amount * MONTHLY_SHARE[i.repeat], 0));
  if (s.pay.start === start && s.pay.amount === amount && s.pay.day === 1 && s.pay.every === "monthly") return s;
  return { ...s, pay: { start, next: addMonths(start, 1), amount, every: "monthly", day: 1 } };
}

/**
 * Adds automatic income that has come due. Worked out afresh from the dates
 * each time, with an id made from the date, so two devices always agree and
 * nothing is added twice. Guessed dates, and dates over a year old (more
 * likely a typing slip), still ask.
 */
function arrive(s: PlannerState, today: string): PlannerState {
  const oldest = addMonths(today, -12);
  const ready = (i: Income): boolean | undefined => i.auto && !i.done && !i.unsure && i.next <= today && i.next >= oldest;
  const moves = transfersOf(s);
  if (!s.incomes?.some(ready) && !moves.some(ready)) return s;
  const have = new Set(s.ledger.map((e) => e.id));
  const added: Entry[] = [];
  const run = <T extends Income>(start: T, entry: Pick<Entry, "kind" | "name" | "account" | "to">): T => {
    let i = start;
    while (ready(i)) {
      const id = `${i.next}-${i.id}`.slice(0, 40);
      if (!have.has(id)) added.push({ id, date: i.next, amount: i.amount, ref: i.id, due: i.next, auto: true, ...entry });
      i = moveOn(i);
    }
    return i;
  };
  const incomes = s.incomes?.map((i) => run(i, { kind: "income", name: i.name, ...inAccount(s, i.account) }));
  const transfers = s.transfers?.map((t) => (moves.some((m) => m.id === t.id) ? run(t, { kind: "move", name: moveName(s, t), account: t.account, to: t.to }) : t));
  return { ...s, ...(incomes && { incomes }), ...(transfers && { transfers }), ledger: [...s.ledger, ...added.sort((a, b) => a.date.localeCompare(b.date))] };
}

/** The plan as it stands today: automatic income and transfers in, and on to the current month. */
export const upToDate = (s: PlannerState, today: string) => rollMonth(arrive(s, today), today);

// ---------- money ----------

export function gbp(pence: number): string {
  const abs = Math.abs(Math.round(pence));
  const text = (abs / 100).toLocaleString("en-GB", {
    minimumFractionDigits: abs % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${pence < 0 && abs ? "−" : ""}£${text}`;
}

/** "£1,234.50" → 123450. Null for anything that isn't a plain amount. */
export function toPence(text: string): number | null {
  const clean = text.replace(/[£,\s]/g, "").replace("−", "-");
  if (!/^-?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(clean)) return null;
  const n = Math.round(Number(clean) * 100);
  return Math.abs(n) <= 1e11 ? n : null;
}

/** What an entry does to all the accounts together. */
export const signed = (e: Entry) => (e.kind === "move" ? 0 : e.kind === "income" || e.kind === "adjust" ? e.amount : -e.amount);
/** What it does to one account. */
export const signedFor = (e: Entry, id: string) =>
  e.kind === "move" ? (e.to === id ? e.amount : 0) - (e.account === id ? e.amount : 0) : e.account === id ? signed(e) : 0;

export const hasAccounts = (s: PlannerState) => Boolean(s.accounts?.length);
/** The account something uses. The first one, if none was chosen or it has since been removed. */
export const accountFor = (s: PlannerState, id?: string) => (s.accounts?.find((a) => a.id === id) ?? s.accounts?.find((a) => !a.separate) ?? s.accounts?.[0])?.id;
/** Whether an account is kept separate. There's always at least one that isn't. */
export const isAway = (s: PlannerState, id?: string) =>
  Boolean(s.accounts?.find((a) => a.id === id)?.separate && s.accounts.some((a) => !a.separate));
export const accountName = (s: PlannerState, id?: string) => s.accounts?.find((a) => a.id === id)?.name;
const inAccount = (s: PlannerState, id?: string) => (hasAccounts(s) ? { account: accountFor(s, id) } : {});
const accountBalance = (s: PlannerState, a: Account) => a.opening + sum(s.ledger, (e) => signedFor(e, a.id));
export const bankOf = (s: PlannerState) =>
  hasAccounts(s) ? sum(s.accounts!.filter((a) => !isAway(s, a.id)), (a) => accountBalance(s, a)) : s.opening + sum(s.ledger, signed);

// ---------- everything the screens show ----------

/** What an entry does to the bank total, which leaves out separate accounts. */
const signedHome = (s: PlannerState, e: Entry) =>
  e.kind !== "move" ? (isAway(s, e.account) ? 0 : signed(e)) : (isAway(s, e.account) ? e.amount : 0) - (isAway(s, e.to) ? e.amount : 0);

const moveName = (s: PlannerState, t: { account: string; to: string }) => `${accountName(s, t.account)} to ${accountName(s, t.to)}`;
/** Regular transfers whose accounts both still exist. */
export const transfersOf = (s: PlannerState): Transfer[] =>
  (s.transfers ?? []).filter((t) => t.account !== t.to && accountName(s, t.account) && accountName(s, t.to)).map((t) => ({ ...t, name: moveName(s, t) }));

export interface Finish {
  /** Paydays after this one's money is set aside; 0 means this pay period; null means never at this rate. */
  paydays: number | null;
  date: string | null;
}
export interface GoalView extends Goal { saved: number; left: number; pending: number; finish: Finish }
export interface DebtView extends Debt { owed: number; pending: number; finish: Finish; interest: number }
export interface BudgetView extends Budget { limitNow: number; spent: number; left: number;
  /** This week's share, for budgets kept by the week. */
  week: { start: string; end: string; limit: number; spent: number; left: number } | null }
export interface DueBill { bill: Bill; date: string; kind?: "debt" | "income" | "move";
  /** For a transfer: it arrives here, rather than leaves. */
  into?: boolean }
export const comesIn = (i: DueBill) => i.kind === "income" || Boolean(i.into);

const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);

export function goalFinish(s: PlannerState, left: number, pending: number, perPay: number): Finish {
  const rest = left - pending;
  if (left <= 0 || rest <= 0) return { paydays: 0, date: s.pay.next };
  if (perPay <= 0) return { paydays: null, date: null };
  const n = Math.ceil(rest / perPay);
  return n > 2600 ? { paydays: null, date: null } : { paydays: n, date: nthPayday(s, n) };
}

/** Interest is added at each payday, then the payment comes off. An estimate: lenders differ on the details. */
export function simulateDebt(owed: number, pending: number, apr: number, perPay: number, every: PayRepeat) {
  const rate = apr / 100 / PAYS_PER_YEAR[every];
  let left = Math.max(0, owed - pending);
  let interest = 0;
  const balances = [left];
  while (left > 0 && balances.length <= 2600) {
    const charge = Math.round(left * rate);
    if (perPay <= charge) return { paydays: null, interest: null, balances };
    interest += charge;
    left = Math.max(0, left + charge - perPay);
    balances.push(left);
  }
  return left > 0
    ? { paydays: null, interest: null, balances }
    : { paydays: balances.length - 1, interest, balances };
}

function occurrences(bill: Bill, before: string): string[] {
  if (bill.done) return [];
  const out: string[] = [];
  let d = bill.next;
  while (d < before && out.length < 60) {
    out.push(d);
    if (bill.repeat === "once") break;
    d = step(d, bill.repeat, bill.day);
  }
  return out;
}

/** Fixed-day debt payments, shaped like bills. */
function debtBills(s: PlannerState, owed: (id: string) => number): Bill[] {
  return s.debts.filter((x) => x.next && x.perPay > 0 && owed(x.id) > 0).map((x) => ({
    id: x.id, name: x.name, amount: Math.min(x.perPay, owed(x.id)), next: x.next!, repeat: "monthly", day: x.day ?? dayOf(x.next!), unsure: x.unsure, note: x.note, account: x.account,
  }));
}
const owedOf = (s: PlannerState, id: string) =>
  Math.max(0, (s.debts.find((x) => x.id === id)?.before ?? 0) - sum(s.ledger.filter((e) => e.kind === "debt" && e.ref === id), (e) => e.amount));

/** Everything with a date before `before`, in every account: bills, fixed debt payments and money in, in date order. */
function scheduleAll(s: PlannerState, before: string): DueBill[] {
  const list = (bills: Bill[], kind?: "debt" | "income") => bills.flatMap((bill) => occurrences(bill, before).map((date) => ({ bill, date, kind })));
  return [...list(s.incomes ?? [], "income"), ...list(s.bills), ...list(debtBills(s, (id) => owedOf(s, id)), "debt")]
    .sort((a, b) => a.date.localeCompare(b.date));
}

const byDate = (a: DueBill, b: DueBill) => a.date.localeCompare(b.date);
/** The same for one side of things: transfers count when they cross into or out of it. */
function scheduleFor(s: PlannerState, before: string, mine: (account?: string) => boolean): DueBill[] {
  const moves = transfersOf(s).filter((t) => mine(t.account) !== mine(t.to))
    .flatMap((bill) => occurrences(bill, before).map((date): DueBill => ({ bill, date, kind: "move", into: mine(bill.to) })));
  return [...scheduleAll(s, before).filter((i) => mine(accountFor(s, i.bill.account))), ...moves].sort(byDate);
}
/** What moves the bank total. */
export const schedule = (s: PlannerState, before: string) => scheduleFor(s, before, (id) => !isAway(s, id));
/** Bills, and money sent to separate accounts, which is spoken for in the same way. */
const outgoing = (s: PlannerState, before: string) =>
  schedule(s, before).filter((i) => !i.kind || (i.kind === "move" && !i.into)).sort((a, b) => byDate(a, b) || a.bill.name.localeCompare(b.bill.name));

/**
 * With money arriving on several dates, what's safe is the lowest the balance
 * gets over the coming month, and the daily figure is the most that never
 * takes any single day below zero. Money that's late isn't counted on.
 */
function lowPoint(bank: number, items: DueBill[], today: string, end: string) {
  let balance = bank;
  let low = Infinity, lowDate = today, rate = Infinity;
  let short: string | null = null;
  for (let d = today, n = 1; d < end; d = addDays(d, 1), n++) {
    for (const i of items) {
      if (comesIn(i) ? i.date === d && d > today : i.date === d || (n === 1 && i.date < d)) {
        balance += comesIn(i) ? i.bill.amount : -i.bill.amount;
      }
    }
    if (balance < low) { low = balance; lowDate = d; }
    if (balance < 0) short ??= d;
    rate = Math.min(rate, balance / n);
  }
  return { low, lowDate, rate, short };
}

export interface AccountView extends Account {
  balance: number; items: DueBill[]; in: number; out: number;
  /** The least it holds over the time ahead, and the first day it's below zero. */
  low: number; short: string | null;
  away: boolean;
  /** A usual month: its own income, what's sent from other accounts, and what goes out. */
  usual: { income: number; sent: number; out: number };
}

export function derive(raw: PlannerState, today: string) {
  const s = upToDate(raw, today);
  const multi = hasIncomes(s);
  const bank = bankOf(s);
  const { start, next: periodEnd } = s.pay;
  // One payday: look as far as that. Several incomes: look a month ahead.
  const payday = multi ? addMonths(today, 1) : periodEnd;
  const agenda = schedule(s, payday);
  const period = s.ledger.filter((e) => e.date >= start);
  const total = (kind: EntryKind, ref: string, from: Entry[]) =>
    sum(from.filter((e) => e.kind === kind && e.ref === ref), (e) => e.amount);

  const due = outgoing(s, payday);
  const later = outgoing(s, multi ? addMonths(today, 2) : nthPayday(s, 2)).filter((b) => b.date >= payday);
  const billsDue = sum(due, (b) => b.bill.amount);

  const goals: GoalView[] = s.goals.map((g) => {
    const saved = g.before + total("goal", g.id, s.ledger);
    const left = Math.max(0, g.target - saved);
    const pending = Math.min(left, Math.max(0, g.perPay - total("goal", g.id, period)));
    return { ...g, saved, left, pending, finish: goalFinish(s, left, pending, g.perPay) };
  });
  const debts: DebtView[] = s.debts.map((x) => {
    const owed = Math.max(0, x.before - total("debt", x.id, s.ledger));
    const pending = x.next
      ? x.next < periodEnd ? Math.min(owed, x.perPay) : 0
      : Math.min(owed, Math.max(0, x.perPay - total("debt", x.id, period)));
    const sim = simulateDebt(owed, pending, x.apr, x.perPay, s.pay.every);
    const finish: Finish =
      sim.paydays === null
        ? { paydays: null, date: null }
        : { paydays: sim.paydays, date: sim.paydays ? nthPayday(s, sim.paydays) : s.pay.next };
    return { ...x, owed, pending, finish, interest: sim.interest ?? 0 };
  });
  const home = (x: { account?: string }) => !isAway(s, x.account);
  const goalsDue = sum(goals, (g) => g.pending);
  const goalsHome = sum(goals.filter(home), (g) => g.pending);
  /** Not tied to a date, so it can be paid any time. */
  const debtsNow = sum(debts.filter((x) => !x.next), (x) => x.pending);
  const debtsDated = sum(agenda.filter((a) => a.kind === "debt"), (a) => a.bill.amount);
  const debtsHome = sum(debts.filter((x) => !x.next && home(x)), (x) => x.pending);
  const debtsDue = debtsHome + debtsDated;
  const incomeDue = sum(agenda.filter((a) => comesIn(a) && a.date > today), (a) => a.bill.amount);
  const incomeWaiting = scheduleAll(s, payday).filter((a) => a.kind === "income" && a.date <= today);

  const accounts: AccountView[] = (s.accounts ?? []).map((a) => {
    const balance = accountBalance(s, a);
    const items = scheduleFor(s, payday, (id) => id === a.id);
    const { low, short } = lowPoint(balance, items, today, payday > today ? payday : addDays(today, 1));
    const total = (income: boolean) => sum(items.filter((i) => comesIn(i) === income && (!income || i.date > today)), (i) => i.bill.amount);
    const monthly = (xs: Bill[]) => Math.round(sum(xs.filter((x) => !x.done), (x) => x.amount * MONTHLY_SHARE[x.repeat]));
    const here = (x: { account?: string }) => accountFor(s, x.account) === a.id;
    const moves = transfersOf(s);
    const owing = sum(debts.filter((x) => here(x) && x.owed > 0), (x) => x.perPay * (x.next ? 1 : MONTHLY_SHARE[s.pay.every]));
    const usual = { income: monthly((s.incomes ?? []).filter(here)), sent: monthly(moves.filter((t) => t.to === a.id)),
      out: monthly([...s.bills.filter(here), ...moves.filter((t) => t.account === a.id)]) + Math.round(owing) };
    return { ...a, balance, items, in: total(true), out: total(false), low, short, usual, away: isAway(s, a.id) };
  });

  const spends = period.filter((e) => e.kind === "spend" && home(e));
  const shifts = s.shifts.filter((x) => x.period === start);
  const budgets: BudgetView[] = s.budgets.map((b) => {
    const moved = (list: Shift[]) => sum(list, (x) => (x.to === b.id ? x.amount : 0) - (x.from === b.id ? x.amount : 0));
    // Periods hold different numbers of weeks, so a weekly limit is scaled by the days: 31 days is 4.43 weeks.
    const whole = b.weekly ? Math.round((b.limit * diffDays(start, periodEnd)) / 7) : b.limit;
    const limitNow = whole + moved(shifts);
    const spent = total("spend", b.id, spends);
    if (!b.weekly) return { ...b, limitNow, spent, left: limitNow - spent, week: null };
    const from = weekStart(today);
    const limit = b.limit + moved(shifts.filter((x) => x.week === from));
    const used = total("spend", b.id, s.ledger.filter((e) => e.date >= from && home(e)));
    return { ...b, limitNow, spent, left: limitNow - spent, week: { start: from, end: addDays(from, 6), limit, spent: used, left: limit - used } };
  });
  const known = new Set(s.budgets.map((b) => b.id));
  const spent = sum(spends, (e) => e.amount);
  const unbudgeted = sum(spends.filter((e) => !e.ref || !known.has(e.ref)), (e) => e.amount);
  const budgetTotal = sum(budgets, (b) => b.limitNow);

  const point = multi ? lowPoint(bank - goalsHome - debtsHome, agenda, today, payday) : null;
  const safe = point ? point.low : bank - billsDue - goalsHome - debtsDue;
  const daysLeft = Math.max(1, diffDays(today, payday));
  const usedOf = budgetTotal > 0 ? budgetTotal : spent + Math.max(0, safe);

  return {
    today, bank, accounts, start, payday, daysLeft, multi, agenda, incomeDue, incomeWaiting, debtsNow, lowDate: point?.lowDate ?? null, due, later, billsDue, goals, debts, goalsDue, goalsHome, debtsDue,
    spends, budgets, spent, unbudgeted, budgetTotal, safe,
    perDay: Math.floor(Math.max(0, point ? point.rate : safe / daysLeft) / 100) * 100,
    used: usedOf > 0 ? spent / usedOf : 0,
    elapsed: Math.min(1, Math.max(0, diffDays(start, today) / Math.max(1, diffDays(start, periodEnd)))),
    payIsDue: !multi && today >= payday,
  };
}
export type Derived = ReturnType<typeof derive>;

export interface MonthLine { name: string; date: string; amount: number; type: "in" | "bill" | "debt" | "sent";
  /** Due before the plan has any record of it, so taken from how often it comes round. */
  assumed?: boolean }

/**
 * The calendar month's money in against its bills, debt payments and transfers
 * to separate accounts, whether or not they've happened yet. Everything counts
 * in the month it was due. Everyday spending and goals are left out.
 */
export function monthBalance(raw: PlannerState, today: string) {
  const s = upToDate(raw, today);
  const start = today.slice(0, 7) + "-01";
  const end = addMonths(start, 1);
  const inMonth = (d: string) => d >= start && d < end;
  const lines: MonthLine[] = [];
  const dueOf = (e: Entry) => e.due ?? e.prev?.next ?? e.date;

  for (const e of s.ledger) {
    const date = dueOf(e);
    if (!inMonth(date)) continue;
    if (e.kind === "move") {
      const change = signedHome(s, e);
      if (change) lines.push({ name: e.name, date, amount: Math.abs(change), type: change > 0 ? "in" : "sent" });
    } else if (!isAway(s, e.account) && (e.kind === "income" || e.kind === "bill" || e.kind === "debt")) {
      lines.push({ name: e.name, date, amount: e.amount, type: e.kind === "income" ? "in" : e.kind });
    }
  }

  /** Already typed in by hand, so not joined to the regular item it was for. Each entry answers for one date. */
  const used = new Set<string>();
  const typed = (date: string, amount: number, type: MonthLine["type"]) => {
    const e = s.ledger.find((x) => !used.has(x.id) && !x.due && !x.prev && x.amount === amount && Math.abs(diffDays(x.date, date)) <= 4 &&
      (type === "in" ? x.kind === "income" : type === "sent" ? x.kind === "move" : x.kind === "bill" || x.kind === "debt") && !isAway(s, x.account));
    if (e) used.add(e.id);
    return Boolean(e);
  };
  const plan = (b: Bill, type: MonthLine["type"], mine: (e: Entry) => boolean) => {
    for (const date of occurrences(b, end)) if (date >= start) lines.push({ name: b.name, date, amount: b.amount, type });
    if (b.done || b.repeat === "once") return;
    const known = s.ledger.filter(mine).map(dueOf);
    for (let n = 1, d = b.next; n < 60; n++) {
      d = step(b.next, b.repeat, b.day, -n);
      if (d < start) break;
      if (d < end && !known.some((k) => k <= d) && !typed(d, b.amount, type)) lines.push({ name: b.name, date: d, amount: b.amount, type, assumed: true });
    }
  };
  const ref = (kind: EntryKind, id: string) => (e: Entry) => e.kind === kind && e.ref === id;
  const home = (x: { account?: string }) => !isAway(s, x.account);
  if (hasIncomes(s)) for (const i of s.incomes!.filter(home)) plan(i, "in", ref("income", i.id));
  else if (s.pay.amount && home(s.pay)) plan({ id: "pay", name: "Payday", amount: s.pay.amount, next: s.pay.next, repeat: s.pay.every, day: s.pay.day }, "in", (e) => e.kind === "income" && Boolean(e.prev));
  for (const b of s.bills.filter(home)) plan(b, "bill", ref("bill", b.id));
  for (const b of debtBills(s, (id) => owedOf(s, id)).filter(home)) plan(b, "debt", ref("debt", b.id));
  for (const t of transfersOf(s)) if (isAway(s, t.account) !== isAway(s, t.to)) plan(t, isAway(s, t.account) ? "in" : "sent", ref("move", t.id));
  // Debts with no fixed day: whatever of the month's payment hasn't been made yet.
  for (const x of s.debts.filter((o) => !o.next && home(o))) {
    const paid = sum(s.ledger.filter((e) => ref("debt", x.id)(e) && inMonth(dueOf(e))), (e) => e.amount);
    const rest = Math.min(owedOf(s, x.id), Math.round(x.perPay * MONTHLY_SHARE[s.pay.every]) - paid);
    if (rest > 0) lines.push({ name: x.name, date: addDays(end, -1), amount: rest, type: "debt" });
  }

  lines.sort((a, b) => a.date.localeCompare(b.date));
  const total = (type: MonthLine["type"]) => sum(lines.filter((l) => l.type === type), (l) => l.amount);
  const money = { in: total("in"), bill: total("bill"), debt: total("debt"), sent: total("sent") };
  return { start, lines, ...money, left: money.in - money.bill - money.debt - money.sent };
}

/** The budget furthest ahead of the calendar, if any is. */
export function tightest(d: Derived): BudgetView | null {
  const weekGone = (diffDays(weekStart(d.today), d.today) + 1) / 7;
  const hot = d.budgets
    .map((b) => ({ b, part: b.week ? b.week.spent / b.week.limit : b.spent / b.limitNow, gone: b.week ? weekGone : d.elapsed }))
    .filter((x) => x.part > Math.max(0.5, x.gone + 0.1) && Number.isFinite(x.part))
    .sort((x, y) => y.part - x.part);
  return hot[0]?.b ?? null;
}

export interface BankPoint { date: string; balance: number; spent: number; bills: number; future: boolean }

/** Closing balance per day: worked back from today's balance, then forward with known bills and pay. */
export function bankSeries(s: PlannerState, from: string, to: string, today: string): BankPoint[] {
  const bank = bankOf(s);
  const out: BankPoint[] = [];
  for (let d = from; d <= today; d = addDays(d, 1)) {
    out.push({
      date: d,
      balance: bank - sum(s.ledger.filter((e) => e.date > d), (e) => signedHome(s, e)),
      spent: sum(s.ledger.filter((e) => e.date === d && e.kind === "spend" && !isAway(s, e.account)), (e) => e.amount),
      bills: sum(s.ledger.filter((e) => e.date === d && e.kind === "bill" && !isAway(s, e.account)), (e) => e.amount),
      future: false,
    });
  }
  const all = schedule(s, addDays(to, 1));
  const upcoming = all.filter((a) => !comesIn(a));
  const multi = hasIncomes(s);
  // Anything already due, or due today, still has to leave the account.
  let balance = bank - sum(upcoming.filter((b) => b.date <= today), (b) => b.bill.amount);
  for (let d = addDays(today, 1); d <= to; d = addDays(d, 1)) {
    const bills = sum(upcoming.filter((b) => b.date === d), (b) => b.bill.amount);
    balance -= bills;
    balance += sum(all.filter((a) => (multi ? comesIn(a) : a.into) && a.date === d), (a) => a.bill.amount);
    if (!multi && d === s.pay.next) balance += s.pay.amount;
    out.push({ date: d, balance, spent: 0, bills, future: true });
  }
  return out;
}

export interface MonthAhead { month: string; in: number; bills: number; debts: number; sent: number; goals: number; everyday: number;
  /** In the bank at the end of the month, and the least it holds on any day before that. */
  end: number; low: number; lowDate: string }

/** A usual month's everyday spending: the budgets, or without any, the average of the last full months. */
export function everydayMonth(s: PlannerState, today: string): { amount: number; from: "budgets" | "average" } {
  const weekly = sum(s.budgets.filter((b) => b.weekly), (b) => (b.limit * 52) / 12);
  const planned = Math.round(weekly + sum(s.budgets.filter((b) => !b.weekly), (b) => b.limit * MONTHLY_SHARE[s.pay.every]));
  if (planned) return { amount: planned, from: "budgets" };
  const full = monthRows(s, today).slice(1, 4);
  return { amount: full.length ? Math.round(sum(full, (r) => r.spending) / full.length) : 0, from: "average" };
}

/**
 * Walks the main accounts forward a day at a time, from today's balance.
 * Overdue bills come off today; late income isn't counted on. Debt payments
 * and saving stop once they're done. Interest and price rises are left out.
 */
export function lookAhead(raw: PlannerState, today: string, months = 12): MonthAhead[] {
  const s = upToDate(raw, today);
  const d = derive(s, today);
  const until = addMonths(today.slice(0, 7) + "-01", months);
  const items = new Map<string, DueBill[]>();
  const put = (i: DueBill) => {
    if (comesIn(i) && i.date <= today) return;
    const date = i.date < today ? today : i.date;
    items.set(date, [...(items.get(date) ?? []), i]);
  };
  schedule(s, until).forEach(put);
  if (!hasIncomes(s) && !isAway(s, s.pay.account)) {
    const bill: Bill = { id: "pay", name: "Payday", amount: s.pay.amount, next: s.pay.next, repeat: s.pay.every, day: s.pay.day };
    for (const date of occurrences(bill, until)) put({ bill, date, kind: "income" });
  }
  const owed = new Map(d.debts.map((x) => [x.id, x.owed]));
  const toSave = new Map(d.goals.map((g) => [g.id, g.left]));
  const take = (left: Map<string, number>, id: string, amount: number) => {
    const n = Math.min(left.get(id) ?? 0, Math.max(0, amount));
    left.set(id, (left.get(id) ?? 0) - n);
    return n;
  };
  const everyday = everydayMonth(s, today).amount;
  const rows: MonthAhead[] = [];
  // Set aside as each payday lands. With several incomes, at the start of each month.
  const single = !hasIncomes(s);
  const paydays = new Set(single ? occurrences({ id: "pay", name: "", amount: 0, next: s.pay.next, repeat: s.pay.every, day: s.pay.day }, until) : []);
  let bank = d.bank;
  for (let day = today; day < until; day = addDays(day, 1)) {
    const month = day.slice(0, 7);
    if (rows.at(-1)?.month !== month) {
      const r: MonthAhead = { month, in: 0, bills: 0, debts: 0, sent: 0, goals: 0, everyday: 0, end: 0, low: Infinity, lowDate: day };
      rows.push(r);
    }
    const r = rows.at(-1)!;
    const aside = (keep: "goals" | "debts", n: number) => { r[keep] += n; bank -= n; };
    if (day === today || (single ? paydays.has(day) : day.endsWith("-01"))) {
      for (const g of d.goals) if (!isAway(s, g.account)) aside("goals", take(toSave, g.id, day === today ? g.pending : g.perPay));
      for (const x of d.debts) if (!x.next && !isAway(s, x.account)) aside("debts", take(owed, x.id, day === today ? x.pending : x.perPay));
    }
    for (const i of items.get(day) ?? []) {
      const amount = i.kind === "debt" ? take(owed, i.bill.id, i.bill.amount) : i.bill.amount;
      r[comesIn(i) ? "in" : i.kind === "debt" ? "debts" : i.kind === "move" ? "sent" : "bills"] += amount;
      bank += comesIn(i) ? amount : -amount;
    }
    const spend = everyday / dayOf(addDays(addMonths(month + "-01", 1), -1));
    if (day > today) { r.everyday += spend; bank -= spend; }
    if (bank < r.low) { r.low = bank; r.lowDate = day; }
    r.end = bank;
  }
  return rows.map((r) => ({ ...r, everyday: Math.round(r.everyday), end: Math.round(r.end), low: Math.round(r.low) }));
}

export interface MonthRow { month: string; income: number; bills: number; debts: number; spending: number; kept: number }

/** Leaves separate accounts out; money sent to them counts with bills, and money back from them as income. Newest first, up to a year, with empty months in between included. */
export function monthRows(s: PlannerState, today: string): MonthRow[] {
  const dates = s.ledger.filter((e) => e.kind !== "adjust").map((e) => e.date).sort();
  if (!dates.length) return [];
  const first = dates[0].slice(0, 7);
  const rows: MonthRow[] = [];
  for (let d = today.slice(0, 7) + "-01"; d.slice(0, 7) >= first && rows.length < 12; d = addMonths(d, -1)) {
    const month = d.slice(0, 7);
    const of = (k: EntryKind) => sum(s.ledger.filter((e) => e.kind === k && e.date.startsWith(month) && !isAway(s, e.account)), (e) => e.amount);
    const crossed = s.ledger.filter((e) => e.kind === "move" && e.date.startsWith(month)).map((e) => signedHome(s, e));
    const row = { month, income: of("income") + sum(crossed, (n) => Math.max(0, n)), bills: of("bill") - sum(crossed, (n) => Math.min(0, n)), debts: of("debt"), spending: of("spend") };
    rows.push({ ...row, kept: row.income - row.bills - row.debts - row.spending });
  }
  return rows;
}

// ---------- typing "coffee 4.50" ----------

const HINTS: [RegExp, RegExp][] = [
  [/coffee|lunch|dinner|breakfast|grocer|food|snack|takeaway|restaurant|tesco|sainsbury|asda|aldi|lidl|morrisons|waitrose|co-?op|greggs|pret|deliveroo|uber ?eats|just ?eat/i, /food|grocer|eat/i],
  [/bus|train|tube|taxi|uber|bolt|fuel|petrol|diesel|parking|tfl|rail|oyster/i, /transport|travel|car|commut/i],
  [/cinema|film|movie|pub|drinks?|bar|game|gig|concert|club|bowling/i, /fun|entertain|social|leisure/i],
  [/gift|present|card|flowers/i, /gift|present/i],
  [/shirt|shoes|trainers|jeans|jacket|dress|socks|primark|asos|zara|vinted/i, /cloth|shopping|fashion/i],
  [/ikea|b&q|furniture|kitchen|cleaning|garden|bedding|homebase/i, /home|house/i],
  [/pharmacy|boots|gym|doctor|dentist|prescription/i, /health|fitness|wellbeing/i],
];

export function guessBudget(s: PlannerState, name: string): string | undefined {
  const known = new Set(s.budgets.map((b) => b.id));
  const lower = name.toLowerCase();
  const past = s.ledger.findLast((e) => e.kind === "spend" && e.ref && known.has(e.ref) && e.name.toLowerCase() === lower);
  if (past) return past.ref;
  const named = s.budgets.find((b) => lower.includes(b.name.toLowerCase()));
  if (named) return named.id;
  for (const [text, budget] of HINTS) {
    if (new RegExp(`\\b(?:${text.source})`, "i").test(name)) {
      const hit = s.budgets.find((b) => budget.test(b.name));
      if (hit) return hit.id;
    }
  }
}

/** Branches and store numbers count as the same shop: "Tesco Express 3021" is Tesco. */
export function shopOf(name: string): string {
  const clean = name.replace(/[’']/g, "").replace(/\s+/g, " ").trim();
  let short = clean.replace(/\.(co\.uk|com)\b.*$/i, "");
  for (let was = ""; was !== short;) {
    was = short;
    short = short.replace(/\s+(?:#?\d+|stores?|express|extra|metro|superstore|supermarkets?|local|online|petrol|ltd|plc|uk|gb)$/i, "");
  }
  return (short || clean).toLowerCase();
}

export interface Shop { id: string; name: string; total: number; visits: number }

/** Spending added up by shop, biggest first. */
export function byShop(entries: Entry[]): Shop[] {
  const shops = new Map<string, Shop>();
  for (const e of entries) {
    if (e.kind !== "spend") continue;
    const id = shopOf(e.name);
    const shop = shops.get(id) ?? { id, name: e.name, total: 0, visits: 0 };
    // The shortest way it's been written: "Tesco" rather than "Tesco Express".
    shops.set(id, { id, name: e.name.length < shop.name.length ? e.name : shop.name, total: shop.total + e.amount, visits: shop.visits + 1 });
  }
  return [...shops.values()].sort((a, b) => b.total - a.total);
}

export interface Bought { name: string; total: number; times: number; /** Price for one, when it was first and last bought singly. */ first?: number; last?: number }
export interface Group { id: string; name: string; total: number; items: Bought[] }

/** Everything on the receipts, by group and then by thing, biggest first. */
export function bought(entries: Entry[]): { groups: Group[]; total: number; receipts: number } {
  const groups = new Map<string, Map<string, Bought>>();
  let total = 0, receipts = 0;
  for (const e of [...entries].sort((a, b) => a.date.localeCompare(b.date))) {
    if (e.kind !== "spend" || !e.lines?.length) continue;
    receipts++;
    for (const l of e.lines) {
      const k = l.k in GROUPS ? l.k : "other";
      const items = groups.get(k) ?? new Map<string, Bought>();
      groups.set(k, items);
      const id = l.n.toLowerCase();
      const was = items.get(id);
      const each = l.q ? Math.round(l.a / l.q) : undefined;
      items.set(id, { name: was?.name ?? l.n, total: (was?.total ?? 0) + l.a, times: (was?.times ?? 0) + (l.q ?? 1), first: was?.first ?? each, last: each ?? was?.last });
      total += l.a;
    }
  }
  const by = (a: { total: number }, b: { total: number }) => b.total - a.total;
  return { total, receipts, groups: [...groups].map(([id, items]) => {
    const all = [...items.values()].sort(by);
    return { id, name: GROUPS[id], total: sum(all, (x) => x.total), items: all };
  }).sort(by) };
}

/** Moves a thing to another group, on every receipt it's on. */
export const regroup = (s: PlannerState, name: string, k: string): PlannerState => {
  const same = (l: Line) => l.n.toLowerCase() === name.toLowerCase();
  return { ...s, ledger: s.ledger.map((e) => (e.lines?.some(same) ? { ...e, lines: e.lines.map((l) => (same(l) ? { ...l, k } : l)) } : e)) };
};

/** Names used before and their latest group, most bought first, so the same thing keeps one name. */
export function knownItems(s: PlannerState): { name: string; k: string }[] {
  const seen = new Map<string, { name: string; k: string; n: number }>();
  for (const e of s.ledger) for (const l of e.lines ?? []) {
    const id = l.n.toLowerCase();
    seen.set(id, { name: seen.get(id)?.name ?? l.n, k: l.k, n: (seen.get(id)?.n ?? 0) + 1 });
  }
  return [...seen.values()].sort((a, b) => b.n - a.n);
}

export function parseQuick(text: string): { name: string; amount: number; income: boolean } | null {
  const t = text.trim();
  const matches = [...t.matchAll(/(?<![\w.,-])(\+)?£?(\d[\d,]*(?:\.\d{1,2})?|\.\d{1,2})(?![\w.,]*\d)(?=\s|$)/g)];
  const m = matches.at(-1);
  if (!m) return null;
  const amount = toPence(m[2]);
  if (!amount || amount <= 0) return null;
  const name = (t.slice(0, m.index) + " " + t.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
  const income = Boolean(m[1]) || name.startsWith("+");
  const label = name.replace(/^\+\s*/, "").slice(0, 80);
  return { name: label ? label[0].toUpperCase() + label.slice(1) : income ? "Money in" : "Spending", amount, income };
}

// ---------- changes: each returns a new state ----------

export const addEntry = (s: PlannerState, e: Omit<Entry, "id">): PlannerState => ({
  ...s,
  ledger: [...s.ledger, { ...e, ...inAccount(s, e.account), id: uid() }],
});

export function payBill(s: PlannerState, billId: string, today: string): PlannerState {
  const bill = s.bills.find((b) => b.id === billId);
  if (!bill || bill.done) return s;
  const paid = addEntry(s, { date: today, kind: "bill", name: bill.name, amount: bill.amount, ref: bill.id, due: bill.next, account: bill.account });
  return {
    ...paid,
    bills: s.bills.map((b) =>
      b.id !== billId ? b : b.repeat === "once" ? { ...b, done: true } : { ...b, next: step(b.next, b.repeat, b.day) }
    ),
  };
}

const moveOn = <T extends Bill>(b: T): T => (b.repeat === "once" ? { ...b, done: true } : { ...b, next: step(b.next, b.repeat, b.day) });

export function receiveIncome(s: PlannerState, id: string, amount: number, today: string): PlannerState {
  const i = s.incomes?.find((x) => x.id === id);
  if (!i || i.done) return s;
  const got = addEntry(s, { date: today, kind: "income", name: i.name, amount, ref: id, due: i.next, account: i.account });
  return { ...got, incomes: s.incomes!.map((x) => (x.id === id ? moveOn(x) : x)) };
}

/** Pays a fixed-day debt payment and moves it to next month. */
export function payDebt(s: PlannerState, id: string, today: string): PlannerState {
  const x = s.debts.find((o) => o.id === id);
  const amount = x ? Math.min(x.perPay, owedOf(s, id)) : 0;
  if (!x?.next || !amount) return s;
  const paid = addEntry(s, { date: today, kind: "debt", name: x.name, amount, ref: id, due: x.next, account: x.account });
  return { ...paid, debts: s.debts.map((o) => (o.id === id ? { ...o, next: step(x.next!, "monthly", x.day ?? dayOf(x.next!)) } : o)) };
}

/** Records a regular transfer and moves it on to its next date. */
export function sendTransfer(s: PlannerState, id: string, today: string): PlannerState {
  const t = transfersOf(s).find((x) => x.id === id);
  if (!t || t.done) return s;
  const sent = addEntry(s, { date: today, kind: "move", name: t.name, amount: t.amount, ref: id, due: t.next, account: t.account, to: t.to });
  return { ...sent, transfers: s.transfers!.map((x) => (x.id === id ? moveOn(x) : x)) };
}

export function getPaid(s: PlannerState, amount: number, today: string): PlannerState {
  const { start, next, every, day } = s.pay;
  // Paid early: the new period starts now. Recorded late: it started on the payday itself.
  const date = today < next ? today : next;
  const paid = addEntry(s, { date, kind: "income", name: "Payday", amount, prev: { start, next }, account: s.pay.account });
  return { ...paid, pay: { ...s.pay, start: date, next: step(next, every, day) } };
}

/** Removes an entry and puts back whatever it had moved on (a bill's due date, the pay period). Automatic income stays moved on, or it would come straight back. */
export function removeEntry(s: PlannerState, id: string): PlannerState {
  const e = s.ledger.find((x) => x.id === id);
  if (!e) return s;
  const ledger = s.ledger.filter((x) => x.id !== id);
  let { bills, pay, incomes, debts, transfers } = s;
  const latest = !ledger.some((x) => x.kind === e.kind && x.ref === e.ref && (x.due ?? "") > (e.due ?? ""));
  if (e.kind === "income" && e.due && latest && !e.auto) incomes = incomes?.map((i) => (i.id === e.ref ? { ...i, next: e.due!, done: false } : i));
  if (e.kind === "move" && e.due && latest && !e.auto) transfers = transfers?.map((t) => (t.id === e.ref ? { ...t, next: e.due!, done: false } : t));
  if (e.kind === "debt" && e.due && latest) debts = debts.map((x) => (x.id === e.ref ? { ...x, next: e.due } : x));
  if (e.kind === "bill" && e.due && !ledger.some((x) => x.kind === "bill" && x.ref === e.ref && (x.due ?? "") > e.due!)) {
    bills = bills.map((b) => (b.id === e.ref ? { ...b, next: e.due!, done: false } : b));
  }
  if (e.prev && !ledger.some((x) => x.prev && x.prev.next > e.prev!.next)) {
    pay = { ...pay, ...e.prev };
  }
  return { ...s, ledger, bills, pay, debts, ...(incomes && { incomes }), ...(transfers && { transfers }) };
}

/** Adds an account, or renames one and corrects its balance. The first one replaces the single bank balance. */
export function saveAccount(s: PlannerState, a: { id: string; name: string; separate?: boolean }, balance: number, today: string): PlannerState {
  const { needsBank: _, ...rest } = s;
  const old = s.accounts?.find((x) => x.id === a.id);
  if (!old) return { ...rest, accounts: [...(s.accounts ?? []), { id: a.id, name: a.name, opening: balance, ...(a.separate && { separate: true }) }] };
  const change = balance - accountBalance(s, old);
  const next = { ...s, accounts: s.accounts!.map((x) => (x.id === a.id ? { ...x, name: a.name, separate: Boolean(a.separate) } : x)) };
  return change ? addEntry(next, { date: today, kind: "adjust", name: "Balance corrected", amount: change, account: a.id }) : next;
}

/** Its money leaves the total. Removing the last one goes back to a single balance. */
export function removeAccount(s: PlannerState, id: string): PlannerState {
  const { accounts = [], transfers, ...others } = s;
  const kept = transfers?.filter((t) => t.account !== id && t.to !== id);
  const rest = { ...others, ...(kept?.length && { transfers: kept }) };
  const left = accounts.filter((a) => a.id !== id);
  return left.length ? { ...rest, accounts: left } : { ...rest, opening: bankOf(s) - sum(s.ledger, signed) };
}

export function transfer(s: PlannerState, from: string, to: string, amount: number, today: string): PlannerState {
  const names = [accountName(s, from), accountName(s, to)];
  if (from === to || amount <= 0 || !names[0] || !names[1]) return s;
  return addEntry(s, { date: today, kind: "move", name: names.join(" to "), amount, account: from, to });
}

/** Tops up an account that will run short from whichever has most to spare. */
export function topUp(d: Derived, to: AccountView): { from: AccountView; amount: number } | null {
  const from = d.accounts.filter((a) => a.id !== to.id && !a.away && a.low > 0).sort((a, b) => b.low - a.low)[0];
  return from && to.low < 0 ? { from, amount: Math.min(-to.low, from.low) } : null;
}

export function setBank(s: PlannerState, balance: number, today: string): PlannerState {
  if (hasAccounts(s)) return s;
  const change = balance - bankOf(s);
  // The first balance is where the plan starts, not a correction to it.
  if (s.needsBank) {
    const { needsBank: _, ...rest } = s;
    return { ...rest, opening: s.opening + change };
  }
  return change ? addEntry(s, { date: today, kind: "adjust", name: "Balance corrected", amount: change }) : s;
}

export function setAside(s: PlannerState, kind: "goal" | "debt", items: { id: string; name: string; amount: number }[], today: string) {
  return items
    .filter((i) => i.amount > 0)
    .reduce((acc, i) => addEntry(acc, { date: today, kind, name: i.name, amount: i.amount, ref: i.id,
      account: (kind === "goal" ? s.goals : s.debts).find((x) => x.id === i.id)?.account }), s);
}

export function moveBudget(s: PlannerState, from: string, to: string, amount: number, today: string): PlannerState {
  if (from === to || amount <= 0) return s;
  // Old periods' moves no longer affect anything, so they aren't kept.
  const current = s.shifts.filter((x) => x.period === s.pay.start);
  return { ...s, shifts: [...current, { period: s.pay.start, from, to, amount, week: weekStart(today) }] };
}

/** Lowest colour slot not in use, so an existing budget never changes colour. */
export function freeColor(budgets: Budget[]): number {
  for (let i = 0; i < MAX_BUDGETS; i++) if (!budgets.some((b) => b.color === i)) return i;
  return 0;
}

export function newPlan(input: { bank: number; pay: number; payday: string; every: PayRepeat; budgets: { name: string; limit: number }[] }): PlannerState {
  const day = dayOf(input.payday);
  return {
    v: 1,
    opening: input.bank,
    pay: { amount: input.pay, next: input.payday, start: step(input.payday, input.every, day, -1), every: input.every, day },
    budgets: input.budgets.slice(0, MAX_BUDGETS).map((b, color) => ({ id: uid(), ...b, color })),
    shifts: [], bills: [], goals: [], debts: [], ledger: [],
  };
}

// ---------- checking data from outside ----------

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const int = (x: unknown) => typeof x === "number" && Number.isSafeInteger(x);
const pos = (x: unknown) => int(x) && (x as number) >= 0;
const str = (x: unknown, max = 200) => typeof x === "string" && x.length <= max;
const date = (x: unknown) =>
  typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(toMs(x)) && toIso(toMs(x)) === x;
const day = (x: unknown) => int(x) && (x as number) >= 1 && (x as number) <= 31;
const list = (x: unknown, max: number, ok: (o: Obj) => boolean) =>
  Array.isArray(x) && x.length <= max && x.every((o) => isObj(o) && ok(o));
const flag = (x: unknown) => x === undefined || typeof x === "boolean";
const place = (x: unknown) => x === undefined || str(x, 40);
const named = (o: Obj) => str(o.id, 40) && str(o.name);
const extra = (o: Obj) => (o.note === undefined || str(o.note, 300)) && (o.unsure === undefined || typeof o.unsure === "boolean") && place(o.account);
const PAY_REPEATS = ["weekly", "fortnightly", "fourweekly", "monthly"];
const REPEATS = [...PAY_REPEATS, "once", "quarterly", "yearly"];
const KINDS = ["spend", "bill", "goal", "debt", "income", "adjust", "move"];

const isBill = (o: Obj) => named(o) && pos(o.amount) && date(o.next) && day(o.day) && REPEATS.includes(o.repeat as string) && extra(o);

export function isPlannerState(x: unknown): x is PlannerState {
  return (
    isObj(x) && x.v === 1 && int(x.opening) &&
    isObj(x.pay) && pos(x.pay.amount) && date(x.pay.next) && date(x.pay.start) && day(x.pay.day) && place(x.pay.account) &&
    (x.accounts === undefined || list(x.accounts, MAX_ACCOUNTS, (o) => named(o) && int(o.opening) && flag(o.separate))) &&
    (x.transfers === undefined || list(x.transfers, 100, (o) => isBill(o) && flag(o.auto) && str(o.account, 40) && str(o.to, 40))) &&
    PAY_REPEATS.includes(x.pay.every as string) &&
    list(x.budgets, MAX_BUDGETS, (o) => named(o) && pos(o.limit) && pos(o.color) && (o.weekly === undefined || typeof o.weekly === "boolean")) &&
    list(x.shifts, 5000, (o) => date(o.period) && str(o.from, 40) && str(o.to, 40) && pos(o.amount) && (o.week === undefined || date(o.week))) &&
    list(x.bills, 500, isBill) && (x.incomes === undefined || list(x.incomes, 100, (o) => isBill(o) && flag(o.auto))) &&
    (x.needsBank === undefined || typeof x.needsBank === "boolean") &&
    list(x.goals, 200, (o) => named(o) && pos(o.target) && int(o.before) && pos(o.perPay) && place(o.account)) &&
    list(x.debts, 200, (o) => named(o) && extra(o) && (o.group === undefined || str(o.group, 40)) &&
      (o.next === undefined || date(o.next)) && (o.day === undefined || day(o.day)) && pos(o.original) && int(o.before) && pos(o.perPay) &&
      typeof o.apr === "number" && o.apr >= 0 && o.apr <= 1000) &&
    list(x.ledger, 50_000, (o) => named(o) && date(o.date) && KINDS.includes(o.kind as string) &&
      (o.kind === "adjust" ? int(o.amount) : pos(o.amount)) &&
      flag(o.auto) && place(o.account) && place(o.to) && (o.lines === undefined || list(o.lines, 300, (l) => str(l.n, 80) && pos(l.a) && str(l.k, 12) && (l.q === undefined || pos(l.q)))) && (o.photo === undefined || (typeof o.photo === "string" && /^[\w-]{1,64}$/.test(o.photo))) && (o.ref === undefined || str(o.ref, 40)) && (o.due === undefined || date(o.due)) &&
      (o.prev === undefined || (isObj(o.prev) && date(o.prev.start) && date(o.prev.next))))
  );
}
