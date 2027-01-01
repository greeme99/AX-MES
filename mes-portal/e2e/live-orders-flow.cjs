/* Browser on actual production-policy Nest API + disposable local PostgreSQL only. */
const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');const path=require('node:path');const {chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid'),api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000'),web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');
for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.ok(process.env.SETUP_ADMIN_SECRET);
process.env.TZ='Asia/Seoul';
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));const prisma=new PrismaClient();let browser,page,admin;
const {createBadgeFixture}=require(path.join(process.env.MES_API_DIR,'test/badge-fixture.cjs'));let badge;
const password=randomUUID(),results=[];const route=id=>'/menu/'+encodeURIComponent('수요계획')+'?screen='+id;
async function req(method,p,body,token=admin,headers={}){if(method==='POST'&&badge)body=await badge.prepare(p,body,token);const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()}}
async function good(method,p,body,token,headers){const r=await req(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,message:r.data.message}));return r.data?.statusCode&&r.data?.data?r.data.data:r.data;}
async function check(id,fn){try{await fn();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false});console.log('FAIL',id,String(e).slice(0,500))}}
const row=id=>page.getByRole('row').filter({hasText:id});

(async()=>{
 admin=(await good('POST','/auth/setup',{username:'orders-admin',password,name:'Synthetic admin',email:'orders-admin@example.invalid'},null,{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET})).token;
 badge=createBadgeFixture(()=>prisma,async body=>{const r=await req('POST','/operators/badge-pin/verify',body);return {status:r.status,data:r.data?.data??r.data}});
 const roles=await good('GET','/roles');await good('POST','/users',{username:'viewer',password,name:'Viewer',email:'viewer@example.invalid',roleId:roles.find(x=>x.code==='VIEWER').id});
 const item=await prisma.item.create({data:{itemCode:'ERP-P7-ITEM',name:'Synthetic product',itemType:'PRODUCT',unit:'EA'}});
 const wc=await prisma.workCenter.create({data:{code:'P7-WC',name:'Synthetic center'}});
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:{sequence:1,operationCode:'A',operationName:'Assembly',workCenterId:wc.id}}}});
 await good('POST','/integration/erp/orders/sync',{requestId:'P7-UI-SYNC',orders:[{erpOrderNo:'P7-TARGET',productCode:item.itemCode,planQty:100.125,dueDate:'2099-01-05',customer:'Synthetic target'}]});
 const po=await prisma.productionOrder.findUniqueOrThrow({where:{erpOrderNo:'P7-TARGET'}});
 await prisma.productionOrder.createMany({data:Array.from({length:205},(_,i)=>({erpOrderNo:'P7-BULK-'+i,itemId:item.id,planQty:1,dueDate:new Date('2099-01-01'),status:'RECEIVED'}))});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function login(username,viewport){const p=await browser.newPage({viewport});p.setDefaultTimeout(8000);await p.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(route('scm-ord-001')));await p.getByPlaceholder('email@example.com').fill(username);await p.locator('form input[type=password]').fill(password);await p.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await p.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});return p}
 page=await login('orders-admin',{width:1365,height:900});
 await check('PO-UI-01 server search beyond first 200 rows, date and status filter',async()=>{
  await page.getByPlaceholder('오더/품목/고객 검색').fill('P7-TARGET');
  await page.getByLabel('납기 시작일').fill('2099-01-05');await page.getByLabel('납기 종료일').fill('2099-01-05');
  await page.getByRole('button',{name:'수신',exact:true}).click();await row('P7-TARGET').waitFor();assert.equal(await row('P7-BULK').count(),0);
  await page.getByRole('button',{name:'완료',exact:true}).click();await page.getByText('조건에 맞는 생산오더가 없습니다.').waitFor();
  await page.getByRole('button',{name:'전체',exact:true}).click();await row('P7-TARGET').waitFor();
 });
 await check('PO-UI-02 partial allocation and remaining quantity persist',async()=>{
  await page.getByPlaceholder('오더/품목/고객 검색').fill('P7-TARGET');await row('P7-TARGET').click();
  await page.getByRole('button',{name:'계획로 전이'}).click();await page.getByRole('button',{name:'배포로 전이'}).click();
  await page.getByLabel('작업지시 수량').fill('101');await page.getByRole('button',{name:'작업지시 생성',exact:true}).click();await page.getByText(/양수이며 잔량 이하/).waitFor();assert.equal(await prisma.workOrder.count({where:{productionOrderId:po.id}}),0);
  await page.getByLabel('작업지시 수량').fill('40.125');await page.getByRole('button',{name:'작업지시 생성',exact:true}).click();
  await page.getByText('60 EA',{exact:true}).waitFor();assert.equal(await prisma.workOrder.count({where:{productionOrderId:po.id}}),1);
  await page.getByRole('button',{name:'잔량으로 작업지시 생성'}).click();
  await page.getByText('0 EA',{exact:true}).waitFor();assert.equal(await prisma.workOrder.count({where:{productionOrderId:po.id}}),2);
  assert.equal(await page.getByRole('button',{name:'잔량으로 작업지시 생성'}).isEnabled(),false);
 });
 await check('PO-UI-03 refresh selected order after external work order progress',async()=>{
  const wo=await prisma.workOrder.findFirstOrThrow({where:{productionOrderId:po.id},orderBy:{createdAt:'asc'}});
  await good('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'});
  const ops=await good('GET','/operations/by-work-order/'+wo.id);await good('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'});await good('POST','/operations/'+ops[0].id+'/results',{goodQty:10,defectQty:0});await good('PATCH','/operations/'+ops[0].id+'/status',{status:'COMPLETED'});
  assert.equal((await good('GET','/production-orders/'+po.id)).completedQty,10);
  await page.getByRole('button',{name:'새로고침'}).click();await page.getByText('10 (10%)',{exact:true}).waitFor();
 });
 await check('PO-UI-04 viewer and mobile detail without write access or synthetic ERP insert',async()=>{
  page=await login('viewer',{width:600,height:850});await page.getByPlaceholder('오더/품목/고객 검색').fill('P7-BULK-204');await row('P7-BULK-204').click();
  await page.getByRole('heading',{name:'P7-BULK-204'}).waitFor();await page.getByText('1 EA',{exact:true}).first().waitFor();assert.equal(await page.getByRole('button',{name:'잔량으로 작업지시 생성'}).isEnabled(),false);
  assert.equal(await page.getByRole('button',{name:/ERP.*동기화/}).isEnabled(),false);
 });
 await check('PO-UI-05 analysis menu read-only even for admin',async()=>{
  page=await login('orders-admin',{width:1365,height:900});await page.goto(web.origin+route('scm-ord-002'));
  await page.getByRole('heading',{name:'수주 대비 납기 분석'}).waitFor();await page.getByPlaceholder('오더/품목/고객 검색').fill('P7-BULK-204');await row('P7-BULK-204').click();
  assert.equal(await page.getByRole('button',{name:'잔량으로 작업지시 생성'}).isEnabled(),false);assert.equal(await page.getByRole('button',{name:/ERP.*동기화/}).isEnabled(),false);
 });
 console.log(JSON.stringify(results));if(results.some(r=>!r.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
