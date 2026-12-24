// Automatic income and bank accounts, in a browser. Run `npm run build` first.
import {ctx,db,finish,out,over,U,wait} from './browser.mjs';
const day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);const at=(id,name,amount,n)=>({id,name,amount,next:day(n),repeat:'monthly',day:+day(n).slice(8)});
db.store={rev:1,save:'seed',json:JSON.stringify({v:1,opening:100000,pay:{amount:300000,start:day(-20),next:day(10),every:'monthly',day:+day(10).slice(8)},budgets:[{id:'f',name:'Food',limit:40000,color:0}],shifts:[],bills:[at('ph','Phone',2800,2),at('ph2','Phone insurance',2800,4)],goals:[],debts:[{id:'c',name:'Card',original:90000,before:90000,apr:20,perPay:1000}],ledger:[]})};
const p=await ctx();p.setDefaultTimeout(5000);await p.goto(U);const q=p.getByLabel('Add spending');await q.waitFor();
// automatic weekly income
await p.goto(U+'#bills');await p.getByRole('button',{name:'Add money in'}).click();await p.getByLabel('Where from?').fill('Benefit');await p.getByLabel('Amount').fill('20');await p.getByLabel('Repeats').selectOption('weekly');await p.getByLabel('On the day').selectOption('auto');await p.locator('.mp-sheet [type=submit]').click();
const came=p.getByRole('button',{name:"Benefit didn't arrive"});out('automatic income added',await came.waitFor().then(()=>true));
await wait(1200);const got=()=>JSON.parse(db.store.json).ledger.filter(e=>e.auto).length;out('worked out, not written',got()===0);await p.goto(U+'#overview');await q.fill('milk 1');await q.press('Enter');await wait(1200);out('saved with the next change, once',got()===1);await p.goto(U+'#bills');
await p.setViewportSize({width:390,height:844});await wait(200);out('fits a phone',(await over(p)).w<=0&&(await over(p)).bad.length===0);await p.setViewportSize({width:1440,height:900});
await came.click();out('taken back out',await p.getByText('Benefit taken back out').count()===1);await p.reload();await wait(1200);out('stays out',got()===0&&await came.count()===0);
// several accounts
await p.goto(U+'#accounts');for(const [n,v] of [['Main','900'],['Joint','20'],["Partner's everyday account",'310']]){await p.getByRole('button',{name:'Add an account'}).click();await p.getByLabel('Name').fill(n);await p.getByLabel('In it now').fill(v);await p.locator('.mp-sheet [type=submit]').click()}
out('accounts add up',await p.getByText('£1,230 in 3 accounts').count()===1);
await p.getByRole('button',{name:'Choose accounts'}).click();await p.getByLabel('Phone, £28',{exact:true}).selectOption({label:'Joint'});for(const x of await p.locator('.mp-sheet select').all())if(!await x.inputValue())await x.selectOption({label:'Main'});await p.locator('.mp-sheet [type=submit]').click();
out('all have an account',await p.getByRole('button',{name:'Choose accounts'}).count()===0);out('says which runs short',await p.getByText(/^£8 short/).count()===1);
const shot=async(n)=>process.env.SHOT&&p.screenshot({path:process.env.SHOT+n+'.png',fullPage:true});const phone=async n=>{await p.setViewportSize({width:390,height:844});await wait(250);const o=await over(p);out('phone '+n,o.w<=0&&!o.bad.length);await shot('-phone-'+n);await p.setViewportSize({width:1440,height:900});await wait(200);await shot('-wide-'+n)};
await wait(300);await phone('accounts');await p.goto(U+'#overview');await wait(300);await phone('overview');
await p.getByRole('button',{name:'Move £8 from Main'}).click();await p.locator('.mp-sheet [type=submit]').click();out('topped up',await p.getByText('Joint will run').count()===0);
await p.getByLabel('Account',{exact:true}).selectOption({label:'Joint'});await q.fill('bread 3');await q.press('Enter');await p.goto(U+'#spending');await wait(300);out('spent from Joint',await p.getByLabel('Account for Bread').locator('option:checked').textContent()==='Joint');await p.getByRole('button',{name:'Everything'}).click();await phone('spending');
await p.goto(U+'#accounts');out('balances follow',await p.getByText('£1,227 in 3').count()===1&&await p.locator('.mp-accounts li').nth(1).getByText('£25',{exact:true}).count()===1);await p.goto(U+'#bills');await wait(300);await phone('bills');
await wait(1000);await p.reload();await wait(800);await p.goto(U+'#accounts');out('accounts saved',await p.getByText('£1,227 in 3').count()===1);
// an account kept separate
const total=async()=>{await p.goto(U+'#accounts');await wait(200);return p.locator('h1').textContent()};const was=await total();
await p.getByRole('button',{name:'Add an account'}).click();await p.getByLabel('Name').fill('Overseas');await p.getByLabel('In it now').fill('50');await p.getByLabel('Counts towards safe to spend?').selectOption('no');await p.locator('.mp-sheet [type=submit]').click();
out('left out of the total',(await total())===was&&await p.getByText('Overseas is separate').count()===1);
await p.goto(U+'#bills');await p.getByRole('button',{name:'Add a bill'}).click();await p.getByLabel('Name').fill('Flat overseas');await p.getByLabel('Amount').fill('200');await p.getByLabel('Next due').fill(day(6));await p.getByLabel('Paid from').selectOption({label:'Overseas'});await p.locator('.mp-sheet [type=submit]').click();
out('its bills listed apart',await p.locator('.mp-card',{hasText:'Overseas bills'}).getByText('Flat overseas').count()===1&&await p.locator('.mp-card',{hasText:'All bills'}).getByText('Flat overseas').count()===0);
await p.goto(U+'#accounts');out('says what it needs',await p.getByRole('button',{name:'Send £150 from Main'}).count()===1);
await p.getByRole('button',{name:'Add transfer'}).click();await p.getByLabel('Amount').fill('180');await p.getByLabel('Next goes').fill(day(3));await p.locator('.mp-sheet [type=submit]').click();
out('regular transfer covers it',await p.getByText('Main to Overseas').count()>0&&await p.getByRole('button',{name:/^Send £/}).count()===0);await phone('separate');
await p.goto(U+'#bills');await wait(300);out('sending is planned at home',await p.locator('.mp-card',{hasText:'All bills'}).getByText('Main to Overseas').count()===1);await phone('separate-bills');
await p.goto(U+'#accounts');await p.getByRole('button',{name:'Mark Main to Overseas paid'}).first().click();await wait(1000);await p.reload();await wait(800);out('transfer recorded',await p.locator('.mp-accounts li',{hasText:'Overseas'}).getByText('£230',{exact:true}).count()===1);
await finish();
