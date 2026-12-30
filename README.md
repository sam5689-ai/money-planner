# Money Planner

A budgeting app that works out what's safe to spend each day after bills, savings goals and debt payments.

- One payday, or several incomes on different dates
- Regular income that adds itself on the day, or asks first
- One bank balance, or several accounts, with a warning when one will run short
- Accounts kept separate, with their own income and bills, and regular transfers between accounts
- Weekly or monthly budgets; weekly ones scale to the length of the month
- Bills, goals and debts, with dates to tick off as money moves
- Receipts and bank screenshots read by Claude, checked by you before they're added
- What you buy, from the items on receipts, by group and by thing
- Spending by budget or by shop, for this period or since the start
- What the month leaves over or falls short by, always at the top
- Questions about the plan answered by Claude, from sums the app has done
- Reports, light and dark mode, phone and desktop

## Working on it

```sh
npm install
npm run dev        # build, then serve on http://localhost:8000
npm run check      # types
npm test           # the money sums
npm run build && npm run test:app   # the whole app, in a browser
```

The browser test needs Chromium: run `npx playwright install chromium`, or set `CHROMIUM` to the path of one you have.

## How it fits together

| File | What it does |
| --- | --- |
| `src/model.ts` | All the sums and dates. No screen code. Money is in whole pence. |
| `src/store.ts` | Saving, syncing between devices and undo |
| `src/merge.ts` | Puts two people's changes to the shared plan together |
| `src/scan.ts`, `src/receipts.tsx` | Asking Claude to read pictures, and the screen to check them |
| `src/month.tsx` | The month's figure at the top, and how it adds up |
| `src/brief.ts`, `src/chat.tsx` | What Claude is told about the plan, and the screen to ask |
| `src/views.tsx` | The eight pages |
| `src/forms.ts`, `src/ui.tsx`, `src/charts.tsx` | Forms, shared parts and charts |
| `src/sample.ts` | The made-up example plan |

`npm run build` writes three files to `site/`: `index.html`, `planner.css` and `app.js`. The app runs as a claude.ai artifact and keeps plans in that artifact's private database. The owner and the people they make Editors share one plan, `shared/plan`; the artifact's rules (`{path: "shared", read: "admin", write: "admin"}`) close it to everyone else, who each get a private plan of their own. Reading receipts needs `sample: {images: true}`, and keeping their photos needs `assets`. Updating this repository doesn't update the artifact by itself.

No one's real figures belong in this repository.
