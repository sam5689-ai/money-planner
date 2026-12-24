// Drives the built page in a browser, with a stand-in for the claude.ai database. Run `npm run build` first.
import http from 'http';import fs from 'fs';
import {chromium} from 'playwright';
const SITE=new URL('../site',import.meta.url).pathname;let failed=0;
http.createServer((q,r)=>{const f=q.url.split('?')[0]==='/'?'/index.html':q.url;try{r.setHeader('content-type',f.endsWith('css')?'text/css':f.endsWith('js')?'text/javascript':'text/html');r.end(fs.readFileSync(SITE+f))}catch{r.statusCode=404;r.end()}}).listen(4555);
const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});let store=null;let down=false;const errs=[];const out=(k,v)=>{if(!v)failed++;console.log(v?'ok  ':'FAIL',k)};
const css={};
async function ctx(o={},mock=true){const c=await b.newContext({viewport:{width:1440,height:900},...o});
 await c.route(/fonts\.(googleapis|gstatic)\.com/,async r=>{const u=r.request().url();try{css[u]??=await fetch(u,{headers:{'user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36'}}).then(async x=>({s:x.status,t:x.headers.get('content-type'),b:Buffer.from(await x.arrayBuffer())}));const x=css[u];r.fulfill({status:x.s,contentType:x.t,body:x.b,headers:{'access-control-allow-origin':'*'}})}catch(e){console.log('font',e.message);r.abort()}});
 await c.exposeFunction('__get',()=>{if(down)throw Error('x');return store});await c.exposeFunction('__set',d=>{if(down)throw Error('x');store=d});
 if(mock)await c.addInitScript(()=>{const mk=d=>({exists:!!d,data:()=>d??undefined,metadata:{fromCache:false}});const e=()=>{throw{code:'unavailable'}};
  window.claude={use:async n=>n==='user'?{id:async()=>'u1'}:{doc:p=>({get:async()=>mk(await __get().catch(e)),set:async d=>__set(d).catch(e),onSnapshot(n){let last;const t=async()=>{const d=await __get().catch(()=>0);if(d===0)return;const j=JSON.stringify(d);if(j!==last){last=j;n(mk(d))}};t();setInterval(t,400);return()=>{}}})}}});
 const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/ERR_FAILED|404/.test(m.text())&&errs.push(m.text()));return p}
const U='http://localhost:4555/';const wait=ms=>new Promise(r=>setTimeout(r,ms));
const over=p=>p.evaluate(()=>({w:document.documentElement.scrollWidth-innerWidth,bad:[...document.querySelectorAll('.mp-card *')].filter(e=>{const c=e.closest('.mp-card').getBoundingClientRect(),r=e.getBoundingClientRect();return r.width&&r.right>c.right+1&&!e.closest('.mp-water')&&!e.closest('.mp-scroll')}).map(e=>e.className+':'+e.textContent.slice(0,30)).slice(0,4)}));
const V=['overview','spending','budgets','bills','goals','debts','reports'];
store=null;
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
await wait(1500);out('saved',JSON.parse(store.json).ledger.length===2);
const p2=await ctx();await p2.goto(U);out('second device sees it',await p2.getByText('£1,261.50').first().waitFor().then(()=>true));
await p2.getByLabel('Add spending').fill('bus 2');await p2.getByLabel('Add spending').press('Enter');await wait(2000);out('live update',await p.getByText('£1,259.50').count()>0);
down=true;await q.fill('lunch 10');await q.press('Enter');await wait(1200);out('offline banner',await p.getByText('No connection.').count()===1);
down=false;await p2.getByLabel('Add spending').fill('tea 1');await p2.getByLabel('Add spending').press('Enter');await wait(1500);
await p.evaluate(()=>dispatchEvent(new Event('online')));await p.getByText('another device').waitFor();out('conflict caught',true);
await p.getByRole('button',{name:'This one'}).click();await wait(1000);out('kept mine',JSON.parse(store.json).ledger.some(e=>e.name==='Lunch'));
await p.reload();out('reload',await p.getByText('£1,249.50').first().waitFor().then(()=>true));
for(const [h,btn,f] of [['goals','Add a goal',{'What for?':'Trip','How much do you need?':'500','Save each time':'50'}],['debts','Add a debt',{'Name':'Card','Still owed':'900','Interest a year':'20','Pay each time':'10'}],['budgets','Add a budget',{'Name':'Pets','Limit':'40'}]]){await p.goto(U+'#'+h);await p.getByRole('button',{name:btn}).click();for(const k in f)await p.getByLabel(k,{exact:true}).fill(f[k]);await p.locator('.mp-sheet [type=submit]').click();out('form '+h,await p.getByText(Object.values(f)[0]).count()>0)}
await p.goto(U+'#debts');out('never clears',await p.getByText("won't clear").count()>0);
for(const v of V){await p.goto(U+'#'+v);await wait(150)}
// payday arrives
await p.clock.setFixedTime(new Date(Date.now()+40*864e5));await p.reload();await p.getByRole('button',{name:'Yes, add it'}).first().click();out('payday',await p.getByText('new pay period has started').count()===1);
// automatic weekly income
await p.goto(U+'#bills');await p.getByRole('button',{name:'Add money in'}).click();await p.getByLabel('Where from?').fill('Benefit');await p.getByLabel('Amount').fill('20');await p.getByLabel('Repeats').selectOption('weekly');await p.getByLabel('On the day').selectOption('auto');await p.locator('.mp-sheet [type=submit]').click();
const came=p.getByRole('button',{name:"Benefit didn't arrive"});out('automatic income added',await came.waitFor().then(()=>true));
await wait(1200);const got=()=>JSON.parse(store.json).ledger.filter(e=>e.auto).length;out('worked out, not written',got()===0);await p.goto(U+'#overview');await q.fill('milk 1');await q.press('Enter');await wait(1200);out('saved with the next change, once',got()===1);await p.goto(U+'#bills');
await p.setViewportSize({width:390,height:844});await wait(200);out('fits a phone',(await over(p)).w<=0&&(await over(p)).bad.length===0);if(process.env.SHOT)await p.screenshot({path:process.env.SHOT,fullPage:true});await p.setViewportSize({width:1440,height:900});if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'2.png',fullPage:true});
await came.click();out('taken back out',await p.getByText('Benefit taken back out').count()===1);await p.reload();await wait(1200);out('stays out',got()===0&&await came.count()===0);
// big plan is compressed
await wait(1200);const s=JSON.parse(store.json);for(let i=0;i<9000;i++)s.ledger.unshift({id:'z'+i,date:'2025-01-01',kind:'adjust',name:'Row '+i,amount:0});store={...store,save:'other',rev:store.rev+5,json:JSON.stringify(s)};await wait(1000);await p.goto(U+'#overview');await q.fill('jam 2');await q.press('Enter');await wait(1500);out('compressed '+(store.gz?.length>>10)+'KB',!!store.gz&&!store.json);await p.reload();await wait(800);out('decompressed',await p.getByText('Jam').count()>0);
const l=await ctx({},false);await l.goto(U);out('no database: still works',await l.getByText('Start my plan').waitFor().then(()=>true));
console.log('errors',errs);await b.close();process.exit(failed||errs.length?1:0)
