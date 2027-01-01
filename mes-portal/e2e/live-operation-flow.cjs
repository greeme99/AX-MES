/* Actual portal + API + synthetic local PostgreSQL only. Never use a live MES. */
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {chromium}=require('playwright');
const path=require('node:path');
const {createBadgeFixture}=require(path.join(process.env.MES_API_DIR,'test/badge-fixture.cjs'));
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid');
assert.ok(['localhost','127.0.0.1'].includes(db.hostname)&&db.pathname==='/mes_e2e');
assert.equal(process.env.MES_E2E,'1');
const web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');
const api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000');
for(const u of [web,api])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));
const prisma=new PrismaClient();
const password=randomUUID();let token,browser,page;
let badge;
async function request(method,p,body){
 if(method==='POST' && badge) body=await badge.prepare(p,body,token);
 const response=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await response.json();assert.ok(response.ok,JSON.stringify({status:response.status,path:p,data}));return data?.statusCode&&data?.data?data.data:data;
}
async function fixture(label,started){
 const item=await prisma.item.create({data:{itemCode:'E2E-'+label,name:'Synthetic '+label,itemType:'PRODUCT'}});
 const wc=await prisma.workCenter.create({data:{code:'E2E-'+label,name:'센터 '+label}});
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'A',operationName:'조립 '+label,workCenterId:wc.id},{sequence:7,operationCode:'B',operationName:'검사 '+label,workCenterId:wc.id,isInspection:true}]}}});
 const po=await prisma.productionOrder.create({data:{erpOrderNo:'E2E-'+label,itemId:item.id,planQty:100,dueDate:new Date(Date.now()+86400000),status:'RELEASED',customer:'Synthetic'}});
 const created=await request('POST','/production-orders/'+po.id+'/work-orders',{qty:100});const wo=created.workOrders[0];
 await request('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'});
 const ops=await request('GET','/operations/by-work-order/'+wo.id);
 if(started){await request('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'});
 // More than the API's three most recent result rows; cumulative totals must be used.
 for(let i=0;i<4;i++)await request('POST','/operations/'+ops[0].id+'/results',{goodQty:10,defectQty:1});}
 return {wo,op:ops[0],label};
}
const results=[];
async function check(id,f){try{await f();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false,error:String(e)});console.log('FAIL',id,String(e).slice(0,900))}}
const menu='/menu/'+encodeURIComponent('생산')+'?screen=mes-op-001';
async function openSelector(){await page.getByText('작업지시 선택…',{exact:true}).click();}
async function choose(wo){await openSelector();await page.getByRole('button',{name:new RegExp(wo.woNumber)}).click({timeout:6000});}
async function login(){
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(menu));
 await page.getByPlaceholder('email@example.com').fill('portal-e2e-admin');
 await page.locator('input[type=password]').fill(password);
 await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();
 await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});
 await page.getByText('작업지시 선택…',{exact:true}).waitFor({timeout:15000});
}
(async()=>{
 token=(await request('POST','/auth/setup',{username:'portal-e2e-admin',password,name:'Synthetic Portal Admin',email:'portal@example.invalid'})).token;
 badge=createBadgeFixture(()=>prisma,async body=>({status:201,data:await request('POST','/operators/badge-pin/verify',body)}));
 const released=await fixture('READY',false),active=await fixture('ACTIVE',true);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 page=await browser.newPage({viewport:{width:1365,height:900}});
 const pageErrors=[];page.on('pageerror',e=>{pageErrors.push(e.message);console.log('PAGE_ERROR',e.message)});
 page.on('response',r=>{if(r.url().startsWith(api.origin+'/api/')&&r.status()>=400)console.log('API_STATUS',r.status(),new URL(r.url()).pathname)});
 await login();
 await check('P3-01 released work order selectable and first operation startable',async()=>{
  await choose(released.wo);
  await page.getByText('조립 READY',{exact:true}).waitFor({timeout:5000});
  const btn=page.getByRole('button',{name:'진행중',exact:true}).first();await btn.click();
  await page.getByRole('button',{name:'실적입력'}).first().waitFor({timeout:5000});
  const row=await prisma.operation.findUnique({where:{id:released.op.id}});assert.equal(row.status,'IN_PROGRESS');
 });
 await page.goto(web.origin+menu);await page.getByText('작업지시 선택…',{exact:true}).waitFor();await choose(active.wo);
 await check('P3-02 actual operation name and work center',async()=>{
  await page.getByText('조립 ACTIVE',{exact:true}).waitFor({timeout:4000});
  await page.getByText('센터 ACTIVE',{exact:true}).first().waitFor({timeout:4000});
 });
 await check('P3-03 cumulative 40 good and 4 defect (not last three rows)',async()=>{
  const card=page.locator('main').getByText('실적입력',{exact:true}).first().locator('xpath=ancestor::div[contains(@class,"border rounded-lg")][1]');
  const data=await card.innerText();assert.match(data,/양품\s+40/);assert.match(data,/불량\s+4/);
 });
 await check('P3-04 selected defect code reaches DTO and persists, then refreshes totals',async()=>{
  await page.getByRole('button',{name:'실적입력'}).first().click();
  const modal=page.locator('input[type=number]');await modal.nth(0).fill('5');await modal.nth(1).fill('2');
  await page.locator('select').last().selectOption('SOLDER');
  await page.getByRole('textbox',{name:'개인 배지 사번'}).fill((await badge.worker()).employeeNo);
  await page.getByLabel('개인 PIN',{exact:true}).fill(badge.pin);
  const saved=page.waitForResponse(r=>r.url().endsWith('/results')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'실적 보고',exact:true}).click();const response=await saved;
  assert.equal(response.status(),201,await response.text());
  const row=await prisma.operation.findUnique({where:{id:active.op.id},include:{productionResults:true}});
  assert.equal(Number(row.actualQty),45);assert.equal(Number(row.defectQty),6);assert.ok(row.productionResults.some(r=>r.defectCode==='SOLDER'));
  const card=page.getByRole('button',{name:'실적입력'}).first().locator('xpath=ancestor::div[contains(@class,"border rounded-lg")][1]');
  await card.getByText('45',{exact:true}).waitFor({timeout:7000});
 });
 await check('Batch1 scan finds exact WO beyond first 30 and keeps previous selection on invalid input',async()=>{
  const source=await prisma.workOrder.findUniqueOrThrow({where:{id:released.wo.id}});
  const rows=Array.from({length:105},(_,i)=>({woNumber:`WO-B1-${String(i).padStart(3,'0')}-${randomUUID().slice(0,8)}`,itemId:source.itemId,
    status:'RELEASED',plannedQty:1,plannedStart:new Date(Date.now()-86400000),plannedEnd:new Date(Date.now()+86400000),priority:1}));
  await prisma.workOrder.createMany({data:rows});
  const firstPage=await request('GET','/work-orders?status=RELEASED&limit=30');
  assert.ok(!firstPage.data.some(wo=>wo.id===released.wo.id),'the target WO must be outside the first page');
  await page.goto(web.origin+menu);
  const scan=page.getByRole('textbox',{name:'작업지시 바코드'});
  await scan.fill(released.wo.woNumber);await scan.press('Enter');
  await page.getByRole('status').getByText(`${released.wo.woNumber} 선택됨`).waitFor({timeout:7000});
  await page.getByText('조립 READY',{exact:true}).waitFor({timeout:7000});
  await scan.fill('WO-NOT-FOUND');await scan.press('Enter');
  await page.getByRole('status').getByText(/조회|찾을 수 없|없습니다/).waitFor({timeout:7000});
  await page.getByText('조립 READY',{exact:true}).waitFor();
  const emptyNumber=await fetch(api.origin+'/api/work-orders/by-number/%20',{headers:{Authorization:'Bearer '+token}});
  assert.equal(emptyNumber.status,400);
  const closedNumber=`WO-B1-CLOSED-${randomUUID().slice(0,8)}`;
  await prisma.workOrder.create({data:{woNumber:closedNumber,itemId:source.itemId,status:'CANCELLED',plannedQty:1,
    plannedStart:new Date(),plannedEnd:new Date(Date.now()+86400000)}});
  await scan.fill(closedNumber);await scan.press('Enter');
  await page.getByRole('status').getByText(/실적 입력 대상 상태가 아닙니다/).waitFor({timeout:7000});
  await page.getByText('조립 READY',{exact:true}).waitFor();
  await page.goto(web.origin+menu);
  await openSelector();
  await page.getByPlaceholder('WO번호 또는 품목명…').fill(released.wo.woNumber);
  await page.getByRole('button',{name:new RegExp(released.wo.woNumber)}).click({timeout:7000});
  await page.getByText('조립 READY',{exact:true}).waitFor({timeout:7000});
  assert.equal((await prisma.workOrder.count({where:{id:released.wo.id}})),1);
 });
 await check('Batch3 exact operation code scan isolates one step and rejects unknown or ambiguous codes',async()=>{
  await page.goto(web.origin+menu);
  const woScan=page.getByRole('textbox',{name:'작업지시 바코드'});
  await woScan.fill(released.wo.woNumber);await woScan.press('Enter');
  await page.getByText('조립 READY',{exact:true}).waitFor({timeout:7000});
  const stepScan=page.getByRole('textbox',{name:'공정 코드 바코드'});
  await stepScan.fill('A');await stepScan.press('Enter');
  await page.getByRole('status').getByText('A / SEQ 1 공정 확인됨').waitFor({timeout:7000});
  assert.equal(await page.getByText('검사 READY',{exact:true}).count(),0);
  await stepScan.fill('UNKNOWN');await stepScan.press('Enter');
  await page.getByRole('status').getByText(/없는 공정 코드/).waitFor({timeout:7000});
  await page.getByText('조립 READY',{exact:true}).waitFor();
  await page.getByRole('button',{name:'전체 공정'}).click();
  await page.getByText('검사 READY',{exact:true}).waitFor();
  const steps=await prisma.operation.findMany({where:{workOrderId:released.wo.id},orderBy:{sequence:'asc'},select:{routingStepId:true}});
  assert.equal(steps.length,2);await prisma.routingStep.update({where:{id:steps[1].routingStepId},data:{operationCode:'A'}});
  await page.goto(web.origin+menu);
  await woScan.fill(released.wo.woNumber);await woScan.press('Enter');
  await page.getByText('검사 READY',{exact:true}).waitFor({timeout:7000});
  await stepScan.fill('A');await stepScan.press('Enter');
  await page.getByRole('status').getByText(/동일 코드 공정이 2건/).waitFor({timeout:7000});
  await page.getByText('조립 READY',{exact:true}).waitFor();await page.getByText('검사 READY',{exact:true}).waitFor();
  await woScan.fill(active.wo.woNumber);await woScan.press('Enter');
  await page.getByText('조립 ACTIVE',{exact:true}).waitFor({timeout:7000});
  await page.getByText('검사 ACTIVE',{exact:true}).waitFor();
  assert.equal(await prisma.productionResult.count({where:{operation:{workOrderId:released.wo.id}}}),0);
 });
 await check('Batch6 machine state evidence is advisory and does not invent a safe state',async()=>{
  const op=await prisma.operation.findUniqueOrThrow({where:{id:active.op.id}});
  const resultCountBefore=await prisma.productionResult.count({where:{operationId:op.id}});
  const machine=await prisma.machine.create({data:{machineCode:'B6-'+randomUUID().slice(0,8),name:'Synthetic SMT machine',workCenterId:op.workCenterId}});
  await prisma.operation.update({where:{id:op.id},data:{machineId:machine.id}});
  const open=await prisma.machineStatusLog.create({data:{machineId:machine.id,status:'DOWN',startedAt:new Date(Date.now()-60000)}});
  async function refresh(){await page.goto(web.origin+menu);await choose(active.wo);}
  await refresh();
  await page.getByRole('status').getByText(/고장 기록/).waitFor({timeout:7000});
  let rows=await request('GET','/operations/by-work-order/'+active.wo.id);
  assert.equal(rows[0].machine.statusHistory[0].status,'DOWN');
  await prisma.machineStatusLog.create({data:{machineId:machine.id,status:'RUNNING',startedAt:new Date()}});
  await refresh();await page.getByRole('status').getByText(/상태 기록 충돌/).waitFor({timeout:7000});
  rows=await request('GET','/operations/by-work-order/'+active.wo.id);
  assert.equal(rows[0].machine.statusHistory.length,2);
  await prisma.machineStatusLog.updateMany({where:{machineId:machine.id,endedAt:null},data:{endedAt:new Date()}});
  await prisma.machineStatusLog.create({data:{machineId:machine.id,status:'RUNNING',startedAt:new Date(Date.now()+86400000)}});
  await refresh();await page.getByRole('status').getByText(/현재 상태 기록 없음/).waitFor({timeout:7000});
  await prisma.machine.update({where:{id:machine.id},data:{isActive:false}});
  await refresh();await page.getByRole('status').getByText(/비활성 설비/).waitFor({timeout:7000});
  assert.equal(await prisma.productionResult.count({where:{operationId:op.id}}),resultCountBefore);
  assert.equal(await prisma.machineStatusLog.count({where:{machineId:machine.id}}),3);
 });
 console.log(JSON.stringify(results));if(results.some(x=>!x.pass)||pageErrors.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
