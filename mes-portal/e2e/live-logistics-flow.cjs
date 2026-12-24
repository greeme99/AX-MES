/* Browser on actual production-policy Nest API + disposable local PostgreSQL only. */
const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');const path=require('node:path');const {chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid'),api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000'),web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');
for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.ok(process.env.SETUP_ADMIN_SECRET);
process.env.TZ='Asia/Seoul';
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));const prisma=new PrismaClient();let browser,page,admin;
const password=randomUUID(),results=[];const route=id=>'/menu/'+encodeURIComponent('물류')+'?screen='+id;
const day=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return d};
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
async function req(method,p,body,token=admin,headers={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()}}
async function good(method,p,body,token,headers){const r=await req(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,message:r.data.message}));return r.data?.statusCode&&r.data?.data?r.data.data:r.data;}
async function check(id,fn){try{await fn();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false});console.log('FAIL',id,String(e).slice(0,500))}}
const row=id=>page.getByRole('row').filter({hasText:id});
(async()=>{
 admin=(await good('POST','/auth/setup',{username:'logistics-admin',password,name:'Synthetic admin',email:'logistics-admin@example.invalid'},null,{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET})).token;
 const roles=await good('GET','/roles');await good('POST','/users',{username:'viewer',password,name:'Viewer',email:'viewer@example.invalid',roleId:roles.find(x=>x.code==='VIEWER').id});
 const ea=await prisma.item.create({data:{itemCode:'FG-EA',name:'Synthetic finished goods',itemType:'PRODUCT',unit:'EA'}});
 const kg=await prisma.item.create({data:{itemCode:'FG-KG',name:'Synthetic weight item',itemType:'PRODUCT',unit:'KG'}});
 const today=day(0),yesterday=day(-1),date=dateKey(yesterday);
 await prisma.shipment.createMany({data:Array.from({length:105},(_,i)=>({shipmentId:'TODAY-'+String(i).padStart(3,'0'),shipDate:today,customer:'Synthetic bulk',itemId:ea.id,plannedQty:1,shippedQty:0.5,progressRate:50,status:'PARTIAL'}))});
 await prisma.shipment.create({data:{shipmentId:'TODAY-WEIGHT',shipDate:today,customer:'Weight',itemId:kg.id,plannedQty:2,shippedQty:1.125,progressRate:56.25,status:'PARTIAL'}});
 await prisma.shipment.create({data:{shipmentId:'SHIP-TARGET',shipDate:yesterday,customer:'Target Customer',itemId:ea.id,lotId:'LOT-FG-TARGET',palletId:'PAL-TARGET',plannedQty:100,shippedQty:60,progressRate:60.001,status:'PARTIAL',delayReason:'Synthetic remaining 40'}});
 const move=(id,status,type,extra={})=>({moveId:id,moveDate:yesterday,sourceLocation:'WH-FG',targetLocation:'PACK',itemId:ea.id,lotId:'LOT-FG-TARGET',qty:2.125,uom:'EA',moveType:type,status,automationFlag:false,...extra});
 await prisma.logisticsMove.createMany({data:[move('MV-REQ','Requested','완제품입고'),move('MV-ASG','Assigned','자재불출'),move('MV-TRANS','InTransit','WIP이동'),move('MV-LATE','Delayed','출하피킹'),move('MV-DONE','Completed','완제품입고',{automationFlag:true}),move('MV-UPPER','COMPLETED','INBOUND',{automationFlag:true})]});
 await prisma.logisticsMove.createMany({data:Array.from({length:105},(_,i)=>move('MV-BULK-'+String(i).padStart(3,'0'),'Completed','완제품입고',{moveDate:today}))});
 const receipt=await good('POST','/inventory/movements',{itemId:ea.id,locationCode:'WH-FG',lotNo:'LOT-FG-TARGET',movementType:'RECEIPT',qty:100});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});page=await browser.newPage({viewport:{width:1365,height:900}});page.setDefaultTimeout(10000);
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(route('log-030')));await page.getByPlaceholder('email@example.com').fill('viewer');await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});
 await check('LOG-UI-01 server search finds old partial shipment beyond page, with exact date/status',async()=>{
  await page.getByPlaceholder('출하번호·고객사·품목코드').fill('Target Customer');
  await page.getByLabel('시작일').fill(date);await page.getByLabel('종료일').fill(date);await page.getByLabel('출하 상태').selectOption('PARTIAL');
  await row('SHIP-TARGET').waitFor({timeout:8000});const t=await row('SHIP-TARGET').innerText();assert.match(t,/60\.0%/);assert.match(t,/Synthetic remaining 40/);assert.equal(await row('TODAY-').count(),0);
 });
 await check('LOG-UI-02 today authoritative count and distinct-unit totals, no summed unlike units',async()=>{
  await page.goto(web.origin+route('log-045'));
  await page.getByText('오늘 출하 예정 (106건)',{exact:false}).waitFor({timeout:8000});
  await page.getByText('52.5 / 105 EA',{exact:true}).waitFor({timeout:6000});await page.getByText('1.125 / 2 KG',{exact:true}).waitFor({timeout:6000});
  assert.equal(await page.getByText('단위별',{exact:true}).count()>0,true);
 });
 await check('LOG-UI-03 pallet tracking real pallet/lot shipment record, no placeholder',async()=>{
  await page.goto(web.origin+route('log-062'));
  await page.getByText('Pallet Tracking',{exact:false}).first().waitFor({timeout:8000});
  await page.getByPlaceholder('출하번호·고객사·품목코드·Pallet·LOT').fill('PAL-TARGET');
  await row('SHIP-TARGET').waitFor({timeout:8000});
  assert.match(await row('SHIP-TARGET').innerText(),/PAL-TARGET/);assert.match(await row('SHIP-TARGET').innerText(),/LOT-FG-TARGET/);
 });
 await check('LOG-UI-04 processing queue includes all known raw statuses, delayed/assigned visible',async()=>{
  await page.goto(web.origin+route('log-010'));
  for(const id of ['MV-REQ','MV-ASG','MV-TRANS','MV-LATE'])await row(id).waitFor({timeout:8000});
  assert.match(await row('MV-ASG').innerText(),/배정/);assert.match(await row('MV-LATE').innerText(),/지연/);assert.equal(await row('MV-DONE').count(),0);
 });
 await check('LOG-UI-05 in/out and history server search include old completed movement',async()=>{
  await page.goto(web.origin+route('log-011'));await page.getByPlaceholder('이동번호·품목코드·위치').fill('MV-DONE');
  await row('MV-DONE').waitFor({timeout:8000});assert.match(await row('MV-DONE').innerText(),/입고/);
  await page.goto(web.origin+route('log-012'));await page.getByText('이동지시 이력',{exact:false}).first().waitFor({timeout:8000});
  await page.getByPlaceholder('이동번호·품목코드·위치').fill('MV-LATE');await row('MV-LATE').waitFor({timeout:8000});
  assert.match(await row('MV-LATE').innerText(),/출하피킹/);
 });
 await check('LOG-UI-06 finished goods stock visible and shipment reads do not change ledger',async()=>{
  await page.goto(web.origin+route('log-060'));await page.getByText('FG-EA',{exact:true}).waitFor({timeout:8000});
  assert.equal(await page.getByRole('button',{name:'입출고 등록'}).isEnabled(),false);
  assert.equal(Number((await prisma.inventoryStock.findUnique({where:{id:receipt.id}})).qtyOnHand),100);
  assert.equal(await prisma.stockMovement.count({where:{stockId:receipt.id}}),1);
 });
 console.log(JSON.stringify(results));if(results.some(r=>!r.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
