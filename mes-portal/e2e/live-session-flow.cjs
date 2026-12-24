/* Authenticated browser + fresh local MES PostgreSQL only. Never use real credentials/data. */
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {chromium}=require('playwright');
const path=require('node:path');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid');
assert.ok(['localhost','127.0.0.1'].includes(db.hostname)&&db.pathname==='/mes_e2e');
assert.equal(process.env.MES_E2E,'1');
const web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');
const api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000');
for(const u of [web,api])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));
const prisma=new PrismaClient();
const password=randomUUID();let browser,page,token;
const menu='/menu/'+encodeURIComponent('생산')+'?screen=mes-op-001';
const outcomes=[];
async function check(id,fn){try{await fn();outcomes.push({id,pass:true});console.log('PASS',id)}catch(e){outcomes.push({id,pass:false,error:String(e)});console.log('FAIL',id,String(e).slice(0,500))}}
async function login(){
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(menu));
 await page.getByPlaceholder('email@example.com').fill('session-e2e-admin');
 await page.locator('input[type=password]').fill(password);
 await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();
 await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});
}
async function http(method,p,body,headers={}){
 const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await r.json();assert.ok(r.ok,JSON.stringify({status:r.status,path:p,data}));return data.data??data;
}
(async()=>{
 const unauth=await fetch(api.origin+'/api/work-orders');assert.equal(unauth.status,401,'strict backend must deny anonymous GET');
 const admin=await http('POST','/auth/setup',{username:'session-e2e-admin',password,name:'Session Test Admin',email:'session@example.invalid'},{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET});
 token=admin.token;
 const item=await prisma.item.create({data:{itemCode:'SES-TEST',name:'Synthetic session item',itemType:'PRODUCT'}});
 const wc=await prisma.workCenter.create({data:{code:'WC-SESSION',name:'Session center'}});
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'A',operationName:'세션조립',workCenterId:wc.id}]}}});
 const po=await prisma.productionOrder.create({data:{erpOrderNo:'SES-PO',itemId:item.id,planQty:10,dueDate:new Date(Date.now()+86400000),status:'RELEASED',customer:'Synthetic'}});
 const ord=await http('POST','/production-orders/'+po.id+'/work-orders',{qty:10});const wo=ord.workOrders[0];
 await http('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 page=await browser.newPage();
 const errors=[];const unauthorized=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.url().startsWith(api.origin+'/api/')&&r.status()===401)unauthorized.push(new URL(r.url()).pathname)});
 await check('AUTH-PORTAL-01 unauthenticated navigation redirects',async()=>{
  await page.goto(web.origin+menu);await page.waitForURL(u=>u.pathname==='/login',{timeout:8000});
 });
 await login();
 await check('AUTH-PORTAL-02 delayed session hydration does not mount anonymous business requests',async()=>{
  unauthorized.length=0;
  await page.route('**/api/auth/session',async route=>{await new Promise(r=>setTimeout(r,650));await route.continue()});
  await page.goto(web.origin+menu);
  await page.getByText('작업지시 선택…',{exact:true}).click({timeout:10000});
  await page.getByRole('button',{name:new RegExp(wo.woNumber)}).waitFor({timeout:6000});
  assert.deepEqual(unauthorized,[]);
 });
 await check('AUTH-PORTAL-03 revoked account returns to sign-in instead of showing stale session',async()=>{
  await prisma.user.update({where:{id:admin.user.id},data:{status:'LOCKED'}});
  await page.goto(web.origin+menu);
  await page.waitForURL(u=>u.pathname==='/login',{timeout:8000});
  const sess=await page.request.get(web.origin+'/api/auth/session');assert.ok(!(await sess.json()).user);
 });
 console.log(JSON.stringify(outcomes));if(outcomes.some(x=>!x.pass)||errors.length){console.log('PAGE_ERRORS',errors);process.exitCode=1;}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
