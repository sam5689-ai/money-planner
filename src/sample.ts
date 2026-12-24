import { addDays, addMonths, dayOf, diffDays, signed, step, type Entry, type PlannerState } from "./model";

/** A made-up plan for looking around. It lives in memory only and is never saved. */
export function samplePlan(today: string): PlannerState {
  const next = addDays(today, 14);
  const day = dayOf(next);
  const start = step(next, "monthly", day, -1);
  let n = 0;
  const ledger: Entry[] = [];
  const add = (date: string, kind: Entry["kind"], name: string, pounds: number, ref?: string) => {
    if (date <= today) ledger.push({ id: `ex${n++}`, date, kind, name, amount: Math.round(pounds * 100), ref });
  };
  const len = diffDays(start, today);

  // Five earlier pay periods, then the current one.
  const extra = [30, -25, 60, 15, -45];
  for (let p = 5; p >= 1; p--) {
    const from = step(start, "monthly", day, -p);
    const wobble = extra[5 - p];
    add(from, "income", "Payday", 2600);
    add(addDays(from, 2), "bill", "Rent", 850, "rent");
    add(addDays(from, 6), "bill", "Electricity", 64, "power");
    add(addDays(from, 9), "bill", "Internet", 32, "net");
    add(addDays(from, 12), "bill", "Phone", 18, "phone");
    add(addDays(from, 3), "debt", "Credit card", 90, "card");
    add(addDays(from, 3), "debt", "Sofa", 40, "sofa");
    add(addDays(from, 4), "goal", "Lisbon trip", 60, "trip");
    add(addDays(from, 4), "goal", "Rainy day", 80, "rain");
    for (const w of [1, 8, 15, 22]) add(addDays(from, w), "spend", "Weekly shop", 72 + wobble / 4, "food");
    add(addDays(from, 5), "spend", "Train pass", 96, "travel");
    add(addDays(from, 11), "spend", "Dinner out", 84 + wobble, "fun");
    add(addDays(from, 18), "spend", "Winter coat", 70 - wobble, "clothes");
    add(addDays(from, 20), "spend", "Bookshelf", 110 + wobble, "home");
  }
  add(start, "income", "Payday", 2600);
  add(addDays(start, 2), "bill", "Rent", 850, "rent");
  add(addDays(start, 3), "debt", "Credit card", 90, "card");
  const recent: [number, string, number, string][] = [
    [0.05, "Weekly shop", 68.4, "food"], [0.15, "Train pass", 48, "travel"], [0.3, "Cinema", 28, "fun"],
    [0.4, "Weekly shop", 74.15, "food"], [0.5, "Desk lamp", 54, "home"], [0.6, "Birthday present", 38, "gifts"],
    [0.7, "Bus fares", 19.2, "travel"], [0.75, "T-shirt", 18, "clothes"], [0.85, "Pub quiz", 34.5, "fun"],
    [1, "Scarf for Ana", 42, "gifts"], [1, "Weekly shop", 61.3, "food"],
  ];
  for (const [at, name, pounds, ref] of recent) add(addDays(start, Math.round(len * at)), "spend", name, pounds, ref);

  const bill = (id: string, name: string, pounds: number, inDays: number) => {
    const d = addDays(today, inDays);
    return { id, name, amount: pounds * 100, next: d, repeat: "monthly" as const, day: dayOf(d) };
  };
  const bank = 129400;
  return {
    v: 1,
    opening: bank - ledger.reduce((t, e) => t + signed(e), 0),
    pay: { amount: 260000, next, start, every: "monthly", day },
    budgets: [
      { id: "food", name: "Food", limit: 42000, color: 0 },
      { id: "fun", name: "Fun", limit: 15000, color: 1 },
      { id: "travel", name: "Transport", limit: 14000, color: 2 },
      { id: "home", name: "Home", limit: 19000, color: 3 },
      { id: "gifts", name: "Gifts", limit: 9000, color: 4 },
      { id: "clothes", name: "Clothes", limit: 12000, color: 5 },
    ],
    shifts: [],
    bills: [
      bill("phone", "Phone", 18, 1), bill("music", "Music", 11, 2), bill("power", "Electricity", 64, 3),
      bill("net", "Internet", 32, 6), bill("gym", "Gym", 28, 9), bill("ins", "Insurance", 75, 12), bill("rent", "Rent", 850, 18),
    ],
    goals: [
      { id: "trip", name: "Lisbon trip", target: 90000, before: 24000, perPay: 6000 },
      { id: "laptop", name: "New laptop", target: 140000, before: 42000, perPay: 7000 },
      { id: "rain", name: "Rainy day", target: 60000, before: 11000, perPay: 4500 },
    ],
    debts: [
      { id: "card", name: "Credit card", original: 200000, before: 178000, apr: 19.9, perPay: 9000 },
      { id: "car", name: "Car loan", original: 800000, before: 360000, apr: 6, perPay: 13000 },
      { id: "sofa", name: "Sofa", original: 80000, before: 44000, apr: 0, perPay: 4000 },
    ],
    ledger: ledger.sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export const defaultPayday = (today: string) => {
  const end = addMonths(today.slice(0, 7) + "-01", 0, 28);
  return end > today ? end : addMonths(end, 1, 28);
};
