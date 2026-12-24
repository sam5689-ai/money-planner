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
test('accounts',()=>{let s={...base(),opening:0,needsBank:true,incomes:[{...inc('pay',50000,'2026-12-30'),account:'m'}],bills:[{...inc('rent',30000,'2026-12-28'),account:'j'},inc('phone',2000,'2026-12-27')],debts:[{id:'d',name:'D',original:9000,before:9000,apr:0,perPay:1000,next:'2026-12-26',day:26,account:'j'}],goals:[{id:'g',name:'G',target:9000,before:0,perPay:500,account:'j'}]};
 s=M.addEntry(s,{date:T,kind:'spend',name:'before accounts',amount:700});a.equal(s.ledger[0].account,undefined);
 s=M.saveAccount(s,{id:'m',name:'Main'},40000,T);a.equal(M.bankOf(s),40000);a.equal(s.needsBank,undefined);s=M.saveAccount(s,{id:'j',name:'Joint'},10000,T);
 const bal=x=>Object.fromEntries(M.derive(x,T).accounts.map(v=>[v.id,v.balance]));a.deepEqual(bal(s),{m:40000,j:10000});
 let d=M.derive(s,T);const j=d.accounts[1];a.equal(j.low,-21000);a.equal(j.short,'2026-12-28');a.equal(d.accounts[0].short,null);a.equal(d.accounts[0].low,38000);
 const fix=M.topUp(d,j);a.equal(fix.from.id,'m');a.equal(fix.amount,21000);
 // moving money changes the accounts, not the total
 const t=M.transfer(s,'m','j',21000,T);a.deepEqual(bal(t),{m:19000,j:31000});a.equal(M.derive(t,T).bank,50000);a.equal(M.derive(t,T).safe,d.safe);a.equal(M.derive(t,T).accounts[1].short,null);a.deepEqual(bal(M.removeEntry(t,t.ledger.at(-1).id)),bal(s));a.equal(M.transfer(s,'m','m',5,T),s);
 // each kind of payment uses its own account, or the first
 let p=M.payBill(M.payBill(s,'rent',T),'phone',T);a.deepEqual(bal(p),{m:38000,j:-20000});p=M.receiveIncome(M.payDebt(p,'d',T),'pay',50000,T);a.deepEqual(bal(p),{m:88000,j:-21000});p=M.setAside(p,'goal',[{id:'g',name:'G',amount:500}],T);a.equal(bal(p).j,-21500);
 a.equal(M.derive(p,T).bank,M.bankSeries(p,T,T,T)[0].balance);a.ok(M.isPlannerState(JSON.parse(JSON.stringify(p))));
 const auto={...s,incomes:[{...s.incomes[0],auto:true,account:'j'}]};a.equal(M.derive(auto,'2026-12-30').accounts[1].balance,60000);
 // correcting, renaming and removing
 const c=M.saveAccount(s,{id:'j',name:'Ours'},12000,T);a.equal(bal(c).j,12000);a.equal(c.accounts[1].name,'Ours');a.equal(M.derive(c,T).bank,52000);a.equal(M.saveAccount(s,{id:'j',name:'Joint'},10000,T).ledger.length,1);
 let r=M.removeAccount(t,'j');a.equal(M.bankOf(r),19000);a.equal(M.derive(r,T).accounts[0].items.length,4);r=M.removeAccount(r,'m');a.equal(r.accounts,undefined);a.equal(M.bankOf(r),19000);a.equal(M.derive(M.setBank(r,100,T),T).bank,100);
 // a plan with one payday
 const g=M.getPaid(M.saveAccount({...base(),pay:{...base().pay,account:'z'}},{id:'z',name:'Z'},100,T),300000,T);a.equal(bal(g).z,300100);
 a.ok(!M.isPlannerState({...s,accounts:[{id:'m',name:'M',opening:1.5}]}))});
test('separate account',()=>{const at=(id,amount,next,account)=>({...inc(id,amount,next),account});
 let s={...base(),ledger:[],incomes:[at('pay',50000,'2026-12-30','m'),at('rentin',40000,'2027-01-02','o')],bills:[at('rent',30000,'2026-12-28','m'),at('flat',60000,'2026-12-29','o')],goals:[],debts:[],accounts:[{id:'m',name:'Main',opening:100000},{id:'o',name:'Overseas',opening:5000,separate:true}]};
 const v=(x,t=T)=>{const d=M.derive(x,t);return{bank:d.bank,safe:d.safe,m:d.accounts[0],o:d.accounts[1],d}};
 let r=v(s);a.equal(r.bank,100000);a.equal(r.safe,70000);a.equal(r.d.billsDue,30000);a.equal(r.d.incomeDue,50000);a.equal(r.o.low,-55000);a.equal(r.o.short,'2026-12-29');a.deepEqual(r.o.usual,{income:40000,sent:0,out:60000});a.equal(M.topUp(r.d,r.o).from.id,'m');
 a.equal(M.upToDate(s,T).pay.amount,50000);
 // a regular transfer goes out here and comes in there
 s={...s,transfers:[{...at('t',20000,'2026-12-26','m'),to:'o'}]};r=v(s);a.equal(r.safe,50000);a.equal(r.d.billsDue,50000);a.equal(r.o.low,-35000);a.equal(r.o.usual.sent,20000);a.equal(M.bankSeries(s,T,'2026-12-27',T).at(-1).balance,80000);
 const sent=M.sendTransfer(s,'t','2026-12-26');a.equal(sent.transfers[0].next,'2027-01-26');r=v(sent,'2026-12-26');a.equal(r.bank,80000);a.equal(r.o.balance,25000);a.equal(r.safe,50000);a.equal(M.removeEntry(sent,sent.ledger[0].id).transfers[0].next,'2026-12-26');
 a.equal(M.monthRows(sent,'2026-12-26')[0].bills,20000);
 const auto={...s,transfers:[{...s.transfers[0],auto:true}]};const u=M.upToDate(auto,'2027-01-27');a.equal(u.ledger.length,2);a.equal(M.upToDate(u,'2027-01-27'),u);a.ok(M.isPlannerState(JSON.parse(JSON.stringify(u))));
 // living over there changes nothing here
 const paid=M.payBill(M.receiveIncome(M.addEntry(s,{date:T,kind:'spend',name:'x',amount:900,ref:s.budgets[0].id,account:'o'}),'rentin',40000,T),'flat',T);r=v(paid);a.equal(r.bank,100000);a.equal(r.safe,50000);a.equal(r.d.spent,0);a.equal(r.d.budgets[0].spent,0);a.equal(r.o.balance,-15900);a.equal(M.monthRows(paid,T)[0].income,0);
 // and back
 const back=M.transfer(s,'o','m',1000,T);a.equal(v(back).bank,101000);a.equal(M.monthRows(back,T)[0].income,1000);a.equal(M.bankSeries(back,'2026-12-22',T,T)[0].balance,100000);
 // between two everyday accounts, nothing changes overall
 const two={...s,accounts:s.accounts.map(x=>({...x,separate:false}))};a.equal(v(two).bank,105000);a.equal(v(two).d.agenda.some(i=>i.kind==='move'),false);a.equal(v(two).o.in,60000);
 // the last everyday account can't be left with none
 const only=M.removeAccount(s,'m');a.equal(only.transfers,undefined);a.equal(M.bankOf(only),5000)});
