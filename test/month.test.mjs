import test from 'node:test';import a from 'node:assert/strict';import * as M from '../src/model.ts';
const T='2026-12-24';const b=(id,amount,next,repeat='monthly',x={})=>({id,name:id,amount,next,repeat,day:M.dayOf(next),...x});
const base={...M.newPlan({bank:0,pay:1,payday:'2027-01-05',every:'monthly',budgets:[]}),incomes:[b('job',200000,'2026-12-31'),b('cb',2000,'2026-12-29','weekly',{auto:true})],bills:[b('rent',90000,'2027-01-03'),b('gas',5000,'2026-12-28'),b('mot',4000,'2026-12-30','once'),b('car',70000,'2027-03-01','yearly')]};
const m=(s,t=T)=>M.monthBalance(s,t);
test('a plan started late in the month still counts all of it',()=>{const r=m(base);a.equal(r.in,200000+5*2000);a.equal(r.bill,99000);a.equal(r.left,111000);a.deepEqual(r.lines.filter(l=>l.assumed).map(l=>l.date),['2026-12-01','2026-12-03','2026-12-08','2026-12-15','2026-12-22'])});
test('ticking things off changes nothing',()=>{let s=M.payBill(base,'gas',T);a.equal(m(s).left,111000);s=M.payBill(s,'mot',T);a.equal(m(s).left,111000);a.equal(m(base,'2026-12-30').left,111000);
 // paid early or late, it belongs to the month it was due
 s=M.payBill(base,'rent',T);a.equal(m(s).bill,99000);a.equal(m(s,'2027-01-10').bill,95000);
 // its date is changed after paying
 s=M.payBill(base,'gas',T);a.equal(m({...s,bills:s.bills.map(x=>x.id==='gas'?{...x,next:'2027-01-30',day:30}:x)}).bill,99000)});
test('extra money in counts, spending does not',()=>{let s=M.addEntry(base,{date:T,kind:'income',name:'Bonus',amount:500});s=M.addEntry(s,{date:T,kind:'spend',name:'x',amount:900});a.equal(m(s).left,111500)});
test('money that never came is not counted once there is a record',()=>{const s=M.upToDate(base,'2027-01-06');const gone=M.removeEntry(s,s.ledger.find(e=>e.due==='2027-01-05').id);a.equal(m(gone,'2027-01-06').in,m(s,'2027-01-06').in-2000)});
test('separate accounts stay out, what is sent to them counts',()=>{const s={...base,accounts:[{id:'m',name:'Main',opening:0},{id:'z',name:'Away',opening:0,separate:true}],bills:[...base.bills,b('far',7000,'2026-12-26','monthly',{account:'z'})],transfers:[b('t',3000,'2026-12-27','monthly',{account:'m',to:'z'})]};const r=m(s);a.equal(r.bill,99000);a.equal(r.sent,3000);a.equal(r.left,108000)});
test('debts, one payday, and a shortfall',()=>{const d={id:'d',name:'d',original:50000,before:50000,perPay:6000,apr:0};a.equal(m({...base,debts:[{...d,next:'2027-01-10',day:10},{...d,id:'e'}]}).debt,12000);
 const one={...M.newPlan({bank:0,pay:80000,payday:'2027-01-05',every:'monthly',budgets:[]}),bills:base.bills};const r=m(one);a.equal(r.in,80000);a.equal(r.left,-19000);a.equal(m(M.getPaid(one,80000,'2027-01-05'),'2027-01-06').in,80000)});
test('typed in by hand counts once',()=>{const s=M.addEntry(base,{date:'2026-12-09',kind:'income',name:'Benefit',amount:2000});a.equal(m(s).in,m(base).in);
 const one={...M.newPlan({bank:0,pay:80000,payday:'2027-01-05',every:'monthly',budgets:[]})};a.equal(m(M.addEntry(one,{date:'2026-12-05',kind:'income',name:'Pay',amount:80000})).in,80000)});
test('the example adds up',async()=>{const {registerHooks}=await import('node:module');registerHooks({resolve:(s,c,n)=>n(s.startsWith('./')&&!/\.\w+$/.test(s)?s+'.ts':s,c)});const {samplePlan}=await import('../src/sample.ts');for(const t of [T,'2026-12-02','2026-12-15'])a.equal(m(samplePlan(t),t).in,260000,t)});
