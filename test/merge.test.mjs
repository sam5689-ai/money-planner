import test from 'node:test';import a from 'node:assert/strict';import {registerHooks} from 'node:module';
// The app's imports leave out ".ts"; the bundler adds it, so do the same here.
registerHooks({resolve:(s,c,n)=>n(s.startsWith('./')&&!/\.\w+$/.test(s)?s+'.ts':s,c)});
const M=await import('../src/model.ts');const {merge}=await import('../src/merge.ts');
const T='2026-12-23';const bill=(id,amount,next,x={})=>({id,name:id,amount,next,repeat:'monthly',day:M.dayOf(next),...x});
const base={...M.newPlan({bank:0,pay:1,payday:'2027-01-05',every:'monthly',budgets:[{name:'Food',limit:42000},{name:'Fun',limit:100}]}),accounts:[{id:'m',name:'Main',opening:100000},{id:'j',name:'Joint',opening:5000}],
 incomes:[bill('cb',2000,'2026-12-22',{repeat:'weekly',auto:true})],bills:[bill('rent',30000,'2026-12-28'),bill('gas',5000,'2026-12-29')]};
const spend=(s,name,amount)=>M.addEntry(s,{date:T,kind:'spend',name,amount});
test('both sets of changes are kept',()=>{const mine={...spend(base,'mine',100),bills:base.bills.map(b=>b.id==='gas'?{...b,amount:6000}:b)};
 const theirs={...M.saveAccount(spend(base,'theirs',200),{id:'w',name:'New'},700,T),bills:base.bills.map(b=>b.id==='gas'?{...b,note:'n'}:b).filter(b=>b.id!=='rent')};
 const r=merge(base,mine,theirs);a.deepEqual(r.ledger.map(e=>e.name).sort(),['mine','theirs']);a.equal(r.accounts.length,3);a.equal(r.bills.length,1);a.equal(r.bills[0].amount,6000);a.equal(r.bills[0].note,'n');a.equal(M.bankOf(r),105700-300);
 a.deepEqual(merge(base,base,theirs),theirs);a.equal(JSON.stringify(merge(base,mine,base)),JSON.stringify(mine))});
test('deleting',()=>{const s=spend(base,'x',1);const gone=M.removeEntry(s,s.ledger[0].id);a.equal(merge(s,gone,spend(s,'y',2)).ledger.length,1);a.equal(merge(s,spend(s,'y',2),gone).ledger.length,1);
 // deleted by one, changed by the other: kept
 const edited={...s,ledger:[{...s.ledger[0],date:'2026-12-20'}]};a.equal(merge(s,gone,edited).ledger.length,1);a.equal(merge(s,edited,gone).ledger.length,1);
 // the last of a list
 const none={...base};delete none.incomes;a.equal(merge(base,none,spend(base,'y',2)).incomes,undefined)});
test('the same payment ticked twice counts once',()=>{const r=merge(base,M.payBill(base,'rent',T),M.payBill(base,'rent',T));a.equal(r.ledger.length,1);a.equal(r.bills[0].next,'2027-01-28');a.equal(M.bankOf(r),75000);
 const b=merge(base,M.payBill(base,'rent',T),M.payBill(base,'gas',T));a.equal(b.ledger.length,2);a.deepEqual(b.bills.map(x=>x.next),['2027-01-28','2027-01-29'])});
test('automatic income',()=>{const u=M.upToDate(base,T);a.equal(u.ledger.length,1);a.equal(merge(base,spend(u,'a',1),spend(u,'b',1)).ledger.length,3);
 // one says it never came, while the other's copy adds it
 const no=M.removeEntry(u,u.ledger[0].id);for(const r of [merge(base,no,spend(u,'b',1)),merge(base,spend(u,'b',1),no)])a.deepEqual(M.upToDate(r,T).ledger.map(e=>e.name),['b'])});
test('shifts, and too much to fit',()=>{const f=base.budgets[0].id,g=base.budgets[1].id;const s=M.moveBudget(base,f,g,100,T);const r=merge(s,M.moveBudget(s,f,g,100,T),M.moveBudget(s,g,f,50,T));a.equal(r.shifts.length,3);a.equal(merge(s,{...s,shifts:[]},M.moveBudget(s,g,f,50,T)).shifts.length,1);
 const more=(p,n)=>({...base,budgets:[...base.budgets,...Array.from({length:n},(_,i)=>({id:p+i,name:p,limit:1,color:3}))]});a.equal(merge(base,more('a',4),more('b',4)),null)});
