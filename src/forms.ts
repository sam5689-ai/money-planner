import {
  addDays, isAway, transfersOf, MAX_ACCOUNTS, MAX_BUDGETS, accountFor, accountName, gbp, hasAccounts, removeAccount, saveAccount, transfer, dayOf, freeColor, setBank, step, uid,
  hasIncomes, type Account, type AccountView, type Bill, type Budget, type Income, type DebtView, type Derived, type GoalView, type PayRepeat, type PlannerState, type Repeat, type Transfer,
} from "./model";
import { say, update } from "./store";
import type { Field, SheetSpec, Values } from "./ui";

const money = (p: number) => (p / 100).toFixed(p % 100 ? 2 : 0);

export const PAY_OPTIONS: { value: PayRepeat; label: string }[] = [
  { value: "monthly", label: "Every month" },
  { value: "fourweekly", label: "Every 4 weeks" },
  { value: "fortnightly", label: "Every 2 weeks" },
  { value: "weekly", label: "Every week" },
];
const BILL_OPTIONS: { value: Repeat; label: string }[] = [
  ...PAY_OPTIONS,
  { value: "quarterly", label: "Every 3 months" },
  { value: "yearly", label: "Every year" },
  { value: "once", label: "Just once" },
];

const without = <T extends { id: string }>(xs: T[], id: string) => xs.filter((x) => x.id !== id);
const put = <T extends { id: string }>(xs: T[], x: T) =>
  xs.some((o) => o.id === x.id) ? xs.map((o) => (o.id === x.id ? x : o)) : [...xs, x];

/** A choice of account, once there are any. */
const accountField = (s: PlannerState, label: string, value?: string): Field[] => hasAccounts(s)
  ? [{ name: "account", label, type: "select", value: accountFor(s, value), options: s.accounts!.map((a) => ({ value: a.id, label: a.name })) }] : [];
const picked = (v: Values) => (v.account ? { account: v.account as string } : {});

export function billForm(s: PlannerState, today: string, bill?: Bill): SheetSpec {
  return {
    title: bill ? "Edit bill" : "Add a bill",
    submit: bill ? "Save" : "Add bill",
    fields: [
      { name: "name", label: "Name", type: "text", value: bill?.name },
      { name: "amount", label: "Amount", type: "money", min: 1, value: bill && money(bill.amount) },
      { name: "next", label: "Next due", type: "date", value: bill?.next ?? today, hint: bill?.unsure ? "This date is a guess. Saving confirms it." : undefined },
      { name: "repeat", label: "Repeats", type: "select", value: bill?.repeat ?? "monthly", options: BILL_OPTIONS },
      ...accountField(s, "Paid from", bill?.account),
      { name: "note", label: "Note", type: "text", optional: true, value: bill?.note },
    ],
    onSubmit: (v) => {
      const next = v.next as string;
      const saved: Bill = {
        id: bill?.id ?? uid(), name: v.name as string, amount: v.amount as number, next, repeat: v.repeat as Repeat,
        // Keep "the 31st" when only the name or amount changed.
        day: bill && bill.next === next ? bill.day : dayOf(next),
        ...(v.note ? { note: v.note as string } : {}), ...picked(v),
      };
      update((s) => ({ ...s, bills: put(s.bills, saved) }), bill ? `${saved.name} saved` : `${saved.name} added`);
    },
    remove: bill && {
      label: "Delete bill",
      onRemove: () => update((s) => ({ ...s, bills: without(s.bills, bill.id) }), `${bill.name} deleted. Past payments are kept.`),
    },
  };
}

/** Adding a second income turns the single payday into the first of several. */
export function incomeForm(s: PlannerState, today: string, income?: Income): SheetSpec {
  const list = (x: PlannerState): Income[] =>
    x.incomes?.length ? x.incomes : [{ id: "payday", name: "Payday", amount: x.pay.amount, next: x.pay.next, repeat: x.pay.every, day: x.pay.day, ...(x.pay.account ? { account: x.pay.account } : {}) }];
  return {
    title: income ? "Edit money in" : "Add money in",
    submit: income ? "Save" : "Add",
    fields: [
      { name: "name", label: "Where from?", type: "text", value: income?.name },
      { name: "amount", label: "Amount", type: "money", min: 1, value: income && money(income.amount) },
      { name: "next", label: "Next arrives", type: "date", value: income?.next ?? today, hint: income?.unsure ? "This date is a guess. Saving confirms it." : undefined },
      { name: "repeat", label: "Repeats", type: "select", value: income?.repeat ?? "monthly", options: BILL_OPTIONS },
      { name: "arrives", label: "On the day", type: "select", value: income?.auto ? "auto" : "ask", options: [{ value: "ask", label: "Ask me if it's arrived" }, { value: "auto", label: "Add it automatically" }],
        hint: "Automatic suits money that's always the same amount." },
      ...accountField(s, "Goes into", income?.account),
    ],
    onSubmit: (v) => {
      const next = v.next as string;
      const saved: Income = {
        id: income?.id ?? uid(), name: v.name as string, amount: v.amount as number, next, repeat: v.repeat as Repeat,
        day: income && income.next === next ? income.day : dayOf(next),
        ...(v.arrives === "auto" ? { auto: true } : {}), ...picked(v),
      };
      update((x) => ({ ...x, incomes: put(list(x), saved) }), income ? `${saved.name} saved` : `${saved.name} added`);
    },
    remove: income && (s.incomes?.length ?? 0) > 1 ? {
      label: "Delete",
      onRemove: () => update((x) => ({ ...x, incomes: without(x.incomes ?? [], income.id) }), `${income.name} deleted. Money already received is kept.`),
    } : undefined,
  };
}

export function goalForm(s: PlannerState, goal?: GoalView): SheetSpec {
  return {
    title: goal ? "Edit goal" : "Add a goal",
    submit: goal ? "Save" : "Add goal",
    fields: [
      { name: "name", label: "What for?", type: "text", value: goal?.name },
      { name: "target", label: "How much do you need?", type: "money", min: 1, value: goal && money(goal.target) },
      { name: "saved", label: "Already saved", type: "money", optional: true, value: goal ? money(goal.saved) : undefined, hint: "Changing this doesn't touch your bank balance" },
      { name: "perPay", label: "Save each time", type: "money", optional: true, value: goal && money(goal.perPay) },
      ...accountField(s, "Taken from", goal?.account),
    ],
    onSubmit: (v) => {
      const moved = goal ? goal.saved - goal.before : 0;
      const saved = {
        id: goal?.id ?? uid(), name: v.name as string, target: v.target as number,
        before: (v.saved as number) - moved, perPay: v.perPay as number, ...picked(v),
      };
      update((s) => ({ ...s, goals: put(s.goals, saved) }), goal ? `${saved.name} saved` : `${saved.name} added`);
    },
    remove: goal && {
      label: "Delete goal",
      onRemove: () => update((s) => ({ ...s, goals: without(s.goals, goal.id) }), `${goal.name} deleted. Your bank balance hasn't changed.`),
    },
  };
}

export function debtForm(s: PlannerState, debt?: DebtView): SheetSpec {
  return {
    title: debt ? "Edit debt" : "Add a debt",
    submit: debt ? "Save" : "Add debt",
    fields: [
      { name: "name", label: "Name", type: "text", value: debt?.name },
      { name: "owed", label: "Still owed", type: "money", value: debt && money(debt.owed), hint: debt ? "Update this from your statement now and then" : undefined },
      { name: "original", label: "Borrowed at the start", type: "money", optional: true, value: debt && money(debt.original), hint: "Leave empty to start from what's owed now" },
      { name: "apr", label: "Interest a year", type: "percent", value: debt ? String(debt.apr) : "" },
      { name: "perPay", label: "Pay each time", type: "money", optional: true, value: debt && money(debt.perPay) },
      { name: "next", label: "Next payment", type: "date", optional: true, value: debt?.next, hint: debt?.unsure ? "This date is a guess. Saving confirms it." : "For a fixed monthly date. Leave empty to pay whenever." },
      ...accountField(s, "Paid from", debt?.account),
      { name: "note", label: "Note", type: "text", optional: true, value: debt?.note },
    ],
    onSubmit: (v) => {
      const owed = v.owed as number;
      const paid = debt ? debt.before - debt.owed : 0;
      const saved = {
        id: debt?.id ?? uid(), name: v.name as string, original: Math.max(owed, v.original as number),
        before: owed + paid, apr: v.apr as number, perPay: v.perPay as number,
        ...picked(v),
        ...(debt?.group ? { group: debt.group } : {}),
        ...(v.note ? { note: v.note as string } : {}),
        ...(v.next ? { next: v.next as string, day: debt?.next === v.next && debt.day ? debt.day : dayOf(v.next as string) } : {}),
      };
      update((s) => ({ ...s, debts: put(s.debts, saved) }), debt ? `${saved.name} saved` : `${saved.name} added`);
    },
    remove: debt && {
      label: "Delete debt",
      onRemove: () => update((s) => ({ ...s, debts: without(s.debts, debt.id) }), `${debt.name} deleted`),
    },
  };
}

export function budgetForm(s: PlannerState, budget?: Budget): SheetSpec | null {
  if (!budget && s.budgets.length >= MAX_BUDGETS) {
    say(`${MAX_BUDGETS} budgets is the most you can have. Rename or delete one first.`);
    return null;
  }
  return {
    title: budget ? "Edit budget" : "Add a budget",
    submit: budget ? "Save" : "Add budget",
    fields: [
      { name: "name", label: "Name", type: "text", value: budget?.name },
      { name: "limit", label: "Limit", type: "money", value: budget && money(budget.limit) },
      { name: "every", label: "For each", type: "select", value: budget?.weekly ? "week" : "period", hint: "Weeks run Sunday to Saturday. The month's total is worked out for you.",
        options: [{ value: "period", label: hasIncomes(s) ? "Month" : "Pay period" }, { value: "week", label: "Week" }] },
    ],
    onSubmit: (v) => {
      const saved = {
        id: budget?.id ?? uid(), name: v.name as string, limit: v.limit as number,
        color: budget?.color ?? freeColor(s.budgets),
        ...(v.every === "week" ? { weekly: true } : {}),
      };
      update((x) => ({ ...x, budgets: put(x.budgets, saved) }), budget ? `${saved.name} saved` : `${saved.name} added`);
    },
    remove: budget && {
      label: "Delete budget",
      onRemove: () =>
        update((x) => ({
          ...x,
          budgets: without(x.budgets, budget.id),
          shifts: x.shifts.filter((m) => m.from !== budget.id && m.to !== budget.id),
        }), `${budget.name} deleted. Its spending is kept.`),
    },
  };
}

export const payFields = (p: { bank?: number; pay?: number; next: string; every: PayRepeat }): Field[] => [
  { name: "bank", label: "In the bank now", type: "money", allowNegative: true, value: p.bank === undefined ? undefined : money(p.bank) },
  { name: "pay", label: "Your usual pay", type: "money", value: p.pay === undefined ? undefined : money(p.pay), hint: "After tax" },
  { name: "next", label: "Next payday", type: "date", value: p.next },
  { name: "every", label: "You're paid", type: "select", value: p.every, options: PAY_OPTIONS },
];

export function settingsForm(s: PlannerState, d: Derived): SheetSpec {
  if (d.multi) return {
    title: "Bank balance", submit: "Save",
    fields: [{ name: "bank", label: "In the bank now", type: "money", allowNegative: true, value: s.needsBank ? "" : money(d.bank), hint: "Money in is under Bills" }],
    onSubmit: (v) => update((x) => setBank(x, v.bank as number, d.today), "Balance saved"),
  };
  return {
    title: hasAccounts(s) ? "Payday" : "Bank and payday",
    submit: "Save",
    fields: [...payFields({ bank: d.bank, pay: s.pay.amount, next: s.pay.next, every: s.pay.every }).filter((f) => f.name !== "bank" || !hasAccounts(s)), ...accountField(s, "Pay goes into", s.pay.account)],
    onSubmit: (v: Values) =>
      update((x) => {
        const next = v.next as string;
        const every = v.every as PayRepeat;
        const same = next === x.pay.next && every === x.pay.every;
        const day = next === x.pay.next ? x.pay.day : dayOf(next);
        const start = same ? x.pay.start : step(next, every, day, -1);
        const moved = {
          ...x,
          pay: { amount: v.pay as number, next, every, day, start, ...picked(v) },
          shifts: x.shifts.map((m) => (m.period === x.pay.start ? { ...m, period: start } : m)),
        };
        return hasAccounts(moved) ? moved : setBank(moved, v.bank as number, d.today);
      }, "Saved"),
  };
}

export function accountForm(s: PlannerState, today: string, account?: AccountView): SheetSpec | null {
  if (!account && (s.accounts?.length ?? 0) >= MAX_ACCOUNTS) {
    say(`${MAX_ACCOUNTS} accounts is the most you can have.`);
    return null;
  }
  return {
    title: account ? "Edit account" : "Add an account",
    submit: account ? "Save" : "Add account",
    fields: [
      { name: "name", label: "Name", type: "text", value: account?.name },
      { name: "balance", label: "In it now", type: "money", allowNegative: true, value: account && money(account.balance),
        hint: !hasAccounts(s) ? "Your accounts added together become your bank total, in place of the single balance." : account ? "Correct this from your banking app now and then" : "Use a minus if it's overdrawn" },
      // One account always has to be the everyday one.
      ...(s.accounts?.some((a) => a.id !== account?.id && !a.separate) ? [{ name: "separate", label: "Counts towards safe to spend?", type: "select" as const, value: account?.separate ? "no" : "yes",
        options: [{ value: "yes", label: "Yes, it's everyday money" }, { value: "no", label: "No, keep it separate" }], hint: "A separate account has its own income and bills, and stays out of your total." }] : []),
    ],
    onSubmit: (v) => {
      const saved = { id: account?.id ?? uid(), name: v.name as string, separate: v.separate === "no" };
      update((x) => saveAccount(x, saved, v.balance as number, today), account ? `${saved.name} saved` : `${saved.name} added`);
    },
    remove: account && {
      label: "Remove account",
      onRemove: () => update((x) => removeAccount(x, account.id),
        (s.accounts?.length ?? 0) > 1 ? `${account.name} removed, along with the ${gbp(account.balance)} in it` : `${account.name} removed. Back to a single bank balance.`),
    },
  };
}

export function transferForm(s: PlannerState, today: string, start: { from?: string; to?: string; amount?: number } = {}): SheetSpec {
  const accounts = s.accounts ?? [];
  const options = accounts.map((a: Account) => ({ value: a.id, label: a.name }));
  const from = start.from ?? accounts.find((a) => a.id !== start.to)?.id;
  return {
    title: "Move money", submit: "Move it",
    fields: [
      { name: "from", label: "From", type: "select", value: from, options },
      { name: "to", label: "To", type: "select", value: start.to ?? accounts.find((a) => a.id !== from)?.id, options },
      { name: "amount", label: "Amount", type: "money", min: 1, value: start.amount ? money(start.amount) : undefined, hint: "This records it here. Make the transfer in your banking app too." },
    ],
    onSubmit: (v) => {
      if (v.from === v.to) return say("Pick two different accounts. Nothing was moved.");
      update((x) => transfer(x, v.from as string, v.to as string, v.amount as number, today),
        `${gbp(v.amount as number)} moved to ${accountName(s, v.to as string)}`);
    },
  };
}

/** Money that goes between two accounts on a regular date. */
export function regularForm(s: PlannerState, today: string, old?: Transfer): SheetSpec {
  const accounts = s.accounts ?? [];
  const options = accounts.map((a) => ({ value: a.id, label: a.name }));
  const from = old?.account ?? accountFor(s);
  const others = accounts.filter((a) => a.id !== from);
  return {
    title: old ? "Edit regular transfer" : "Add a regular transfer", submit: old ? "Save" : "Add transfer",
    fields: [
      { name: "from", label: "From", type: "select", value: from, options },
      { name: "to", label: "To", type: "select", value: old?.to ?? (others.find((a) => isAway(s, a.id)) ?? others[0])?.id, options },
      { name: "amount", label: "Amount", type: "money", min: 1, value: old && money(old.amount) },
      { name: "next", label: "Next goes", type: "date", value: old?.next ?? addDays(today, 1) },
      { name: "repeat", label: "Repeats", type: "select", value: old?.repeat ?? "monthly", options: BILL_OPTIONS },
      { name: "arrives", label: "On the day", type: "select", value: old?.auto ? "auto" : "ask", options: [{ value: "ask", label: "I'll tick it off" }, { value: "auto", label: "Record it automatically" }],
        hint: "Automatic suits a standing order. This only records it; your bank makes the transfer." },
    ],
    onSubmit: (v) => {
      if (v.from === v.to) return say("Pick two different accounts. Nothing was saved.");
      const next = v.next as string;
      const saved: Transfer = {
        id: old?.id ?? uid(), name: "Transfer", amount: v.amount as number, next, repeat: v.repeat as Repeat, day: old?.next === next ? old.day : dayOf(next),
        account: v.from as string, to: v.to as string, ...(v.arrives === "auto" ? { auto: true } : {}),
      };
      update((x) => ({ ...x, transfers: put(x.transfers ?? [], saved) }), old ? "Transfer saved" : "Regular transfer added");
    },
    remove: old && {
      label: "Delete",
      onRemove: () => update((x) => ({ ...x, transfers: without(x.transfers ?? [], old.id) }), "Regular transfer deleted. Past ones are kept."),
    },
  };
}
export const findTransfer = (s: PlannerState, id: string) => transfersOf(s).find((t) => t.id === id);

type Placed = { id: string; name: string; account?: string };
/** Everything regular that uses an account, by the list it lives in. */
const placed = (s: PlannerState) => ({
  incomes: (s.incomes ?? []).filter((x) => !x.done), bills: s.bills.filter((x) => !x.done), debts: s.debts.filter((x) => x.perPay > 0), goals: s.goals.filter((x) => x.perPay > 0),
});
export const unplaced = (s: PlannerState) =>
  hasAccounts(s) ? Object.values(placed(s)).flat().filter((x: Placed) => !accountName(s, x.account)).length : 0;

/** One screen to say which account every regular payment uses. */
export function assignForm(s: PlannerState): SheetSpec {
  const lists = placed(s);
  const first = accountName(s, accountFor(s));
  const options = [{ value: "", label: `Not chosen (uses ${first})` }, ...s.accounts!.map((a) => ({ value: a.id, label: a.name }))];
  const fields = Object.entries(lists).flatMap(([list, xs]) => xs.map((x): Field => ({
    name: `${list}:${x.id}`, label: `${x.name}, ${"perPay" in x ? gbp(x.perPay) : gbp(x.amount)}${list === "incomes" ? " in" : ""}`,
    type: "select", optional: true, options, value: accountName(s, x.account) ? x.account : "",
  })));
  return {
    title: "Which account for each?", submit: "Save", fields,
    onSubmit: (v) => {
      const set = <T extends Placed>(list: string, xs: T[]) => xs.map((x) => {
        const account = v[`${list}:${x.id}`] as string | undefined;
        return account && account !== x.account ? { ...x, account } : x;
      });
      update((x) => ({ ...x, bills: set("bills", x.bills), debts: set("debts", x.debts), goals: set("goals", x.goals), ...(x.incomes && { incomes: set("incomes", x.incomes) }) }), "Accounts saved");
    },
  };
}
