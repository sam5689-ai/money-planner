// Two people on one plan, in a browser. Run `npm run build` first.
import {ctx,db,finish,out,U,wait} from './browser.mjs';
const day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);
const plan={v:1,opening:100000,pay:{amount:300000,start:day(-20),next:day(10),every:'monthly',day:+day(10).slice(8)},budgets:[],shifts:[],bills:[{id:'r',name:'Rent',amount:20000,next:day(2),repeat:'monthly',day:+day(2).slice(8)}],goals:[],debts:[],ledger:[]};
db.store={rev:7,save:'seed',json:JSON.stringify(plan)};const original=JSON.stringify(db.store);
const names=()=>JSON.parse(db.shared.json).ledger.map(e=>e.name).sort().join();
const add=async(p,t)=>{const q=p.getByLabel('Add spending');await q.fill(t);await q.press('Enter')};
// a guest and an early Editor
const g=await ctx({},true,{id:'guest'});await g.goto(U);out('guest gets their own start',await g.getByText('make you an Editor').waitFor().then(()=>true));
const w=await ctx({},true,{id:'wife',editor:true});w.setDefaultTimeout(6000);await w.goto(U);out('Editor waits for the plan',await w.getByText("isn't ready yet").waitFor().then(()=>true));
const p=await ctx({},true,{id:'u1',owner:true});p.setDefaultTimeout(6000);await p.goto(U);await p.getByText('This is now your shared plan').waitFor();
out('copied across',db.shared.json===JSON.parse(original).json);out('says it is shared',await p.getByText(', shared plan').count()===1);
out('opens for the Editor by itself',await w.getByText(', shared plan').waitFor().then(()=>true));
await add(p,'apples 1');await wait(1500);await add(w,'bread 2');await wait(1800);out('both see both',names()==='Apples,Bread'&&await p.getByText('Bread').count()>0&&await w.getByText('Apples').count()>0);
await Promise.all([add(p,'cheese 3'),add(w,'dates 4')]);await wait(4500);out('at the same moment: both kept',names()==='Apples,Bread,Cheese,Dates'&&await p.getByText('Dates').count()>0&&await w.getByText('Cheese').count()>0);
await Promise.all([p,w].map(x=>x.getByRole('button',{name:'Mark Rent paid'}).first().click()));await wait(4500);out('ticked by both: paid once',JSON.parse(db.shared.json).ledger.filter(e=>e.kind==='bill').length===1&&await p.getByText('£790').count()>0&&await w.getByText('£790').count()>0);
out('no question asked',await p.getByText('another device').count()+await w.getByText('another device').count()===0);
// offline, then back
db.down=true;await add(w,'eggs 5');await wait(1000);db.down=false;await add(p,'figs 6');await wait(1500);await w.reload();await wait(2500);out('offline changes join in',names()==='Apples,Bread,Cheese,Dates,Eggs,Figs,Rent');
await p.reload();await p.getByText(', shared plan').waitFor();out('private plan never touched',JSON.stringify(db.store)===original&&db.private.length===0);
out('guest still sees nothing',await g.getByText('Apples').count()===0);
db.shared=null;await w.reload();out('access lost: says so, no blank start',await w.getByText("can't open the shared plan").waitFor().then(()=>true));
await finish();
