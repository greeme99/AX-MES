/* Actual browser, strict Nest API, fresh synthetic local PostgreSQL only. */
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const path=require('node:path');
const {chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid');
const api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000');
const web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');
for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');
const setupSecret=process.env.SETUP_ADMIN_SECRET;assert.ok(setupSecret);
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));
const {createBadgeFixture}=require(path.join(process.env.MES_API_DIR,'test/badge-fixture.cjs'));
const prisma=new PrismaClient();let browser,page,adminToken;
const password=randomUUID(), username='bootstrap-admin', outcomes=[];
const menu=(category,id)=>'/menu/'+encodeURIComponent(category)+'?screen='+id;
const woPage=menu('생산','mes-wo-001'),opPage=menu('생산','mes-op-001');
const invPage=menu('물류','log-060'),usrPage=menu('시스템','sys-user-001');
async function check(id,f){try{await f();outcomes.push({id,pass:true});console.log('PASS',id)}catch(e){outcomes.push({id,pass:false});console.log('FAIL',id,String(e).slice(0,350))}}
async function http(method,p,body,token=adminToken,headers={}){
 const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:r.status,data:await r.json()};
}
async function good(method,p,body,token,headers){const r=await http(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,message:r.data.message}));return r.data.data??r.data;}
async function setupForm(pass,secret){
 await page.getByPlaceholder('admin',{exact:true}).fill(username);
 await page.locator('form input[type=password]').nth(0).fill(pass);
 await page.locator('form input[type=password]').nth(1).fill(pass);
 if(await page.getByPlaceholder('운영 설정 인증키').count())await page.getByPlaceholder('운영 설정 인증키').fill(secret);
 await page.getByRole('button',{name:'관리자 계정 생성 후 로그인'}).click();
}
async function login(user,pass,destination=woPage){
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(destination));
 await page.getByPlaceholder('email@example.com').fill(user);
 await page.locator('form input[type=password]').fill(pass);
 await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();
 await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});
}
async function choose(wo){
 await page.getByText('작업지시 선택…',{exact:true}).click({timeout:10000});
 await page.getByRole('button',{name:new RegExp(wo.woNumber)}).click({timeout:7000});
 await page.getByText('조립 권한',{exact:true}).waitFor({timeout:7000});
}
async function fresh(){if(page)await page.context().close();page=await browser.newPage({viewport:{width:1365,height:900}})}
async function disabledOrAbsent(locator){if(await locator.count())assert.equal(await locator.first().isEnabled(),false);}
async function fixture(){
 const item=await prisma.item.create({data:{itemCode:'ROLE-SYN',name:'Synthetic role item',itemType:'PRODUCT'}});
 const wc=await prisma.workCenter.create({data:{code:'ROLE-CENTER',name:'Role center'}});
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'A',operationName:'조립 권한',workCenterId:wc.id}]}}});
 const po=await prisma.productionOrder.create({data:{erpOrderNo:'ROLE-PO',itemId:item.id,planQty:30,dueDate:new Date(Date.now()+86400000),status:'RELEASED',customer:'Synthetic'}});
 const created=await good('POST','/production-orders/'+po.id+'/work-orders',{qty:30});
 const wo=created.workOrders[0];await good('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'});
 const ops=await good('GET','/operations/by-work-order/'+wo.id);
 await good('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'});
 return {wo,op:ops[0]};
}
(async()=>{
 assert.equal((await http('GET','/work-orders')).status,401);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 await fresh();
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(woPage));
 await page.getByRole('button',{name:'관리자 계정 생성 후 로그인'}).waitFor({timeout:12000});
 await check('BOOT-01 initial password shorter than 12 denied in form',async()=>{
  let sent=0;const watch=r=>{if(r.url().endsWith('/api/auth/setup')&&r.method()==='POST')sent++};page.on('request',watch);
  try{await setupForm('shortpass',setupSecret);await page.getByText('비밀번호는 12자 이상이어야 합니다.',{exact:true}).waitFor({timeout:3000});assert.equal(sent,0);assert.equal(await prisma.user.count(),0)}finally{page.off('request',watch)}
 });
 await check('BOOT-02 wrong setup secret rejected with no account',async()=>{
  assert.equal(await page.getByPlaceholder('운영 설정 인증키').count(),1);
  const response=page.waitForResponse(r=>r.url().endsWith('/api/auth/setup')&&r.request().method()==='POST');
  await setupForm(password,'synthetic-wrong-key');assert.equal((await response).status(),401);
  assert.equal(await prisma.user.count(),0);await page.getByPlaceholder('운영 설정 인증키').waitFor();
  await page.waitForFunction(()=>document.querySelector('input[placeholder="운영 설정 인증키"]')?.value==='');
  assert.equal(await page.getByPlaceholder('운영 설정 인증키').inputValue(),'');
 });
 await check('BOOT-03 correct setup secret creates one admin and login, without persistence',async()=>{
  assert.equal(await page.getByPlaceholder('운영 설정 인증키').count(),1);
  const response=page.waitForResponse(r=>r.url().endsWith('/api/auth/setup')&&r.request().method()==='POST');
  await setupForm(password,setupSecret);assert.equal((await response).status(),201);
  await page.getByPlaceholder('email@example.com').waitFor({timeout:7000});
  assert.equal(await prisma.user.count(),1);
  assert.equal(await page.getByRole('button',{name:/초기 설정/}).count(),0);
  assert.equal(await page.evaluate(secret=>JSON.stringify({...localStorage,...sessionStorage}).includes(secret),setupSecret),false);
  await login(username,password);
 });
 // Preserve independent role checks even when the pre-fix bootstrap UI fails.
 if(await prisma.user.count()===0)await good('POST','/auth/setup',{username,password,name:'Synthetic admin',email:'admin@mes.local'},null,{'x-setup-admin-secret':setupSecret});
 adminToken=(await good('POST','/auth/login',{username,password},null)).token;
 const roles=await good('GET','/roles');
 for(const code of ['VIEWER','OPERATOR','MANAGER']){
  const role=roles.find(r=>r.code===code);assert.ok(role);
  await good('POST','/users',{username:code.toLowerCase(),name:code,email:code.toLowerCase()+'@example.invalid',password,roleId:role.id});
 }
 const {wo,op}=await fixture();
 const badge=createBadgeFixture(()=>prisma,async body=>({status:201,data:await good('POST','/operators/badge-pin/verify',body)}));
 const badgeWorker=await badge.worker();
 await check('ROLE-01 viewer can read WO but has no WO or operation mutation controls',async()=>{
  await fresh();await login('viewer',password);
  await page.getByText(wo.woNumber,{exact:true}).first().waitFor({timeout:8000});
  await disabledOrAbsent(page.getByRole('button',{name:'작업지시 생성'}));
  const row=page.locator('tr').filter({hasText:wo.woNumber}).first();
  await disabledOrAbsent(row.getByRole('button',{name:'완료',exact:true}));
  await page.goto(web.origin+opPage);await choose(wo);
  await disabledOrAbsent(page.getByRole('button',{name:'실적입력'}));
  await disabledOrAbsent(page.getByRole('button',{name:'완료',exact:true}));
  const viewer=(await good('POST','/auth/login',{username:'viewer',password},null)).token;
  assert.equal((await http('POST','/operations/'+op.id+'/results',{goodQty:1,defectQty:0},viewer)).status,403);
 });
 await check('ROLE-02 operator reports actual result, cannot change operation status',async()=>{
  await fresh();await login('operator',password,opPage);await choose(wo);
  await disabledOrAbsent(page.getByRole('button',{name:'완료',exact:true}));
  const report=page.getByRole('button',{name:'실적입력'}).first();assert.equal(await report.isEnabled(),true);await report.click();
  const modal=page.locator('input[type=number]');await modal.nth(0).fill('5');await modal.nth(1).fill('1');
  await page.getByRole('textbox',{name:'개인 배지 사번'}).fill(badgeWorker.employeeNo);await page.getByLabel('개인 PIN',{exact:true}).fill(badge.pin);
  const response=page.waitForResponse(r=>r.url().endsWith('/results')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'실적 보고',exact:true}).click();assert.equal((await response).status(),201);
  const operator=(await good('POST','/auth/login',{username:'operator',password},null)).token;
  assert.equal((await http('PATCH','/operations/'+op.id+'/status',{status:'COMPLETED'},operator)).status,403);
  assert.equal(Number((await prisma.operation.findUnique({where:{id:op.id}})).actualQty),5);
 });
 await check('ROLE-03 manager wildcard allows WO and operation actions, not admin mutations',async()=>{
  await fresh();await login('manager',password);
  await page.getByRole('button',{name:'작업지시 생성'}).waitFor({timeout:8000});
  assert.equal(await page.getByRole('button',{name:'작업지시 생성'}).isEnabled(),true);
  await page.goto(web.origin+opPage);await choose(wo);
  assert.equal(await page.getByRole('button',{name:'실적입력'}).first().isEnabled(),true);
  assert.equal(await page.getByRole('button',{name:'완료',exact:true}).first().isEnabled(),true);
  await page.goto(web.origin+invPage);await page.getByRole('button',{name:'입출고 등록'}).waitFor();
  await disabledOrAbsent(page.getByRole('button',{name:'입출고 등록'}));
  await page.goto(web.origin+usrPage);await page.getByRole('button',{name:'사용자 추가'}).waitFor();
  await disabledOrAbsent(page.getByRole('button',{name:'사용자 추가'}));
 });
 await check('ROLE-04 admin retains inventory and user management actions',async()=>{
  await fresh();await login(username,password,invPage);
  await page.getByRole('button',{name:'입출고 등록'}).waitFor({timeout:8000});
  assert.equal(await page.getByRole('button',{name:'입출고 등록'}).isEnabled(),true);
  await page.goto(web.origin+usrPage);await page.getByRole('button',{name:'사용자 추가'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'사용자 추가'}).isEnabled(),true);
 });
 console.log(JSON.stringify(outcomes));if(outcomes.some(x=>!x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
