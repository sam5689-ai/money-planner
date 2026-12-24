// Shared by the browser tests: serves the built page and stands in for the claude.ai database.
import http from 'http';import fs from 'fs';
import {chromium} from 'playwright';
const SITE=new URL('../site',import.meta.url).pathname;let failed=0;
const web=http.createServer((q,r)=>{const f=q.url.split('?')[0]==='/'?'/index.html':q.url;try{r.setHeader('content-type',f.endsWith('css')?'text/css':f.endsWith('js')?'text/javascript':'text/html');r.end(fs.readFileSync(SITE+f))}catch{r.statusCode=404;r.end()}}).listen(0);await new Promise(r=>web.once('listening',r));
const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});export const db={store:null,down:false};const errs=[];export const out=(k,v)=>{if(!v)failed++;console.log(v?'ok  ':'FAIL',k)};
const css={};
export async function ctx(o={},mock=true){const c=await b.newContext({viewport:{width:1440,height:900},...o});
 await c.route(/fonts\.(googleapis|gstatic)\.com/,async r=>{const u=r.request().url();try{css[u]??=await fetch(u,{headers:{'user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36'}}).then(async x=>({s:x.status,t:x.headers.get('content-type'),b:Buffer.from(await x.arrayBuffer())}));const x=css[u];r.fulfill({status:x.s,contentType:x.t,body:x.b,headers:{'access-control-allow-origin':'*'}})}catch(e){console.log('font',e.message);r.abort()}});
 await c.exposeFunction('__get',()=>{if(db.down)throw Error('x');return db.store});await c.exposeFunction('__set',d=>{if(db.down)throw Error('x');db.store=d});
 if(mock)await c.addInitScript(()=>{const mk=d=>({exists:!!d,data:()=>d??undefined,metadata:{fromCache:false}});const e=()=>{throw{code:'unavailable'}};
  window.claude={use:async n=>n==='user'?{id:async()=>'u1'}:{doc:p=>({get:async()=>mk(await __get().catch(e)),set:async d=>__set(d).catch(e),onSnapshot(n){let last;const t=async()=>{const d=await __get().catch(()=>0);if(d===0)return;const j=JSON.stringify(d);if(j!==last){last=j;n(mk(d))}};t();setInterval(t,400);return()=>{}}})}}});
 const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/ERR_FAILED|404/.test(m.text())&&errs.push(m.text()));return p}
export const U=`http://localhost:${web.address().port}/`;export const wait=ms=>new Promise(r=>setTimeout(r,ms));
export const over=p=>p.evaluate(()=>({w:document.documentElement.scrollWidth-innerWidth,bad:[...document.querySelectorAll('.mp-card *')].filter(e=>{const c=e.closest('.mp-card').getBoundingClientRect(),r=e.getBoundingClientRect();return r.width&&r.right>c.right+1&&!e.closest('.mp-water')&&!e.closest('.mp-scroll')}).map(e=>e.className+':'+e.textContent.slice(0,30)).slice(0,4)}));
export const finish=async()=>{console.log('errors',errs);await b.close();process.exit(failed||errs.length?1:0)};
