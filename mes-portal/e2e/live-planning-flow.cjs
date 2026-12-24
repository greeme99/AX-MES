/* Browser on actual production-policy Nest API + disposable local PostgreSQL only. */
const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');const path=require('node:path');const {chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid'),api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000'),web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');
for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.ok(process.env.SETUP_ADMIN_SECRET);
process.env.TZ='Asia/Seoul';
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));const prisma=new PrismaClient();let browser,page,admin;
const password=randomUUID(),results=[];const route=id=>'/menu/'+encodeURIComponent('생산')+'?screen='+id;
async function req(method,p,body,token=admin,headers={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()}}
async function good(method,p,body,token,headers){const r=await req(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,message:r.data.message}));return r.data?.statusCode&&r.data?.data?r.data.data:r.data;}
async function check(id,fn){try{await fn();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false});console.log('FAIL',id,String(e).slice(0,500))}}
const row=id=>page.getByRole('row').filter({hasText:id});


(async()=>{
 admin=(await good('POST','/auth/setup',{username:'plan-admin',password,name:'Synthetic admin',email:'plan-admin@example.invalid'},null,{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET})).token;
 const roles=await good('GET','/roles');await good('POST','/users',{username:'viewer',password,name:'Viewer',email:'viewer@example.invalid',roleId:roles.find(x=>x.code==='VIEWER').id});
 const item=async(code,type,unit)=>prisma.item.create({data:{itemCode:code,name:'Synthetic '+code,itemType:type,unit}});
 const fg=await item('P8-FG','PRODUCT','EA'),part=await item('P8-PART','COMPONENT','EA'),kg=await item('P8-KG','SEMI_PRODUCT','KG');
 const wc=await prisma.workCenter.create({data:{code:'P8-WC',name:'Synthetic center'}});
 const routing=await prisma.routing.create({data:{itemId:fg.id,version:'1',steps:{create:[{sequence:1,operationCode:'A',operationName:'Assembly',standardTimeMin:1,workCenterId:wc.id},{sequence:9,operationCode:'B',operationName:'Final',standardTimeMin:1,workCenterId:wc.id}]}},include:{steps:{orderBy:{sequence:'asc'}}}});
 const day=new Date();day.setHours(12,0,0,0);const end=new Date(day);end.setHours(23,59,0,0);
 const wo=(id,item,extra={})=>prisma.workOrder.create({data:{woNumber:id,itemId:item.id,plannedQty:10,plannedStart:day,plannedEnd:end,status:'PLANNED',...extra}});
 await prisma.workOrder.createMany({data:Array.from({length:105},(_,i)=>({woNumber:'P8-BULK-'+i,itemId:part.id,plannedQty:1,plannedStart:day,plannedEnd:end,status:'PLANNED',priority:1}))});
 await wo('P8-WEIGHT',kg,{plannedQty:2.125,completedQty:1.125,status:'COMPLETED',priority:9});
 await wo('P8-CANCEL',part,{status:'CANCELLED',plannedQty:999});
 const w=await wo('P8-FINAL',fg,{status:'COMPLETED',routingId:routing.id});
 const now=new Date(Date.now()-1000),start=new Date(now.getTime()-600000);
 const ops=[];for (const step of routing.steps) ops.push(await prisma.operation.create({data:{workOrderId:w.id,routingStepId:step.id,workCenterId:wc.id,sequence:step.sequence,status:'COMPLETED',plannedQty:10,actualQty:8,defectQty:2,startedAt:start,completedAt:now}}));
 for(const [i,o] of ops.entries()) await prisma.productionResult.create({data:{operationId:o.id,goodQty:i===0?100:8,defectQty:2,reportedAt:now}});
 const kgw=await wo('P8-KG-RESULT',kg,{status:'COMPLETED',plannedQty:2,completedQty:1.125});
 const kgop=await prisma.operation.create({data:{workOrderId:kgw.id,workCenterId:wc.id,sequence:1,status:'COMPLETED',plannedQty:2,actualQty:1.125,defectQty:0.125,startedAt:start,completedAt:now}});
 await prisma.productionResult.create({data:{operationId:kgop.id,goodQty:1.125,defectQty:0.125,reportedAt:now}});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});page=await browser.newPage({viewport:{width:1365,height:900}});page.setDefaultTimeout(9000);
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(route('prod-010')));await page.getByPlaceholder('email@example.com').fill('viewer');await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});
 await check('PLAN-UI-01 same day full population and server search beyond first page',async()=>{
  await page.getByRole('button',{name:'오늘',exact:true}).click();await page.getByText('검색 결과 109건',{exact:false}).waitFor();
  await page.getByPlaceholder('WO/품목/LOT 검색').fill('P8-WEIGHT');await row('P8-WEIGHT').waitFor();assert.equal(await row('P8-BULK').count(),0);
 });
 await check('PLAN-UI-02 component plan scope and unit-specific aggregate',async()=>{
  await page.goto(web.origin+route('prod-011'));await page.getByText('부품·반제품 작업지시 기준 (MRP 자동 산출 아님)').waitFor();
  await page.getByRole('button',{name:'오늘',exact:true}).click();await page.getByText('검색 결과 108건',{exact:false}).waitFor();await page.getByText('105 EA',{exact:true}).waitFor();await page.getByText('4.125 KG',{exact:true}).waitFor();
  await page.getByPlaceholder('WO/품목/LOT 검색').fill('P8-FG');await page.getByText('해당 기간에 작업지시가 없습니다').waitFor();
 });
 await check('PLAN-UI-03 tact real API + correct initial analysis view and search',async()=>{
  await page.goto(web.origin+route('prod-020'));await row('P8-FG').first().waitFor();assert.match(await row('P8-FG').first().innerText(),/1\.00/);
  await page.goto(web.origin+route('prod-021'));await page.getByRole('heading',{name:'Tact Time 실적분석'}).last().waitFor();await page.getByText('P8-FG',{exact:true}).first().waitFor();
  await page.getByPlaceholder('품목코드 · 품목명 · 공정코드 검색').fill('NO_MATCH_P8');await page.getByText('분석할 데이터가 없습니다').waitFor();
 });
 await check('PLAN-UI-04 production actual final operation only, heterogeneous units not merged',async()=>{
  await page.goto(web.origin+route('prod-030'));await row('P8-FG').waitFor();const t=await row('P8-FG').innerText();assert.match(t,/10 EA/);assert.doesNotMatch(t,/110/);
  await page.getByText('10 EA',{exact:true}).first().waitFor();await page.getByText('1.25 KG',{exact:true}).first().waitFor();
  await page.getByPlaceholder('품목코드 · 품목명 검색').fill('P8-KG');await row('P8-KG').waitFor();assert.equal(await row('P8-FG').count(),0);assert.match(await row('P8-KG').innerText(),/10\.00%/);
 });
 console.log(JSON.stringify(results));if(results.some(r=>!r.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
