// The whole app in a browser. Run `npm run build` first.
import {ctx,db,finish,out,U,wait} from './browser.mjs';
const V=['overview','accounts','spending','budgets','bills','goals','debts','reports'];
db.store=null;
const p=await ctx();p.setDefaultTimeout(5000);await p.goto(U);
await p.getByText('Start my plan').click();out('setup validates',await p.getByText('Enter an amount, like 24.50').count()===2);
await p.getByLabel('In the bank now').fill('1,294');await p.getByLabel('Your usual pay').fill('3000');await p.getByLabel('Food').fill('400');await p.getByLabel('Transport').fill('100');
await p.reload();out('setup draft kept',await p.getByLabel('Food').inputValue()==='400');
await p.getByText('Start my plan').click();await p.getByText('Safe to spend').waitFor();
const q=p.getByLabel('Add spending');await q.fill('coffee 4.50');await q.press('Enter');out('quick add',await p.getByText('Coffee £4.50 added to Food').count()===1);
out('bank',await p.getByText('£1,289.50').count()>0);
await p.getByRole('button',{name:'Undo'}).click();out('undo',await p.getByText('£1,289.50').count()===0);
await q.fill('coffee 4.50');await q.press('Enter');await q.fill('nonsense');await q.press('Enter');out('quick error',await p.getByText('Type a name and an amount').count()===1);
await p.getByRole('button',{name:'Add a bill'}).click();await p.getByLabel('Name').fill('Phone');await p.getByLabel('Amount').fill('28');await p.getByRole('button',{name:'Add bill'}).click();
await p.getByRole('button',{name:'Mark Phone paid'}).first().click();out('bill paid',await p.getByText('£1,261.50').count()>0);
await wait(1500);out('saved',JSON.parse(db.store.json).ledger.length===2);
const p2=await ctx();await p2.goto(U);out('second device sees it',await p2.getByText('£1,261.50').first().waitFor().then(()=>true));
await p2.getByLabel('Add spending').fill('bus 2');await p2.getByLabel('Add spending').press('Enter');await wait(2000);out('live update',await p.getByText('£1,259.50').count()>0);
db.down=true;await q.fill('lunch 10');await q.press('Enter');await wait(1200);out('offline banner',await p.getByText('No connection.').count()===1);
db.down=false;await p2.getByLabel('Add spending').fill('tea 1');await p2.getByLabel('Add spending').press('Enter');await wait(1500);
await p.evaluate(()=>dispatchEvent(new Event('online')));await wait(1500);const has=n=>JSON.parse(db.store.json).ledger.some(e=>e.name===n);out('changes on two devices joined',has('Lunch')&&has('Tea'));
await p.reload();out('reload',await p.getByText('£1,248.50').first().waitFor().then(()=>true));
// nothing to compare with: asks which to keep
db.down=true;await q.fill('soup 1');await q.press('Enter');await wait(1000);await p.evaluate(()=>{for(const k of Object.keys(localStorage)){const x=JSON.parse(localStorage[k].startsWith('{')?localStorage[k]:'{}');if(x.base){delete x.base;localStorage[k]=JSON.stringify(x)}}});
db.down=false;db.store={...db.store,rev:db.store.rev+1,save:'elsewhere'};await p.reload();await p.getByText('another device').waitFor();out('conflict caught',!has('Soup'));
await p.getByRole('button',{name:'This one'}).click();await wait(1000);out('kept mine',has('Soup'));
for(const [h,btn,f] of [['goals','Add a goal',{'What for?':'Trip','How much do you need?':'500','Save each time':'50'}],['debts','Add a debt',{'Name':'Card','Still owed':'900','Interest a year':'20','Pay each time':'10'}],['budgets','Add a budget',{'Name':'Pets','Limit':'40'}]]){await p.goto(U+'#'+h);await p.getByRole('button',{name:btn}).click();for(const k in f)await p.getByLabel(k,{exact:true}).fill(f[k]);await p.locator('.mp-sheet [type=submit]').click();out('form '+h,await p.getByText(Object.values(f)[0]).count()>0)}
await p.goto(U+'#debts');out('never clears',await p.getByText("won't clear").count()>0);
for(const v of V){await p.goto(U+'#'+v);await wait(150)}
// payday arrives
await p.clock.setFixedTime(new Date(Date.now()+40*864e5));await p.reload();await p.getByRole('button',{name:'Yes, add it'}).first().click();out('payday',await p.getByText('new pay period has started').count()===1);
// big plan is compressed
await wait(1200);const s=JSON.parse(db.store.json);for(let i=0;i<9000;i++)s.ledger.unshift({id:'z'+i,date:'2025-01-01',kind:'adjust',name:'Row '+i,amount:0});db.store={...db.store,save:'other',rev:db.store.rev+5,json:JSON.stringify(s)};await wait(1000);await p.goto(U+'#overview');await q.fill('jam 2');await q.press('Enter');await wait(1500);out('compressed '+(db.store.gz?.length>>10)+'KB',!!db.store.gz&&!db.store.json);await p.reload();await wait(800);out('decompressed',await p.getByText('Jam').count()>0);
const l=await ctx({},false);await l.goto(U);out('no database: still works',await l.getByText('Start my plan').waitFor().then(()=>true));
await finish()
