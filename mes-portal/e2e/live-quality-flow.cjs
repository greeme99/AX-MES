/* Actual browser + production-policy MES API and isolated synthetic PostgreSQL. */
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const path=require('node:path');
const {chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid'),api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000'),web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');
for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');const setupSecret=process.env.SETUP_ADMIN_SECRET;assert.ok(setupSecret);
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));
const prisma=new PrismaClient();let browser,page,admin,quality;
const {createBadgeFixture}=require(path.join(process.env.MES_API_DIR,'test/badge-fixture.cjs'));let badge;
const password=randomUUID(),results=[];
const menu=(cat,id)=>'/menu/'+encodeURIComponent(cat)+'?screen='+id;
const qc=menu('제조품질','mfgq-001'),ncr=menu('제조품질','mfgq-ncr-001'),trace=menu('설비','eqp-040');
async function req(method,p,body,token=admin,headers={}){
 if(method==='POST'&&badge)body=await badge.prepare(p,body,token);
 const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:r.status,data:await r.json()};
}
async function good(method,p,body,token,headers){const r=await req(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,message:r.data.message}));return r.data?.statusCode&&r.data?.data?r.data.data:r.data;}
async function check(id,fn){try{await fn();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false});console.log('FAIL',id,String(e).slice(0,550))}}
async function fixture(label,complete=false){
 const item=await prisma.item.create({data:{itemCode:'QC-'+label,name:'Synthetic '+label,itemType:'PRODUCT'}});
 const wc=await prisma.workCenter.create({data:{code:'QC-'+label,name:'QC Center'}});
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'QC',operationName:'검사 '+label,workCenterId:wc.id}]}}});
 const po=await prisma.productionOrder.create({data:{erpOrderNo:'QC-'+label,itemId:item.id,planQty:80,dueDate:new Date(Date.now()+86400000),status:'RELEASED',customer:'Synthetic'}});
 const created=await good('POST','/production-orders/'+po.id+'/work-orders',{qty:80});const wo=created.workOrders[0];
 await good('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'});const ops=await good('GET','/operations/by-work-order/'+wo.id);
 const op=ops[0];await good('PATCH','/operations/'+op.id+'/status',{status:'IN_PROGRESS'});
 await good('POST','/operations/'+op.id+'/results',{goodQty:72,defectQty:8});
 if(complete){await good('PATCH','/operations/'+op.id+'/status',{status:'COMPLETED'});await good('PATCH','/work-orders/'+wo.id+'/status',{status:'COMPLETED'});}
 return {wo:await prisma.workOrder.findUnique({where:{id:wo.id}}),op};
}
async function login(user,destination){
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(destination));
 await page.getByPlaceholder('email@example.com').fill(user);await page.locator('form input[type=password]').fill(password);
 await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});
}
async function openInspection(wo,op){
 await page.goto(web.origin+qc);
 const select=page.locator('main select').first();await select.locator('option[value="'+wo.id+'"]').waitFor({state:'attached',timeout:8000});await select.selectOption(wo.id);
 await page.getByRole('button',{name:'검사 등록',exact:true}).click();
 await page.locator('select').last().locator('option[value="'+op.id+'"]').waitFor({state:'attached',timeout:8000});
 await page.locator('select').last().selectOption(op.id);
}
async function fillQuantities(inspected,passed){
 const nums=page.locator('input[type=number]');await nums.nth(0).fill(String(inspected));await nums.nth(1).fill(String(passed));
}
async function fresh(){if(page)await page.context().close();page=await browser.newPage({viewport:{width:1365,height:900}})}
(async()=>{
 assert.equal((await req('GET','/work-orders')).status,401);
 admin=(await good('POST','/auth/setup',{username:'quality-admin',password,name:'Synthetic admin',email:'qc-admin@example.invalid'},null,{'x-setup-admin-secret':setupSecret})).token;
 badge=createBadgeFixture(()=>prisma,async body=>{const r=await req('POST','/operators/badge-pin/verify',body);return {status:r.status,data:r.data?.data??r.data}});
 const roles=await good('GET','/roles');
 for(const code of ['QUALITY','VIEWER'])await good('POST','/users',{username:code.toLowerCase(),name:code,email:code.toLowerCase()+'@example.invalid',password,roleId:roles.find(r=>r.code===code).id});
 quality=(await good('POST','/auth/login',{username:'quality',password},null)).token;
 const target=await fixture('TARGET'),done=await fixture('DONE',true),held=await fixture('HELD');
 await good('PATCH','/work-orders/'+held.wo.id+'/status',{status:'ON_HOLD',reason:'Synthetic quality hold'});
 const unrelated=await good('POST','/ncr',{workOrderId:held.wo.id,operationId:held.op.id,defectType:'PROCESS',defectQty:2,description:'Unrelated synthetic hold NCR'},quality);
 await good('POST','/inspections',{operationId:done.op.id,inspectionType:'FINAL',inspectedQty:80,passQty:72,failQty:8,result:'FAIL',note:'Historical inspection'},quality);
 await check('QC-00 concurrent NCR creation uses unique numbers for the current business date',async()=>{
  const created=await Promise.all([
   good('POST','/ncr',{workOrderId:held.wo.id,operationId:held.op.id,defectType:'PROCESS',defectQty:1,description:'Synthetic concurrent NCR A',disposition:'REWORK'},quality),
   good('POST','/ncr',{workOrderId:held.wo.id,operationId:held.op.id,defectType:'PROCESS',defectQty:1,description:'Synthetic concurrent NCR B',disposition:'REWORK'},quality),
  ]);
  assert.notEqual(created[0].id,created[1].id);
  assert.notEqual(created[0].ncrNumber,created[1].ncrNumber);
  assert.ok(created.every(item=>/^NCR-\d{8}-\d{4,}$/.test(item.ncrNumber)));
  const persisted=await prisma.nonConformanceReport.findMany({where:{id:{in:created.map(item=>item.id)}},select:{ncrNumber:true,reportedBy:true}});
  assert.equal(persisted.length,2);
  assert.equal(new Set(persisted.map(item=>item.ncrNumber)).size,2);
  assert.ok(persisted.every(item=>item.reportedBy==='quality'));
 });

 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 await fresh();await login('quality',qc);
 await check('QC-01 require explicit WO and include completed WO history',async()=>{
  await page.getByRole('button',{name:'검사 등록',exact:true}).waitFor({timeout:8000});
  assert.equal(await page.getByRole('button',{name:'검사 등록',exact:true}).isEnabled(),false);
  const sel=page.locator('main select').first();await sel.locator('option[value="'+done.wo.id+'"]').waitFor({state:'attached',timeout:6000});
  await sel.selectOption(done.wo.id);await page.getByRole('row').filter({hasText:done.wo.woNumber}).filter({hasText:'Historical inspection'}).waitFor({timeout:6000});
 });
 await check('QC-02 excessive pass quantity rejected before network',async()=>{
  await openInspection(target.wo,target.op);await fillQuantities(10,11);
  let sent=0;const watch=r=>{if(r.url().endsWith('/api/inspections')&&r.method()==='POST')sent++};page.on('request',watch);
  try{await page.getByRole('button',{name:'판정 등록'}).click();await page.getByText('합격수량은 검사수량을 초과할 수 없습니다.',{exact:true}).waitFor({timeout:3000});assert.equal(sent,0);assert.equal(await prisma.inspection.count({where:{operationId:target.op.id}}),0);}
  finally{page.off('request',watch)}
 });
 await check('QC-03 decimal quantities conserve 0.3=0.1+0.2 and persist',async()=>{
  await openInspection(target.wo,target.op);await fillQuantities(0.3,0.1);
  let response=page.waitForResponse(r=>r.url().endsWith('/api/inspections')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'판정 등록'}).click();assert.equal((await response).status(),201);
  const row=await prisma.inspection.findFirst({where:{operationId:target.op.id,inspectedQty:0.3}});assert.ok(row);assert.equal(Number(row.failQty),0.2);
 });
 await check('QC-04 main failed inspection persists 80/72/8 in selected operation',async()=>{
  await openInspection(target.wo,target.op);await fillQuantities(80,72);
  await page.getByRole('button',{name:'불합격',exact:true}).last().click();
  await page.getByPlaceholder('불량 내용, 처리 방법 등').fill('Synthetic quality reject');
  const response=page.waitForResponse(r=>r.url().endsWith('/api/inspections')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'판정 등록'}).click();assert.equal((await response).status(),201);
  const row=await prisma.inspection.findFirst({where:{operationId:target.op.id,note:'Synthetic quality reject'}});assert.ok(row);assert.equal(row.result,'FAIL');assert.equal(Number(row.failQty),8);
 });
 if(!await prisma.inspection.findFirst({where:{operationId:target.op.id,result:'FAIL'}}))await good('POST','/inspections',{operationId:target.op.id,inspectionType:'IN_PROCESS',inspectedQty:80,passQty:72,failQty:8,result:'FAIL'},quality);
 let report;
 await check('QC-05 NCR explicitly links same WO and failed operation',async()=>{
  await page.route(/\/api\/work-orders\?.*status=ON_HOLD/,async route=>{await new Promise(r=>setTimeout(r,400));await route.continue()});
  await page.goto(web.origin+ncr);await page.getByRole('button',{name:'NCR 등록',exact:true}).click({timeout:10000});
  const sel=page.locator('select').first();await sel.locator('option[value="'+target.wo.id+'"]').waitFor({state:'attached',timeout:8000});
  await sel.locator('option[value="'+held.wo.id+'"]').waitFor({state:'attached',timeout:8000});await sel.selectOption(target.wo.id);
  assert.ok(await page.locator('select').count()>=2,'NCR operation selector is missing');
  const op=page.locator('select').nth(1);await op.locator('option[value="'+target.op.id+'"]').waitFor({state:'attached',timeout:8000});await op.selectOption(target.op.id);
  await page.locator('input[type=number]').fill('8');await page.getByPlaceholder('부적합 내용, 발생 경위 등을 입력하세요...').fill('Synthetic linked quality NCR');
  const saved=page.waitForResponse(r=>r.url().endsWith('/api/ncr')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'NCR 등록',exact:true}).last().click();assert.equal((await saved).status(),201);
  report=await prisma.nonConformanceReport.findFirst({where:{workOrderId:target.wo.id,description:'Synthetic linked quality NCR'}});assert.ok(report);assert.equal(report.operationId,target.op.id);assert.equal(Number(report.defectQty),8);
 });
 if(!report)report=await good('POST','/ncr',{workOrderId:target.wo.id,operationId:target.op.id,defectType:'PROCESS',defectQty:8,description:'Synthetic linked quality NCR',disposition:'REWORK'},quality);
 await check('QC-06 LOT trace shows persisted inspection and matching NCR',async()=>{
  await page.goto(web.origin+trace);await page.getByPlaceholder('LOT-… 또는 WO-…').fill(target.wo.lotNo);
  await page.getByRole('button',{name:new RegExp(target.wo.lotNo)}).click({timeout:8000});
  await page.getByRole('button',{name:/검사 TARGET/}).waitFor({timeout:6000});
  await page.getByText(report.ncrNumber,{exact:true}).waitFor({timeout:5000});
  const body=await page.locator('main').innerText();assert.match(body,/Synthetic linked quality NCR/);assert.match(body,/불합격/);
  assert.ok(!body.includes(done.wo.woNumber));assert.ok(!body.includes(unrelated.ncrNumber));
 });
 await check('QC-07 viewer can read quality but cannot create inspection or NCR',async()=>{
  await fresh();await login('viewer',qc);
  const btn=page.getByRole('button',{name:'검사 등록',exact:true});await btn.waitFor({timeout:8000});
  const select=page.locator('main select').first();await select.locator('option[value="'+target.wo.id+'"]').waitFor({state:'attached',timeout:8000});await select.selectOption(target.wo.id);assert.equal(await btn.isEnabled(),false);
  await page.goto(web.origin+ncr);const n=page.getByRole('button',{name:'NCR 등록',exact:true});await n.waitFor();assert.equal(await n.isEnabled(),false);
  const viewer=(await good('POST','/auth/login',{username:'viewer',password},null)).token;
  assert.equal((await req('POST','/inspections',{operationId:target.op.id,inspectionType:'IN_PROCESS',inspectedQty:1,passQty:1,result:'PASS'},viewer)).status,403);
 });
 await check('Batch7 exact WO scan finds an inspection target beyond the first 50 without changing quality rows',async()=>{
  const before=await prisma.inspection.count();
  const rows=Array.from({length:75},(_,i)=>({woNumber:`QC-B7-${i}-${randomUUID().slice(0,8)}`,itemId:target.wo.itemId,status:'RELEASED',plannedQty:1,
    plannedStart:new Date(Date.now()-86400000),plannedEnd:new Date(Date.now()+86400000),priority:1}));
  await prisma.workOrder.createMany({data:rows});
  const first=await good('GET','/work-orders?limit=50');
  assert.equal(first.data.some(wo=>wo.id===target.wo.id),false);
  await fresh();await login('quality',qc);
  const scan=page.getByRole('textbox',{name:'검사 작업지시 바코드'});
  await scan.fill(target.wo.woNumber);await scan.press('Enter');
  await page.getByRole('status').getByText(`${target.wo.woNumber} 선택됨`).waitFor({timeout:7000});
  const select=page.locator('main select').first();assert.equal(await select.inputValue(),target.wo.id);
  await page.getByRole('button',{name:'검사 등록',exact:true}).click();
  await page.locator('select').last().locator('option[value="'+target.op.id+'"]').waitFor({state:'attached',timeout:7000});
  await page.getByRole('button',{name:'취소',exact:true}).click();
  await scan.fill('QC-NO-SUCH-WO');await scan.press('Enter');
  await page.getByRole('status').getByText(/조회 실패/).waitFor({timeout:7000});
  assert.equal(await select.inputValue(),target.wo.id);
  let delayed=false;
  await page.route('**/api/work-orders/by-number/**',async route=>{delayed=true;await new Promise(r=>setTimeout(r,500));await route.continue()});
  await scan.fill(target.wo.woNumber);await scan.press('Enter');
  await page.waitForTimeout(100);assert.equal(delayed,true);
  await select.selectOption(first.data[0].id);
  await page.waitForTimeout(700);assert.equal(await select.inputValue(),first.data[0].id);
  await page.unroute('**/api/work-orders/by-number/**');
  assert.equal(await prisma.inspection.count(),before);
 });
 await check('Batch8 inspection operation code scan selects only an exact code',async()=>{
  const before=await prisma.inspection.count();
  await fresh();await login('quality',qc);
  const wo=page.getByRole('textbox',{name:'검사 작업지시 바코드'});
  await wo.fill(target.wo.woNumber);await wo.press('Enter');
  await page.getByRole('status').getByText(`${target.wo.woNumber} 선택됨`).waitFor({timeout:7000});
  await page.getByRole('button',{name:'검사 등록',exact:true}).click();
  const operation=page.locator('select').last();
  await operation.locator('option[value="'+target.op.id+'"]').waitFor({state:'attached',timeout:7000});
  const scan=page.getByRole('textbox',{name:'검사 공정 코드 바코드'});
  await scan.fill('UNKNOWN');await scan.press('Enter');
  await page.getByRole('status').getByText(/없는 공정 코드/).waitFor();
  assert.equal(await operation.inputValue(),'');
  await scan.fill('QC');await scan.press('Enter');
  await page.getByRole('status').getByText('QC / SEQ 1 검사 공정 선택됨').waitFor();
  assert.equal(await operation.inputValue(),target.op.id);
  await scan.fill('UNKNOWN');await scan.press('Enter');
  await page.getByRole('status').getByText(/없는 공정 코드/).waitFor();
  assert.equal(await operation.inputValue(),target.op.id);
  assert.equal(await prisma.inspection.count(),before);
 });
 console.log(JSON.stringify(results));if(results.some(x=>!x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
