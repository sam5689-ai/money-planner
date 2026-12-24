import test from 'node:test';import a from 'node:assert/strict';import {registerHooks} from 'node:module';
registerHooks({resolve:(s,c,n)=>n(s.startsWith('./')&&!/\.\w+$/.test(s)?s+'.ts':s,c)});
const M=await import('../src/model.ts');const {readAnswer,flagRepeats,addFound,slices,question}=await import('../src/scan.ts');
const T='2026-12-23';const s={...M.newPlan({bank:100000,pay:1,payday:'2027-01-05',every:'monthly',budgets:[{name:'Food',limit:42000},{name:'Fun',limit:100}]}),bills:[{id:'g',name:'Gym',amount:2500,next:'2026-12-24',repeat:'monthly',day:24}]};
const [food,fun]=s.budgets.map(b=>b.id);const item=x=>({name:'Shop',date:'2026-12-20',total:12.5,currency:'GBP',budget:'Food',...x});const read=(...i)=>readAnswer({type:'list',items:i.map(item)},s,T).items;
test('a good answer',()=>{const r=readAnswer({type:'receipt',items:[item({total:19.99})]},s,T);a.equal(r.receipt,true);const [f]=r.items;a.equal(f.amount,1999);a.equal(f.ref,food);a.equal(f.on,true);a.equal(f.note,undefined)});
test('answers that need a look',()=>{for(const bad of [null,'x',{},{items:'x'}])a.equal(readAnswer(bad,s,T),null);
 for(const total of [null,-5,0,'12',NaN,1e9]){const [f]=read({total});a.equal(f.amount,null);a.match(f.note,/amount/)}
 for(const date of [null,'2027-01-01','2026-02-31','20/12/2026',5]){const [f]=read({date});a.equal(f.date,T);a.match(f.note,/No date/)}
 const [f]=read({currency:'usd',total:120});a.equal(f.amount,null);a.match(f.note,/120\.00 USD/);
 const [n]=read({name:'  a\n b '.repeat(60),budget:'Nope'});a.ok(n.name.length<=80);a.equal(readAnswer({type:'list',items:[null,3,item()]},s,T).items.length,1)});
test('the budget picked last time wins',()=>{const past=M.addEntry(s,{date:T,kind:'spend',name:'shop',amount:1,ref:fun});a.equal(readAnswer({items:[item()]},past,T).items[0].ref,fun)});
test('repeats',()=>{const had=M.addEntry(s,{date:'2026-12-22',kind:'spend',name:'Weekly shop',amount:1250});a.equal(flagRepeats(read({}),had)[0].on,false);a.equal(flagRepeats(read({date:'2026-12-10'}),had)[0].on,true);
 const [b]=flagRepeats(read({name:'Gym',total:25,date:'2026-12-23'}),s);a.equal(b.on,false);a.match(b.note,/Gym bill/);a.deepEqual(flagRepeats(read({},{}),s).map(f=>f.on),[true,false]);a.equal(flagRepeats(read({}),s,read({}))[0].on,false)});
test('adding, and what it does to the balance',()=>{const items=read({},{total:7.5,name:'B'});const r=addFound(s,items,undefined,false);a.equal(M.bankOf(r),98000);a.equal(M.bankOf(addFound(s,items,undefined,true)),100000);a.ok(M.isPlannerState(addFound(s,[{...items[0],photo:'abc123'}],undefined,true)));
 const acc={...s,accounts:[{id:'m',name:'M',opening:5000},{id:'z',name:'Z',opening:900,separate:true}]};a.equal(M.bankOf(addFound(acc,items,'m',true)),5000);a.equal(M.bankOf(addFound(acc,items,'m',false)),3000);const away=addFound(acc,items,'z',false);a.equal(M.bankOf(away),5000);a.equal(away.ledger[0].ref,undefined);
 a.equal(M.isPlannerState({...r,ledger:[{...r.ledger[0],photo:'../x'}]}),false)});
test('cutting long pictures',()=>{a.equal(slices(1000,1400,5).length,1);const p=slices(1000,6000,5);a.equal(p.length,4);a.equal(p[0].top,0);a.equal(p.at(-1).top+p.at(-1).height,6000);p.slice(1).forEach((x,i)=>a.ok(x.top<p[i].top+p[i].height));a.equal(slices(100,9000,2).length,2);a.match(question(s,T,3),/3 images/)});
