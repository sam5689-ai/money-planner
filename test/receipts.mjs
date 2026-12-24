// Scanning receipts, in a browser. Run `npm run build` first.
import {ctx,db,finish,out,U,wait} from './browser.mjs';
const day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);const SHOT=process.env.SHOT;
db.shared={rev:1,save:'seed',json:JSON.stringify({v:1,opening:100000,pay:{amount:300000,start:day(-20),next:day(10),every:'monthly',day:+day(10).slice(8)},budgets:[{id:'f',name:'Food',limit:40000,color:0},{id:'h',name:'Home',limit:10000,color:1}],shifts:[],bills:[],goals:[],debts:[],ledger:[{id:'x',date:day(-1),kind:'spend',name:'Coffee',amount:450,ref:'f'}]})};
const p=await ctx({},true,{id:'u1',owner:true});p.setDefaultTimeout(6000);await p.goto(U);
const pic=async(h=1100)=>({name:'r.png',mimeType:'image/png',buffer:Buffer.from((await p.evaluate(h=>{const c=document.createElement('canvas');c.width=700;c.height=h;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,700,h);g.fillStyle='#222';g.font='44px monospace';['CORNER SHOP','','Bread   1.20','Milk    1.55','TOTAL   £2.75'].forEach((t,i)=>g.fillText(t,60,120+i*80));return c.toDataURL()},h)).split(',')[1],'base64')});
const it=(name,total,x={})=>({name,date:day(0),total,currency:'GBP',budget:'Food',...x});const pick=(...f)=>p.locator('.mp-scan input').first().setInputFiles(f);const plan=()=>JSON.parse(db.shared.json);const box=p.locator('.mp-receipts');
// one receipt
db.answers=[{value:{type:'receipt',items:[it('Corner Shop',2.75)]}}];await pick(await pic());await box.getByRole('button',{name:'Add it, £2.75'}).click();await p.getByText('Corner Shop £2.75 added').waitFor();await wait(1200);
let e=plan().ledger.at(-1);out('receipt added with its photo',e.amount===275&&e.ref==='f'&&e.photo==='photo1'&&db.asked[0].types[0]==='image/jpeg');
await p.goto(U+'#spending');await p.getByRole('button',{name:'Receipt for Corner Shop'}).click();out('photo opens',await p.getByAltText('Receipt from Corner Shop').evaluate(async i=>{await i.decode();return i.naturalWidth===300}));
await p.getByRole('button',{name:'Delete photo'}).click();await p.getByRole('button',{name:"can't be undone"}).click();await wait(1300);out('photo deleted, payment kept',db.photos.length===0&&!plan().ledger.at(-1).photo&&plan().ledger.length===2);
const chip=p.locator('.mp-month');out('month at the top',/£3,000 left over/.test(await chip.getAttribute('aria-label')));await chip.click();out('and why',await p.getByText('leaves £3,000 over').count()===1);if(SHOT){await p.locator('.mp-month-sheet summary').first().click();await p.screenshot({path:SHOT+'-month.png'})}await p.getByRole('button',{name:'Close'}).click();
// a list, a long picture, a failure
db.answers=[{value:{type:'list',items:[it('Coffee',4.5),it('Lamp',30,{budget:'Home',date:day(-4)}),it('Museum',null),it('Hotel',80,{currency:'EUR'})]}},{code:'upstream_error'}];
await pick(await pic(),await pic(5000));await p.getByText("couldn't be read").waitFor();out('long picture cut up',db.asked[2].n===4);
out('repeat unticked',!await box.getByLabel('Add Coffee').isChecked());if(SHOT)await p.screenshot({path:SHOT+'-review.png'});
await box.getByRole('button',{name:/^Add 3/}).click();out('asks for missing amounts',await box.getByRole('alert').count()===1);
await box.getByLabel('Add Museum').uncheck();await box.getByLabel('Amount for Hotel').fill('68.20');
db.answers=[{value:{type:'receipt',items:[it('Big Shop',50)]}}];await box.getByRole('button',{name:'Try again'}).click();await box.getByLabel('Add Big Shop').waitFor();
await box.getByLabel('Add Hotel').waitFor();out('says what comes off',await box.getByText('£148.20 will come off').count()===1);await box.getByLabel(/already counts/).check();
await box.getByRole('button',{name:'Add 3, £148.20'}).click();await wait(1500);const q=plan();const bank=q.opening-q.ledger.reduce((n,x)=>n+x.amount,0);
out('added, balance kept',q.ledger.length===5&&bank===100000-450-275);out('only the receipt keeps a photo',q.ledger.filter(x=>x.photo).length===1);
await p.getByRole('button',{name:'Undo'}).click();await wait(1200);out('undo',plan().ledger.length===2&&plan().opening===100000);
// refused: the rest aren't tried
const n=db.asked.length;db.answers=[{code:'not_granted'}];await pick(await pic(),await pic(),await pic());await p.getByText("wasn't allowed").first().waitFor();await wait(500);out('stops when refused',db.asked.length===n+1&&await p.getByText("wasn't allowed").count()===3);
await box.getByRole('button',{name:'Cancel'}).click();out('closes',await box.count()===0);
// no Claude: no button. Phone.
const g=await ctx({},true,{id:'u1',owner:true,noscan:true});await g.goto(U);await g.getByLabel('Add spending').waitFor();await wait(400);out('hidden without Claude',await g.locator('.mp-scan').count()===0);
const m=await ctx({viewport:{width:375,height:800}},true,{id:'u1',owner:true});await m.goto(U);db.answers=[{value:{type:'list',items:[it('Lamp',30,{date:day(-4)}),it('Hotel',80,{currency:'EUR'})]}}];const f=await pic();await m.locator('.mp-scan input').first().setInputFiles(f);await m.getByLabel('Add Hotel').waitFor();
out('fits a phone',await m.locator('.mp-receipts').evaluate(x=>x.scrollWidth<=x.clientWidth&&[...x.querySelectorAll('input:not([type=file]),select')].every(i=>i.getBoundingClientRect().right<=x.getBoundingClientRect().right)));out('dates readable on a phone',await m.getByLabel('Date for Lamp').evaluate(x=>x.offsetWidth>=130));if(SHOT)await m.screenshot({path:SHOT+'-phone.png'});
// by shop
const old=plan();old.ledger.push(...[['Tesco',2000,-1],['Tesco Express',1000,-2],['Tesco',5000,-60],['Zoo',900,-1]].map(([name,amount,d],i)=>({id:'t'+i,date:day(d),kind:'spend',name,amount})));db.shared={rev:db.shared.rev+1,save:'more',json:JSON.stringify(old)};
await p.goto(U+'#spending');await p.getByText('Zoo').first().waitFor();await p.getByRole('button',{name:'Shops'}).click();await p.locator('.mp-shops').getByRole('button',{name:/Tesco/}).click();const rowsN=()=>p.locator('.mp-entries li').count();
out('one shop, this period',await p.locator('.mp-at').getByText('£30',{exact:true}).count()===1&&await rowsN()===2);await p.getByRole('button',{name:'Everything'}).click();out('one shop, all time',await p.locator('.mp-at').getByText('£80',{exact:true}).count()===1&&await rowsN()===3);
if(SHOT)await p.screenshot({path:SHOT+'-shop.png'});await p.getByRole('button',{name:'Show every shop'}).click();out('back to all',await rowsN()===6);
await m.reload();await m.goto(U+'#spending');await m.getByRole('button',{name:'Shops'}).click();await m.locator('.mp-shops').getByRole('button',{name:/Tesco/}).click();await wait(400);out('phone jumps to the payments',await m.locator('.mp-at').evaluate(x=>{const r=x.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth}));if(SHOT)await m.screenshot({path:SHOT+'-shop-phone.png'});
if(SHOT){await p.goto(U+'#overview');await wait(400);await p.screenshot({path:SHOT+'-home.png'})}
await finish();
