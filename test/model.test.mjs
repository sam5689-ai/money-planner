import test from 'node:test';import a from 'node:assert/strict';
const R='../src/';
const M=await import(R+'model.ts');
const T='2026-12-23';
const base=()=>M.newPlan({bank:129400,pay:300000,payday:'2027-01-05',every:'monthly',budgets:[{name:'Food',limit:42000},{name:'Gifts',limit:10000}]});
test('dates',()=>{a.equal(M.addMonths('2027-01-31',1),'2027-02-28');a.equal(M.step('2027-02-28','monthly',31),'2027-03-31');a.equal(M.step('2027-03-31','monthly',31,-1),'2027-02-28');a.equal(M.diffDays('2027-03-27','2027-03-30'),3);a.equal(base().pay.start,'2026-12-05')});
test('pence',()=>{for(const [t,v] of [['4.5',450],['£1,234.50',123450],['1.234',null],['abc',null],['',null],['.5',50],['1.',100]])a.equal(M.toPence(t),v,t);a.equal(M.gbp(-450),'−£4.50');a.equal(M.gbp(129400),'£1,294')});
test('quick',()=>{const q=M.parseQuick;a.deepEqual(q('coffee 4.50'),{name:'Coffee',amount:450,income:false});a.deepEqual(q('£12 lunch'),{name:'Lunch',amount:1200,income:false});a.equal(q('+50 birthday').income,true);a.equal(q('birthday +50').income,true);a.equal(q('coffee'),null);a.equal(q('coffee 0'),null);a.equal(q('7up 1.20').amount,120);a.equal(q('2 tickets 1,250').amount,125000);a.equal(q('coffee £4.50').amount,450);a.equal(q('coffee 4.505'),null);a.equal(q('+ 50 refund').income,true)});
test('safe to spend',()=>{let s=base();s={...s,bills:[{id:'b',name:'Phone',amount:2800,next:'2026-12-24',repeat:'monthly',day:24},{id:'w',name:'Clean',amount:1000,next:'2026-12-25',repeat:'weekly',day:25},{id:'r',name:'Rent',amount:98000,next:'2027-01-05',repeat:'monthly',day:5}],goals:[{id:'g',name:'G',target:50000,before:45000,perPay:20000}],debts:[{id:'d',name:'D',original:80000,before:24000,apr:0,perPay:4000}]};
 let d=M.derive(s,T);a.equal(d.billsDue,2800+2000);a.equal(d.goalsDue,5000);a.equal(d.debtsDue,4000);a.equal(d.safe,129400-4800-9000);
 // setting aside and paying never changes safe
 s=M.payBill(s,'b',T);a.equal(s.bills[0].next,'2027-01-24');s=M.setAside(s,'goal',[{id:'g',name:'G',amount:5000}],T);s=M.setAside(s,'debt',[{id:'d',name:'D',amount:4000}],T);
 const e=M.derive(s,T);a.equal(e.safe,d.safe);a.equal(e.bank,129400-2800-9000);a.equal(e.goals[0].left,0);a.equal(e.debts[0].owed,20000);a.equal(e.debts[0].finish.paydays,5);
 const id=s.ledger.find(x=>x.kind==='bill').id;s=M.removeEntry(s,id);a.equal(s.bills[0].next,'2026-12-24');a.equal(M.derive(s,T).safe,d.safe)});
test('payday',()=>{const s=base();const p=M.getPaid(s,300000,'2027-01-08');a.equal(p.pay.start,'2027-01-05');a.equal(p.pay.next,'2027-02-05');a.equal(M.derive(p,'2027-01-08').bank,429400);const u=M.removeEntry(p,p.ledger[0].id);a.deepEqual(u.pay,s.pay);const e=M.getPaid(s,1,'2027-01-02');a.equal(e.pay.start,'2027-01-02');a.equal(e.pay.next,'2027-02-05')});
test('debt',()=>{const z=M.simulateDebt(120000,0,12,10000,'monthly');a.equal(z.balances[1],111200);a.ok(z.interest>0);a.equal(M.simulateDebt(100000,0,24,1000,'monthly').paydays,null);a.equal(M.simulateDebt(100000,0,0,0,'monthly').paydays,null);a.equal(M.simulateDebt(5,5,10,0,'weekly').paydays,0)});
test('move + series + sample',async()=>{let s=base();const [f,g]=s.budgets;s=M.moveBudget(s,f.id,g.id,5000,T);let d=M.derive(s,T);a.equal(d.budgets[0].limitNow,37000);a.equal(d.budgetTotal,52000);a.equal(M.derive(M.getPaid(s,1,'2027-01-05'),'2027-01-05').budgets[0].limitNow,42000);
 s=M.addEntry(s,{date:'2026-12-20',kind:'spend',name:'x',amount:1000});const q=M.bankSeries(s,'2026-12-05','2027-01-05',T);a.equal(q[0].balance,129400);a.equal(q.find(p=>p.date===T).balance,128400);a.equal(q.at(-1).balance,428400);
 s=M.setBank(s,5000,T);a.equal(M.derive(s,T).bank,5000);a.ok(M.isPlannerState(JSON.parse(JSON.stringify(s))));a.ok(!M.isPlannerState({...s,opening:1.5}));a.ok(!M.isPlannerState({...s,pay:{...s.pay,next:'2027-02-31'}}))});
const inc=(id,amount,next)=>({id,name:id,amount,next,repeat:'monthly',day:M.dayOf(next)});
test('several incomes',()=>{let s={...base(),opening:10000,incomes:[inc('a',50000,'2026-12-29'),inc('b',30000,'2027-01-10')],bills:[inc('rent',55000,'2027-01-02')],debts:[{id:'d',name:'D',original:90000,before:90000,apr:0,perPay:10000,next:'2027-01-05',day:5}]};
 let d=M.derive(s,T);a.equal(d.start,'2026-12-01');a.equal(d.safe,-5000);a.equal(d.lowDate,'2027-01-05');a.equal(d.perDay,0);
 d=M.derive({...s,opening:31000},T);a.equal(d.safe,16000);a.equal(d.lowDate,'2027-01-05');a.equal(d.perDay,Math.floor(16000/18/100)*100);
 // spending perDay every day never goes below zero
 const ser=M.bankSeries({...s,opening:31000},T,'2027-01-22',T);ser.forEach((p,i)=>a.ok(p.balance-d.perDay*(i+1)>=0));a.equal(Math.min(...ser.map(p=>p.balance)),16000);
 let g=M.receiveIncome(s,'a',48000,'2026-12-29');a.equal(g.incomes[0].next,'2027-01-29');a.equal(M.removeEntry(g,g.ledger[0].id).incomes[0].next,'2026-12-29');
 let p=M.payDebt(s,'d','2027-01-05');a.equal(p.debts[0].next,'2027-02-05');a.equal(M.derive(p,'2027-01-05').debts[0].owed,80000);a.equal(M.removeEntry(p,p.ledger[0].id).debts[0].next,'2027-01-05');
 // late income isn't counted
 a.equal(M.derive({...s,opening:31000},'2026-12-30').incomeWaiting.length,1);a.equal(M.derive({...s,opening:31000},'2026-12-30').safe,31000-55000-10000);
 const b=M.setBank({...s,opening:0,needsBank:true},12345,T);a.equal(b.ledger.length,0);a.equal(b.needsBank,undefined);a.equal(M.derive(b,T).bank,12345)});
test('weekly budgets',()=>{a.equal(M.weekStart('2026-12-23'),'2026-12-20');a.equal(M.weekStart('2026-12-20'),'2026-12-20');
 let s={...base(),incomes:[inc('a',1,'2026-12-29')],budgets:[{id:'g',name:'G',limit:40000,color:0,weekly:true},{id:'p',name:'P',limit:10000,color:1}]};
 const lim=t=>M.derive(s,t).budgets[0].limitNow;a.equal(lim('2027-02-10'),160000);a.equal(lim('2027-01-10'),177143);a.equal(lim('2027-04-10'),171429);
 for(const [date,amount] of [['2026-12-19',5000],['2026-12-20',7000],['2026-12-23',3000]])s=M.addEntry(s,{date,kind:'spend',name:'x',amount,ref:'g'});
 let b=M.derive(s,T).budgets[0];a.equal(b.week.spent,10000);a.equal(b.week.left,30000);a.equal(b.spent,15000);a.equal(b.week.end,'2026-12-26');
 s=M.moveBudget(M.rollMonth(s,T),"g","p",2000,T);a.equal(M.derive(s,T).budgets[0].week.left,28000);a.equal(M.derive(s,'2026-12-27').budgets[0].week.left,40000)});
test('automatic income',()=>{const w={...inc('cb',2500,'2026-12-22'),repeat:'weekly',auto:true};const s={...base(),opening:10000,incomes:[w,inc('a',50000,'2027-01-10')]};
 a.equal(M.upToDate(s,'2026-12-21').ledger.length,0);
 // three weeks away: each payment lands on its own date, and doing it again changes nothing
 const u=M.upToDate(s,'2027-01-06');a.deepEqual(u.ledger.map(e=>e.date),['2026-12-22','2026-12-29','2027-01-05']);a.equal(u.incomes[0].next,'2027-01-12');a.equal(M.upToDate(u,'2027-01-06'),u);a.deepEqual(M.upToDate(s,'2027-01-06'),u);
 a.equal(M.derive(s,'2027-01-06').bank,17500);a.equal(M.derive(s,'2027-01-06').incomeWaiting.length,0);a.ok(M.isPlannerState(JSON.parse(JSON.stringify(u))));
 // one that never came stays gone, and the next still arrives
 const r=M.removeEntry(u,u.ledger[2].id);a.equal(M.upToDate(r,'2027-01-06').ledger.length,2);a.equal(M.upToDate(r,'2027-01-12').ledger.at(-1).date,'2027-01-12');
 // ticked early, then unticked: due again
 const early=M.receiveIncome(u,'cb',2500,'2027-01-06');a.equal(M.upToDate(early,'2027-01-12').ledger.length,4);a.equal(M.removeEntry(early,early.ledger.at(-1).id).incomes[0].next,'2027-01-12');
 // the same payment is never added twice, even if its date is put back
 a.equal(M.upToDate({...u,incomes:[w]},'2027-01-06').ledger.length,3);
 for(const x of [{unsure:true},{next:'2020-01-01'},{auto:undefined},{done:true}])a.equal(M.upToDate({...s,incomes:[{...w,...x}]},'2027-01-06').ledger.length,0);
 a.equal(M.upToDate({...s,incomes:[{...w,repeat:'once'}]},'2027-01-06').ledger.length,1);a.ok(!M.isPlannerState({...s,incomes:[{...w,auto:'yes'}]}))});
