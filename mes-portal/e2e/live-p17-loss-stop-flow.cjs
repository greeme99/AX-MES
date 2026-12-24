/* P17 production loss and equipment stop E2E against isolated PostgreSQL. */
const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');const path=require('node:path');const {chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid'),api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000'),web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false');const setupSecret=process.env.SETUP_ADMIN_SECRET;assert.ok(setupSecret);
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));const prisma=new PrismaClient();let browser,page,admin,manager,viewer;const password=randomUUID(),results=[];
const menu=(cat,id)=>'/menu/'+encodeURIComponent(cat)+'?screen='+id,stopRoute=menu('생산','prod-033'),downtimeRoute=menu('설비','eqp-022'),lossRoute=menu('생산','prod-032');
async function req(method,p,body,token=admin,headers={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()};}
async function good(method,p,body,token,headers){const r=await req(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,message:r.data.message}));return r.data?.statusCode&&r.data?.data?r.data.data:r.data;}
async function check(id,fn){try{await fn();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false});console.log('FAIL',id,String(e).slice(0,500))}}
(async()=>{
 assert.equal((await req('GET','/machines')).status,401);
 admin=(await good('POST','/auth/setup',{username:'p17-admin',name:'P17 synthetic admin',email:'p17-admin@example.invalid',password},null,{'x-setup-admin-secret':setupSecret})).token;
 const roles=await good('GET','/roles');for(const code of ['MANAGER','VIEWER'])await good('POST','/users',{username:'p17-'+code.toLowerCase(),name:'P17 '+code,email:'p17-'+code.toLowerCase()+'@example.invalid',password,roleId:roles.find(r=>r.code===code).id});
 manager=(await good('POST','/auth/login',{username:'p17-manager',password},null)).token;viewer=(await good('POST','/auth/login',{username:'p17-viewer',password},null)).token;
 const suffix=randomUUID().slice(0,8),wc=await prisma.workCenter.create({data:{code:'P17-'+suffix,name:'P17 synthetic line'}}),machine=await prisma.machine.create({data:{machineCode:'P17-M-'+suffix,name:'Synthetic press',workCenterId:wc.id}});
 await prisma.machineStatusLog.create({data:{machineId:machine.id,status:'RUNNING',startedAt:new Date(Date.now()-3600000),reason:'Synthetic startup'}});

 const item=await prisma.item.create({data:{itemCode:'P17-I-'+suffix,name:'Synthetic loss item',itemType:'PRODUCT'}});await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'P17-OP',operationName:'P17 final operation',workCenterId:wc.id}]}}});
 const po=await prisma.productionOrder.create({data:{erpOrderNo:'P17-PO-'+suffix,itemId:item.id,planQty:10,dueDate:new Date(Date.now()+86400000),status:'RELEASED',customer:'Synthetic only'}}),created=await good('POST','/production-orders/'+po.id+'/work-orders',{qty:10}),wo=created.workOrders[0];
 await good('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'});const ops=await good('GET','/operations/by-work-order/'+wo.id),op=ops[0];assert.ok(op);
 await prisma.productionResult.create({data:{operationId:op.id,goodQty:8,defectQty:2,defectCode:'P17-SYNTH',note:'Synthetic reported loss'}});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function login(user,dest){page=await browser.newPage({viewport:{width:1365,height:900}});await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(dest));await page.getByPlaceholder('email@example.com').fill(user);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});}
 await login('p17-manager',stopRoute);
 await check('P17-01 Line Stop registers actual DOWN reason and elapsed interval',async()=>{
  await page.getByRole('heading',{name:'Line Stop 현황'}).waitFor({timeout:8000});const sel=page.getByRole('combobox',{name:'설비 선택'});await sel.selectOption(machine.id);
  const reason=page.getByPlaceholder('정지 사유를 입력하세요');const stop=page.getByRole('button',{name:'정지 등록',exact:true});assert.equal(await stop.isEnabled(),false);await reason.fill('Synthetic jam cleared at sensor');assert.equal(await stop.isEnabled(),true);
  const response=page.waitForResponse(r=>r.url().includes('/machines/'+machine.id+'/status')&&r.request().method()==='PATCH');await stop.click();assert.equal((await response).status(),200);
  const row=await prisma.machineStatusLog.findFirst({where:{machineId:machine.id,status:'DOWN'},orderBy:{startedAt:'desc'}});assert.ok(row);assert.equal(row.reason,'Synthetic jam cleared at sensor');assert.equal(row.endedAt,null);
  await page.getByText('Synthetic jam cleared at sensor',{exact:true}).waitFor({timeout:6000});await page.getByText('진행 중',{exact:true}).waitFor({timeout:6000});
 });
 await check('P17-02 invalid DOWN-to-RUNNING transition fails closed',async()=>{const response=await req('PATCH','/machines/'+machine.id+'/status',{status:'RUNNING',reason:'invalid direct resume'},manager);assert.equal(response.status,400);assert.equal((await prisma.machineStatusLog.findFirst({where:{machineId:machine.id},orderBy:{startedAt:'desc'}})).status,'DOWN');});
 await check('P17-03 equipment downtime view closes the interval using persisted status log',async()=>{
  await page.goto(web.origin+downtimeRoute);await page.getByRole('heading',{name:'설비 유실 등록/분석'}).waitFor({timeout:8000});const sel=page.getByRole('combobox',{name:'설비 선택'});await sel.selectOption(machine.id);await page.getByText('Synthetic jam cleared at sensor',{exact:true}).waitFor({timeout:6000});
  await page.getByPlaceholder('복귀 사유를 입력하세요').fill('Synthetic maintenance completed');const response=page.waitForResponse(r=>r.url().includes('/machines/'+machine.id+'/status')&&r.request().method()==='PATCH');await page.getByRole('button',{name:'가동 복귀',exact:true}).click();assert.equal((await response).status(),200);
  const down=await prisma.machineStatusLog.findFirst({where:{machineId:machine.id,status:'DOWN'},orderBy:{startedAt:'desc'}});assert.ok(down.endedAt);assert.equal(down.reason,'Synthetic jam cleared at sensor');const latest=await prisma.machineStatusLog.findFirst({where:{machineId:machine.id},orderBy:{startedAt:'desc'}});assert.equal(latest.status,'IDLE');assert.equal(latest.reason,'Synthetic maintenance completed');
 });
 await check('P17-04 production loss view uses final-operation recorded defect quantity',async()=>{
  await page.goto(web.origin+lossRoute);await page.getByRole('heading',{name:'생산 유실 분석'}).waitFor({timeout:8000});await page.getByText(item.itemCode,{exact:true}).waitFor({timeout:7000});const row=page.getByRole('row').filter({hasText:item.itemCode});await row.waitFor({timeout:5000});assert.equal((await row.locator('td').nth(5).innerText()).trim(),'2');assert.equal((await row.locator('td').nth(6).innerText()).trim(),'20.00%');
  await page.getByPlaceholder('품목코드 · 품목명 검색').fill('P17-NO-MATCH');await page.getByText('실적 데이터가 없습니다',{exact:true}).waitFor({timeout:5000});
 });
 await check('P17-05 viewer is read-only and cannot change machine state',async()=>{
  await page.context().close();await login('p17-viewer',downtimeRoute);await page.getByRole('heading',{name:'설비 유실 등록/분석'}).waitFor();await page.getByRole('combobox',{name:'설비 선택'}).selectOption(machine.id);
  assert.equal(await page.getByRole('button',{name:'정지 등록',exact:true}).count(),0);const denied=await req('PATCH','/machines/'+machine.id+'/status',{status:'DOWN',reason:'viewer must not change'},viewer);assert.equal(denied.status,403);
  await page.goto(web.origin+lossRoute);await page.getByText(item.itemCode,{exact:true}).waitFor({timeout:7000});assert.equal(await page.getByRole('button',{name:'유실 등록',exact:true}).count(),0);
 });
 console.log(JSON.stringify(results));if(results.some(x=>!x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
