/* P18 production trace + lead-time E2E on synthetic PostgreSQL. */
const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');const path=require('node:path');const {chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid'),api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000'),web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false');const setupSecret=process.env.SETUP_ADMIN_SECRET;assert.ok(setupSecret);
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));const prisma=new PrismaClient();let browser,page,manager,viewer;const password=randomUUID(),results=[];
const menu=(cat,id)=>'/menu/'+encodeURIComponent(cat)+'?screen='+id,leadRoute=menu('생산','prod-041'),historyRoute=menu('생산','prod-034');
async function req(method,p,body,token,headers={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()};}
async function good(method,p,body,token,headers){const r=await req(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,message:r.data.message}));return r.data?.statusCode&&r.data?.data?r.data.data:r.data;}
async function check(id,fn){try{await fn();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false});console.log('FAIL',id,String(e).slice(0,500))}}
(async()=>{
 const setup=await good('POST','/auth/setup',{username:'p18-admin',name:'P18 synthetic admin',email:'p18-admin@example.invalid',password},null,{'x-setup-admin-secret':setupSecret});
 const roles=await good('GET','/roles',undefined,setup.token);for(const code of ['MANAGER','VIEWER'])await good('POST','/users',{username:'p18-'+code.toLowerCase(),name:'P18 '+code,email:'p18-'+code.toLowerCase()+'@example.invalid',password,roleId:roles.find(r=>r.code===code).id},setup.token);
 manager=(await good('POST','/auth/login',{username:'p18-manager',password},null)).token;viewer=(await good('POST','/auth/login',{username:'p18-viewer',password},null)).token;
 const suffix=randomUUID().slice(0,8),wc=await prisma.workCenter.create({data:{code:'P18-'+suffix,name:'P18 synthetic center'}}),item=await prisma.item.create({data:{itemCode:'P18-I-'+suffix,name:'Synthetic lead-time item',itemType:'PRODUCT'}});
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'P18',operationName:'P18 final operation',workCenterId:wc.id}]}}});
 async function createWo(mark){const po=await prisma.productionOrder.create({data:{erpOrderNo:'P18-PO-'+mark+'-'+suffix,itemId:item.id,planQty:10,dueDate:new Date(Date.now()+86400000),status:'RELEASED',customer:'Synthetic only'}});const created=await good('POST','/production-orders/'+po.id+'/work-orders',{qty:10},manager);return created.workOrders[0];}
 const done=await createWo('DONE'),active=await createWo('ACTIVE'),zero=await createWo('ZERO');
 for(const w of [done,active,zero])await good('PATCH','/work-orders/'+w.id+'/status',{status:'RELEASED'},manager);
 const operations={};for(const w of [done,active,zero])operations[w.id]=(await good('GET','/operations/by-work-order/'+w.id,undefined,manager))[0];
 const start=new Date('2026-03-08T00:30:00.000Z'),end=new Date('2026-03-08T02:30:00.000Z'),planStart=new Date('2026-03-08T00:00:00.000Z'),planEnd=new Date('2026-03-08T03:00:00.000Z'),now=new Date();
 await prisma.workOrder.update({where:{id:done.id},data:{status:'COMPLETED',lotNo:'P18-LOT-'+suffix,plannedStart:planStart,plannedEnd:planEnd,actualStart:start,actualEnd:end}});
 await prisma.workOrder.update({where:{id:active.id},data:{status:'IN_PROGRESS',lotNo:'P18-LOT-A-'+suffix,plannedStart:new Date(now.getTime()-3600000),plannedEnd:new Date(now.getTime()+3600000),actualStart:new Date(now.getTime()-1800000),actualEnd:null}});
 await prisma.workOrder.update({where:{id:zero.id},data:{status:'COMPLETED',plannedStart:start,plannedEnd:start,actualStart:start,actualEnd:start}});
 await prisma.productionResult.create({data:{operationId:operations[done.id].id,goodQty:8,defectQty:2,defectCode:'P18-SYNTH',note:'Synthetic production history'}});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function login(user,dest){page=await browser.newPage({viewport:{width:1365,height:900}});await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(dest));await page.getByPlaceholder('email@example.com').fill(user);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});}
 await login('p18-manager',leadRoute);
 await check('P18-01 completed WO lead time uses absolute timestamps and remains per-WO',async()=>{
  await page.getByRole('heading',{name:'Lead Time 분석'}).waitFor({timeout:8000});const rows=page.locator('tbody tr[data-wo-id]');await page.locator('tr[data-wo-id="'+done.id+'"]').waitFor({timeout:8000});assert.equal(await rows.count(),3);
  const row=page.locator('tr[data-wo-id="'+done.id+'"]');await row.getByText('완료 2.00시간 (120분)',{exact:true}).waitFor({timeout:5000});await row.getByText('3.00시간 (180분)',{exact:true}).waitFor({timeout:5000});const running=page.locator('tr[data-wo-id="'+active.id+'"]');await running.getByText(/^진행 중 경과 /).waitFor({timeout:5000});await running.getByText('기간 데이터 없음\/오류',{exact:true}).count().then(n=>assert.equal(n,0));
  const zeroRow=page.locator('tr[data-wo-id="'+zero.id+'"]');await zeroRow.getByText('기간 데이터 없음/오류',{exact:true}).waitFor({timeout:5000});assert.notEqual(await row.getAttribute('data-wo-id'),await running.getAttribute('data-wo-id'));
 });
 await check('P18-02 search and status filters handle no rows and keep units per work order',async()=>{
  await page.getByPlaceholder('WO 번호 · 품목').fill('P18-NO-MATCH');await page.getByText('조회 조건에 맞는 작업지시가 없습니다.',{exact:true}).waitFor({timeout:5000});await page.getByPlaceholder('WO 번호 · 품목').fill('P18-I-'+suffix);await page.locator('tr[data-wo-id="'+done.id+'"]').waitFor({timeout:5000});
  await page.getByLabel('상태 필터').selectOption('IN_PROGRESS');await page.locator('tr[data-wo-id="'+active.id+'"]').waitFor({timeout:5000});assert.equal(await page.locator('tbody tr[data-wo-id]').count(),1);
 });
 await check('P18-03 production history uses actual LOT trace and reported result',async()=>{
  await page.goto(web.origin+historyRoute);await page.getByPlaceholder('LOT-… 또는 WO-…').fill('P18-LOT-'+suffix);await page.getByRole('button',{name:/P18-LOT-/}).click({timeout:8000});
  await page.getByText('LOT 계보: P18-LOT-'+suffix,{exact:true}).waitFor({timeout:7000});await page.getByText('생산실적',{exact:true}).waitFor({timeout:5000});await page.getByText(/양품 8/).waitFor({timeout:7000});await page.getByText(/불량 2/).waitFor({timeout:7000});
 });
 await check('P18-04 viewer reads history but cannot report production results',async()=>{
  await page.context().close();await login('p18-viewer',historyRoute);let writes=0;page.on('request',r=>{if(r.url().includes('/api/')&&['POST','PATCH','DELETE'].includes(r.method()))writes++});await page.goto(web.origin+historyRoute);await page.getByPlaceholder('LOT-… 또는 WO-…').fill('P18-LOT-'+suffix);await page.getByRole('button',{name:/P18-LOT-/}).click({timeout:8000});await page.getByText(/양품 8/).waitFor({timeout:7000});await page.getByText(/불량 2/).waitFor({timeout:7000});
  assert.equal(writes,0,'viewer history inquiry must issue no write API requests');const denied=await req('POST','/operations/'+operations[done.id].id+'/results',{goodQty:1,defectQty:0},viewer);assert.equal(denied.status,403);
 });
 console.log(JSON.stringify(results));if(results.some(x=>!x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
