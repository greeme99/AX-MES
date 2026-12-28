/* Actual strict MES browser and fresh local synthetic PostgreSQL. */
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const path=require('node:path');
const {chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid'),api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000'),web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');
for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');const setupSecret=process.env.SETUP_ADMIN_SECRET;assert.ok(setupSecret);
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));
const prisma=new PrismaClient();let browser,page,admin,operator;
const password=randomUUID(),results=[];
const route='/menu/'+encodeURIComponent('생산')+'?screen=mes-mat-001';
async function req(method,p,body,token=admin,headers={}){
 const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:r.status,data:await r.json()};
}
async function good(method,p,body,token,headers){const r=await req(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,message:r.data.message}));return r.data?.statusCode&&r.data?.data?r.data.data:r.data;}
async function check(id,fn){try{await fn();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false});console.log('FAIL',id,String(e).slice(0,500))}}
async function makeWo(label){
 const product=await prisma.item.create({data:{itemCode:'P-'+label,name:'Synthetic '+label,itemType:'PRODUCT'}});
 return prisma.workOrder.create({data:{woNumber:'WO-MAT-'+label,itemId:product.id,plannedQty:10,plannedStart:new Date(),plannedEnd:new Date(Date.now()+86400000),status:'RELEASED'}});
}
async function material(code){return prisma.item.create({data:{itemCode:code,name:'Synthetic '+code,itemType:'RAW_MATERIAL',unit:'KG'}})}
async function login(user){
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(route));
 await page.getByPlaceholder('email@example.com').fill(user);await page.locator('form input[type=password]').fill(password);
 await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});
}
async function fresh(){if(page)await page.context().close();page=await browser.newPage({viewport:{width:1365,height:900}})}
async function selectWo(wo){
 const sel=page.locator('main select').first();await sel.locator('option[value="'+wo.id+'"]').waitFor({state:'attached',timeout:8000});await sel.selectOption(wo.id);
}
const row=code=>page.getByRole('row').filter({hasText:code});
(async()=>{
 assert.equal((await req('GET','/material-inputs')).status,401);
 admin=(await good('POST','/auth/setup',{username:'material-admin',password,name:'Synthetic admin',email:'material-admin@example.invalid'},null,{'x-setup-admin-secret':setupSecret})).token;
 const roles=await good('GET','/roles');
 for(const code of ['OPERATOR','VIEWER','MANAGER'])await good('POST','/users',{username:code.toLowerCase(),name:code,email:code.toLowerCase()+'@example.invalid',password,roleId:roles.find(r=>r.code===code).id});
 operator=(await good('POST','/auth/login',{username:'operator',password},null)).token;
 const target=await makeWo('TARGET'),other=await makeWo('OTHER');
 const a=await material('MAT-PARTIAL'),b=await material('MAT-DECIMAL'),c=await material('MAT-OTHER');
 const receipt=await good('POST','/inventory/movements',{itemId:a.id,locationCode:'WH-A',lotNo:'MAT-L1',movementType:'RECEIPT',qty:100});
 await good('POST','/material-inputs',{workOrderId:target.id,materialId:b.id,plannedQty:0.123456,actualQty:0.123456,lotNo:'MAT-L2'},operator);
 await good('POST','/material-inputs',{workOrderId:other.id,materialId:c.id,plannedQty:7,actualQty:0},operator);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 await fresh();page.setDefaultTimeout(8000);await login('operator');await selectWo(target);await row('MAT-DECIMAL').waitFor({timeout:8000});
 await check('MAT-UI-01 operator registers partial actual; progress not labeled unissued',async()=>{
  await page.getByRole('button',{name:'자재 추가'}).click();
  await page.locator('select').last().locator('option[value="'+a.id+'"]').waitFor({state:'attached',timeout:8000});await page.locator('select').last().selectOption(a.id);
  const inputs=page.locator('input[type=number]');await inputs.nth(0).fill('10');await inputs.nth(1).fill('2.5');await page.getByPlaceholder('예: MAT-LOT-2025-001').fill('MAT-L1');
  const saved=page.waitForResponse(r=>r.url().endsWith('/api/material-inputs')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'등록',exact:true}).click();assert.equal((await saved).status(),201);
  await row('MAT-PARTIAL').waitFor({timeout:8000});
  const actual=await prisma.materialInput.findFirst({where:{workOrderId:target.id,materialId:a.id}});assert.equal(Number(actual.actualQty),2.5);
  assert.match(await row('MAT-PARTIAL').innerText(),/진행 \(25%\)/);
  await page.getByText('1/2 완료 (50%)',{exact:true}).waitFor({timeout:6000});
 });
 let record=await prisma.materialInput.findFirst({where:{workOrderId:target.id,materialId:a.id}});
 if(!record){const result=await good('POST','/material-inputs',{workOrderId:target.id,materialId:a.id,plannedQty:10,actualQty:2.5,lotNo:'MAT-L1'},operator);record=result;}
 await page.goto(web.origin+route);await selectWo(target);await row('MAT-PARTIAL').waitFor({timeout:8000});
 await check('MAT-UI-02 six-decimal quantity displayed losslessly',async()=>{
  await row('MAT-DECIMAL').waitFor();const cells=await row('MAT-DECIMAL').locator('td').allTextContents();
  assert.equal(cells[2],'0.123456');assert.equal(cells[3],'0.123456');
 });
 await check('MAT-UI-03 blank edit cannot silently clear existing actual quantity',async()=>{
  await row('MAT-PARTIAL').getByRole('button',{name:'투입',exact:true}).click();
  await row('MAT-PARTIAL').locator('input[type=number]').fill('');
  let writes=0;const watch=r=>{if(r.url().includes('/api/material-inputs/')&&r.method()==='PATCH')writes++};page.on('request',watch);
  try{await row('MAT-PARTIAL').getByRole('button',{name:'저장',exact:true}).click();await page.getByText('실투입량을 정확히 입력하세요(0 이상, 소수점 이하 최대 6자리).',{exact:true}).waitFor({timeout:3000});assert.equal(writes,0);assert.equal(Number((await prisma.materialInput.findUnique({where:{id:record.id}})).actualQty),2.5)}
  finally{page.off('request',watch)}
 });
 // Independent following case: reset baseline test mutation if any, reload.
 await good('PATCH','/material-inputs/'+record.id,{actualQty:2.5,lotNo:'MAT-L1'},operator);
 await page.goto(web.origin+route);await selectWo(target);await row('MAT-PARTIAL').waitFor({timeout:8000});
 await check('MAT-UI-04 complete kitting and explicit LOT correction persist',async()=>{
  await row('MAT-PARTIAL').getByRole('button',{name:'투입',exact:true}).click();
  await row('MAT-PARTIAL').locator('input[type=number]').fill('10');await row('MAT-PARTIAL').getByPlaceholder('LOT 번호').fill('');
  const saved=page.waitForResponse(r=>r.url().endsWith('/material-inputs/'+record.id)&&r.request().method()==='PATCH');
  await row('MAT-PARTIAL').getByRole('button',{name:'저장',exact:true}).click();assert.equal((await saved).status(),200);
  await page.getByText('2/2 완료 (100%)',{exact:true}).waitFor({timeout:8000});
  const actual=await prisma.materialInput.findUnique({where:{id:record.id}});assert.equal(Number(actual.actualQty),10);assert.equal(actual.lotNo,null);
 });
 await check('MAT-UI-05 faster WO selection cannot be overwritten by delayed prior data',async()=>{
  await selectWo(other);await row('MAT-OTHER').waitFor({timeout:8000});
  await page.route(u=>u.pathname.includes('/material-inputs')&&(u.searchParams.get('workOrderId')===target.id||u.pathname.endsWith('/kitting-status/'+target.id)),async r=>{await new Promise(resolve=>setTimeout(resolve,900));await r.continue()});
  const request=page.waitForRequest(r=>r.url().includes('/material-inputs?workOrderId='+target.id));
  await selectWo(target);await request;await selectWo(other);await row('MAT-OTHER').waitFor({timeout:8000});await page.waitForTimeout(1400);
  assert.equal(await row('MAT-PARTIAL').count(),0);assert.equal(await row('MAT-OTHER').count(),1);
 });
 await check('MAT-UI-06 explicit warehouse boundary, stock balance unchanged',async()=>{
  await page.getByText('자재투입 기록이며 재고 차감은 별도 입출고 처리입니다.',{exact:true}).waitFor({timeout:3000});
  assert.equal(Number((await prisma.inventoryStock.findUnique({where:{id:receipt.id}})).qtyOnHand),100);
  assert.equal(await prisma.stockMovement.count({where:{stockId:receipt.id}}),1);
 });
 await check('MAT-UI-07 viewer and manager without material permission cannot mutate',async()=>{
  for(const user of ['viewer','manager']){
   await fresh();await login(user);await selectWo(target);await row('MAT-PARTIAL').waitFor({timeout:8000});
   assert.equal(await page.getByRole('button',{name:'자재 추가'}).isEnabled(),false);
   assert.equal(await row('MAT-PARTIAL').getByRole('button',{name:'투입',exact:true}).isEnabled(),false);
   const tok=(await good('POST','/auth/login',{username:user,password},null)).token;
   assert.equal((await req('PATCH','/material-inputs/'+record.id,{actualQty:0},tok)).status,403);
  }
 });
 await check('Batch2 scan and server search select WOs beyond first 100 without auto-select or writes',async()=>{
  const early=Array.from({length:105},(_,i)=>({woNumber:`WO-MAT-B2-${String(i).padStart(3,'0')}-${randomUUID().slice(0,8)}`,
   itemId:target.itemId,plannedQty:1,plannedStart:new Date(Date.now()-86400000),plannedEnd:new Date(Date.now()+86400000),priority:1,status:'RELEASED'}));
  await prisma.workOrder.createMany({data:early});
  const first=await good('GET','/work-orders?limit=100');
  assert.ok(!first.data.some(wo=>wo.id===target.id),'target must be outside the first page');
  await fresh();await login('operator');
  await page.getByText('작업지시를 스캔하거나 명시적으로 선택하세요.').waitFor({timeout:8000});
  assert.equal(await page.getByRole('button',{name:'자재 추가'}).isEnabled(),false);
  const scan=page.getByRole('textbox',{name:'자재투입 작업지시 바코드'});
  await scan.fill(target.woNumber);await scan.press('Enter');
  await page.getByRole('status').getByText(`${target.woNumber} 선택됨`).waitFor({timeout:8000});
  await row('MAT-PARTIAL').waitFor({timeout:8000});
  await scan.fill('WO-B2-NOT-FOUND');await scan.press('Enter');
  await page.locator('[role=status].text-red-900').waitFor({timeout:8000});
  await row('MAT-PARTIAL').waitFor();
  await page.getByRole('searchbox',{name:'작업지시 목록 검색'}).fill(other.woNumber);
  const selector=page.getByRole('combobox',{name:'작업지시 선택'});
  await selector.locator(`option[value="${other.id}"]`).waitFor({state:'attached',timeout:8000});
  await selector.selectOption(other.id);await row('MAT-OTHER').waitFor({timeout:8000});
  assert.equal(await row('MAT-PARTIAL').count(),0);
  assert.equal(await prisma.materialInput.count({where:{workOrderId:target.id,materialId:a.id}}),1);
  assert.equal(Number((await prisma.inventoryStock.findUnique({where:{id:receipt.id}})).qtyOnHand),100);
 });
 await check('Batch4 exact material LOT trace scans, disambiguates, pages and stays read-only',async()=>{
  const lot='MAT-B4-'+randomUUID().slice(0,8);
  await good('POST','/material-inputs',{workOrderId:target.id,materialId:a.id,plannedQty:1,actualQty:1,lotNo:lot},operator);
  await good('POST','/material-inputs',{workOrderId:other.id,materialId:a.id,plannedQty:1,actualQty:1,lotNo:lot},operator);
  await good('POST','/material-inputs',{workOrderId:target.id,materialId:c.id,plannedQty:1,actualQty:0,lotNo:lot},operator);
  await fresh();await login('operator');
  const woScan=page.getByRole('textbox',{name:'자재투입 작업지시 바코드'});
  await woScan.fill(target.woNumber);await woScan.press('Enter');
  await row('MAT-PARTIAL').first().waitFor({timeout:8000});
  const lotScan=page.getByRole('textbox',{name:'자재 LOT 바코드'});
  await lotScan.fill(lot);await lotScan.press('Enter');
  const panel=page.getByRole('region',{name:'자재 LOT 역추적'});
  await panel.getByText('현재 기록 2건',{exact:false}).waitFor({timeout:8000});
  assert.equal(await panel.getByRole('row').count(),3);
  assert.equal(await panel.getByText(other.woNumber).count(),1);
  await lotScan.fill('UNKNOWN-LOT');await lotScan.press('Enter');
  await panel.getByRole('alert').getByText('선택한 작업지시에 이 LOT의 실투입 기록이 없습니다.').waitFor();
  assert.equal(await panel.getByText('현재 기록 2건',{exact:false}).count(),0);
  await good('POST','/material-inputs',{workOrderId:target.id,materialId:b.id,plannedQty:1,actualQty:1,lotNo:lot},operator);
  await page.getByRole('button',{name:'새로고침'}).click();
  await page.getByRole('button',{name:`MAT-DECIMAL ${lot} 역추적`}).waitFor({timeout:8000});
  await lotScan.fill(lot);await lotScan.press('Enter');
  await panel.getByRole('alert').getByText('같은 LOT 번호가 여러 품목에 기록됐습니다. 아래 품목 행에서 직접 역조회하세요.').waitFor();
  await page.getByRole('button',{name:`MAT-PARTIAL ${lot} 역추적`}).click();
  await panel.getByText('현재 기록 2건',{exact:false}).waitFor({timeout:8000});
  const stock=await prisma.inventoryStock.findUnique({where:{id:receipt.id}});
  assert.equal(Number(stock.qtyOnHand),100);
  await woScan.fill(other.woNumber);await woScan.press('Enter');
  await page.getByRole('status').getByText(`${other.woNumber} 선택됨`).waitFor({timeout:8000});
  await row('MAT-OTHER').last().waitFor();
  assert.equal(await panel.getByText('현재 기록 2건',{exact:false}).count(),0);
  await fresh();await login('viewer');
  const viewScan=page.getByRole('textbox',{name:'자재투입 작업지시 바코드'});
  await viewScan.fill(target.woNumber);await viewScan.press('Enter');
  await row('MAT-PARTIAL').first().waitFor();
  await page.getByRole('textbox',{name:'자재 LOT 바코드'}).fill(lot);
  await page.getByRole('textbox',{name:'자재 LOT 바코드'}).press('Enter');
  await page.getByRole('region',{name:'자재 LOT 역추적'}).getByRole('alert').waitFor();
  assert.equal(await page.getByRole('button',{name:'자재 추가'}).isEnabled(),false);
 });
 await check('Batch5 viewer sees current BOM gaps, overlap and absence without changing stock',async()=>{
  const path='/material-inputs/bom-reference/'+target.id;
  const viewer=(await good('POST','/auth/login',{username:'viewer',password},null)).token;
  assert.equal((await req('GET',path,undefined,viewer)).status,200);
  const before=await prisma.materialInput.count({where:{workOrderId:target.id}});
  await prisma.bom.create({data:{parentItemId:target.itemId,version:'B5-1',effectiveFrom:new Date(Date.now()-86400000),lines:{create:[{sequence:1,componentItemId:a.id,quantity:1},{sequence:2,componentItemId:c.id,quantity:1}]}}});
  const panel=page.getByRole('region',{name:'BOM 참고 대조'});
  await panel.getByRole('button',{name:'BOM 참고 조회'}).click();
  await panel.getByText('현재 BOM 버전 B5-1',{exact:false}).waitFor({timeout:8000});
  await panel.getByText('참고 BOM에 없는 실투입 기록 1종',{exact:false}).waitFor({timeout:8000});
  await panel.getByText('실투입 기록이 없는 참고 BOM 구성품 1종',{exact:false}).waitFor();
  await panel.getByText('MAT-DECIMAL',{exact:false}).waitFor();
  await panel.getByText('MAT-OTHER',{exact:false}).waitFor();
  await prisma.bom.create({data:{parentItemId:target.itemId,version:'B5-2',effectiveFrom:new Date(Date.now()-3600000),lines:{create:[{sequence:1,componentItemId:b.id,quantity:1}]}}});
  await panel.getByRole('button',{name:'BOM 참고 조회'}).click();
  await panel.getByText('유효기간이 겹치는 활성 BOM이 있습니다. 비교 불가.').waitFor({timeout:8000});
  assert.equal(await panel.getByText('현재 BOM 버전 B5-1',{exact:false}).count(),0);
  const scan=page.getByRole('textbox',{name:'자재투입 작업지시 바코드'});
  await scan.fill(other.woNumber);await scan.press('Enter');
  await page.getByRole('status').getByText(`${other.woNumber} 선택됨`).waitFor({timeout:8000});
  assert.equal(await panel.getByText('유효기간이 겹치는 활성 BOM이 있습니다. 비교 불가.').count(),0);
  await panel.getByRole('button',{name:'BOM 참고 조회'}).click();
  await panel.getByText('조회 시점에 유효한 활성 BOM이 없습니다. 비교 불가.').waitFor({timeout:8000});
  assert.equal(await prisma.materialInput.count({where:{workOrderId:target.id}}),before);
  assert.equal(Number((await prisma.inventoryStock.findUnique({where:{id:receipt.id}})).qtyOnHand),100);
  assert.equal(await page.getByRole('button',{name:'자재 추가'}).isEnabled(),false);
 });
 console.log(JSON.stringify(results));if(results.some(x=>!x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
