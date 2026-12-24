import { isPlannerState, type Entry, type PlannerState } from "./model";

// Two people can change the shared plan at the same moment. This keeps both
// sets of changes, by comparing each side with the version they started from.

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
type Item = { id: string };

/** Field by field: whichever side changed it. If both did, mine. */
function fields<T extends object>(base: T, mine: T, theirs: T): T {
  const out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)]) as Set<keyof T & string>) {
    const value = same(mine[k], base[k]) ? theirs[k] : mine[k];
    if (value !== undefined) out[k] = value;
  }
  return out as T;
}

/** Item by item. Something one side deleted stays deleted, unless the other changed it. */
function list<T extends Item>(base: T[] = [], mine: T[] = [], theirs: T[] = []): T[] {
  const was = new Map(base.map((x) => [x.id, x]));
  const my = new Map(mine.map((x) => [x.id, x]));
  const their = new Set(theirs.map((x) => x.id));
  const out: T[] = [];
  for (const t of theirs) {
    const m = my.get(t.id), b = was.get(t.id);
    if (m) out.push(b ? fields(b, m, t) : m);
    else if (!b || !same(b, t)) out.push(t);
  }
  for (const m of mine) {
    const b = was.get(m.id);
    if (!their.has(m.id) && (!b || !same(b, m))) out.push(m);
  }
  return out;
}

/** Lists whose items have no id: what each side added is kept, what either removed is gone. */
function plain<T>(base: T[], mine: T[], theirs: T[]): T[] {
  const left = base.map((x) => JSON.stringify(x));
  const added = mine.filter((x) => {
    const i = left.indexOf(JSON.stringify(x));
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
  const kept = theirs.filter((x) => {
    const i = left.indexOf(JSON.stringify(x));
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
  return [...kept, ...added];
}

/** Both ticked off the same payment: it only happened once. */
const payment = (e: Entry) => (e.due && e.ref ? `${e.kind} ${e.ref} ${e.due}` : null);

/** An automatic payment one side has already said never came. */
function refused(e: Entry, base: PlannerState, other: PlannerState): boolean {
  if (!e.auto || other.ledger.some((x) => x.id === e.id)) return false;
  const next = (s: PlannerState) => [...(s.incomes ?? []), ...(s.transfers ?? [])].find((x) => x.id === e.ref)?.next;
  const before = next(base), after = next(other);
  return Boolean(before && after && e.due && before <= e.due && after > e.due);
}

/** Null when the two can't be put together, so somebody has to choose. */
export function merge(base: PlannerState, mine: PlannerState, theirs: PlannerState): PlannerState | null {
  const old = new Set(base.ledger.map((e) => e.id));
  const theirNew = new Set(theirs.ledger.filter((e) => !old.has(e.id)).map(payment).filter(Boolean));
  const theirIds = new Set(theirs.ledger.map((e) => e.id));
  const ledger = list(base.ledger, mine.ledger, theirs.ledger).filter((e) => {
    if (old.has(e.id)) return true;
    if (theirIds.has(e.id)) return !refused(e, base, mine);
    return !theirNew.has(payment(e)) && !refused(e, base, theirs);
  });
  const some = <T,>(key: string, xs: T[]) => (xs.length ? { [key]: xs } : {});
  const { accounts: _a, incomes: _i, transfers: _t, ...rest } = fields(base, mine, theirs);
  const out = {
    ...rest, pay: fields(base.pay, mine.pay, theirs.pay), ledger,
    budgets: list(base.budgets, mine.budgets, theirs.budgets), bills: list(base.bills, mine.bills, theirs.bills),
    goals: list(base.goals, mine.goals, theirs.goals), debts: list(base.debts, mine.debts, theirs.debts),
    shifts: plain(base.shifts, mine.shifts, theirs.shifts),
    ...some("accounts", list(base.accounts, mine.accounts, theirs.accounts)),
    ...some("incomes", list(base.incomes, mine.incomes, theirs.incomes)),
    ...some("transfers", list(base.transfers, mine.transfers, theirs.transfers)),
  };
  return isPlannerState(out) ? out : null;
}
