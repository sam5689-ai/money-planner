// What receipts say was bought, in a browser. Run `npm run build` first.
import {ctx,db,finish,out,U,wait} from './browser.mjs';
const day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);const SHOT=process.env.SHOT;
db.photos=['old1'];db.shared={rev:1,save:'s',json:JSON.stringify({v:1,opening:100000,pay:{amount:300000,start:day(-20),next:day(10),every:'monthly',day:+day(10).slice(8)},budgets:[{id:'f',name:'Food',limit:40000,color:0}],shifts:[],bills:[],goals:[],debts:[],ledger:[{id:'x',date:day(-5),kind:'spend',name:'Old shop',amount:900,ref:'f',photo:'old1'},{id:'y',date:day(-40),kind:'spend',name:'Shop',amount:500,ref:'f',lines:[{n:'Milk 2L',a:145,k:'dairy',q:1}]}]})};
const p=await ctx({},true,{id:'u1',owner:true});p.setDefaultTimeout(6000);await p.goto(U+'#spending');const plan=()=>JSON.parse(db.shared.json);const card=p.getByRole('region',{name:'What you buy'});
const L=(name,total,group,count=1)=>({name,total,group,count});
db.answers=[{value:{type:'receipt',items:[{name:'Old shop',date:day(-5),total:9,currency:'GBP',lines:[L('Chicken',6,'meat',null),L('Crisps',3,'snack',2)]}]}}];
await card.getByRole('button',{name:'Read its items'}).click();await card.getByRole('button',{name:/Meat and fish/}).waitFor();await wait(1200);out('old receipt read',plan().ledger[0].lines.length===2&&plan().ledger[0].amount===900&&await card.getByRole('button',{name:'Read its items'}).count()===0);
const pic={name:'r.png',mimeType:'image/png',buffer:Buffer.from((await p.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=600;return c.toDataURL()})).split(',')[1],'base64')};
db.answers=[{value:{type:'receipt',items:[{name:'Tesco',date:day(0),total:20,currency:'GBP',budget:'Food',lines:[L('Milk 2L',1.65,'dairy'),L('Apples',2,'veg'),L('Beef mince',5.5,'meat'),L('Wine',8,'alcohol'),L('Shampoo',2.85,'wash')]}]}}];
await p.locator('.mp-scan input').first().setInputFiles(pic);const box=p.locator('.mp-receipts');await box.getByText('5 items').click();out('items shown before adding',await box.getByText('Beef mince').isVisible());if(SHOT)await p.screenshot({path:SHOT+'-items-check.png'});
await box.getByRole('button',{name:'Add it, £20'}).click();await wait(1300);await p.getByRole('button',{name:'Everything'}).click();
out('groups add up',/£11\.50/.test(await card.getByRole('button',{name:/Meat and fish/}).innerText())&&await card.getByText('From 3 receipts: £30.45 of the £34 you spent').count()===1);
await card.getByRole('button',{name:/Dairy/}).click();out('price going up',await card.getByText('£1.45 → £1.65 each').count()===1);if(SHOT){await p.getByText('Receipt',{exact:true}).first().waitFor();await p.screenshot({path:SHOT+'-items.png',fullPage:true})}
await card.getByLabel('Group for Milk 2L').selectOption('drink');await wait(1200);out('move a thing',plan().ledger.filter(e=>e.lines?.some(l=>l.n==='Milk 2L'&&l.k==='drink')).length===2);
await p.getByRole('button',{name:'Receipt for Tesco'}).click();out('on the receipt too',await p.locator('.mp-photo').getByText('5 items').count()===1);
const m=await ctx({viewport:{width:360,height:740}},true,{id:'u1',owner:true});await m.goto(U+'#spending');await m.getByRole('region',{name:'What you buy'}).scrollIntoViewIfNeeded();out('fits a phone',await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));if(SHOT)await m.getByRole('region',{name:'What you buy'}).screenshot({path:SHOT+'-items-phone.png'});
await finish();
