// Asking Claude, in a browser. Run `npm run build` first.
import {ctx,db,finish,out,U,wait} from './browser.mjs';const SHOT=process.env.SHOT;
const p=await ctx({},true,{id:'g'});p.setDefaultTimeout(6000);await p.goto(U);await p.getByText('Look around').click();
const open=()=>p.getByRole('button',{name:'Ask Claude'}).click();const box=p.locator('.mp-chat');await open();out('ideas',await box.locator('.mp-ideas button').count()===4);
db.answers=[{text:'**Yes.** You would still have £300.'}];await box.getByRole('button',{name:'Which months'}).click();await box.getByText('Yes. You would still have £300.').waitFor();
const [q]=db.asked;out('sends the plan, then the question',q.turns.length===2&&q.turns[0].content.includes('Lisbon trip')&&q.turns[1].content.startsWith('Which months'));
db.answers=[{text:'Because of rent.\nIt is £850.'}];const say=async t=>{await box.getByLabel('Your question').fill(t);await box.getByRole('button',{name:'Ask',exact:true}).click()};await say('Why?');await box.getByText('Because of rent').waitFor();out('remembers the conversation',db.asked[1].turns.map(t=>t.role).join()==='user,user,assistant,user');
if(SHOT)await p.screenshot({path:SHOT+'-chat.png'});
await box.getByRole('button',{name:'Close'}).click();await open();out('still there after closing',await box.locator('.claude').count()===2);
db.answers=[{code:'rate_limited'}];await say('Again?');await box.getByRole('alert').waitFor();out('a failure keeps the question',await box.getByLabel('Your question').inputValue()==='Again?'&&await box.locator('.you').count()===2);
db.answers=[{text:'late',delay:2500}];await box.getByRole('button',{name:'Ask',exact:true}).click();await box.getByRole('button',{name:'Stop'}).click();await wait(2600);out('stop',db.asked.length===4&&await box.getByText('late',{exact:true}).count()===0&&await box.getByRole('alert').count()===0);
db.answers=[{text:'<img src=x onerror=alert(1)>'}];await say('html');await box.getByText('<img').waitFor();out('answers are only text',await box.locator('img').count()===0);
await box.getByRole('button',{name:'Start again'}).click();out('start again',await box.locator('.mp-ideas').count()===1);
const m=await ctx({viewport:{width:360,height:640}},true,{id:'g'});await m.goto(U);await m.getByText('Look around').click();await m.getByRole('button',{name:'Ask Claude'}).click();await wait(200);out('fits a phone',await m.locator('.mp-chat').evaluate(x=>{const f=x.querySelector('form').getBoundingClientRect(),b=x.getBoundingClientRect();return f.bottom<=b.bottom&&f.right<=b.right&&b.right<=innerWidth&&x.scrollHeight<=x.clientHeight+1}));if(SHOT)await m.screenshot({path:SHOT+'-chat-phone.png'});
const n=await ctx({},true,{id:'g',noscan:true});await n.goto(U);await n.getByText('Look around').click();await n.getByLabel('Add spending').waitFor();await wait(300);out('hidden without Claude',await n.getByRole('button',{name:'Ask Claude'}).count()===0);
await finish();
