/* P20 MRP/material data inquiry E2E: synthetic only. */
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),path=require('node:path'),{chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL),api=new URL(process.env.NEXT_PUBLIC_API_URL),web=new URL(process.env.BASE_URL);for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false');
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client')),prisma=new PrismaClient();let browser,page;const password=randomUUID(),results=[];
const menu=(cat,id)=>'/menu/'+encodeURIComponent(cat)+'?screen='+id;
async function req(method,p,body,token,headers={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return{status:r.status,data:await r.json()}}
async function good(method,p,body,token,headers){const r=await req(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,data:r.data}));return r.data?.statusCode&&r.data?.data?r.data.data:r.data}
async function check(id,fn){try{await fn();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false,error:String(e).slice(0,500)});console.error('FAIL',id,String(e).slice(0,500))}}
(async()=>{
 const setup=await good('POST','/auth/setup',{username:'p20-admin',name:'P20 synthetic admin',email:'p20-admin@example.invalid',password},null,{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET});
 const roles=await good('GET','/roles',undefined,setup.token);for(const code of ['MANAGER','VIEWER'])await good('POST','/users',{username:'p20-'+code.toLowerCase(),name:'P20 '+code,email:'p20-'+code.toLowerCase()+'@example.invalid',password,roleId:roles.find(r=>r.code===code).id},setup.token);
 const manager=(await good('POST','/auth/login',{username:'p20-manager',password},null)).token,viewer=(await good('POST','/auth/login',{username:'p20-viewer',password},null)).token;
 const suffix=randomUUID().slice(0,8),wc=await prisma.workCenter.create({data:{code:'P20-'+suffix,name:'P20 synthetic center'}});
 const ea=await prisma.item.create({data:{itemCode:'P20-SEMI-EA-'+suffix,name:'P20 semi EA',itemType:'SEMI_PRODUCT',unit:'EA'}});
 const kg=await prisma.item.create({data:{itemCode:'P20-SEMI-KG-'+suffix,name:'P20 semi KG',itemType:'SEMI_PRODUCT',unit:'KG'}});
 const parent=await prisma.item.create({data:{itemCode:'P20-PROD-'+suffix,name:'P20 synthetic finished item',itemType:'PRODUCT',unit:'EA'}});
 const component=await prisma.item.create({data:{itemCode:'P20-COMP-'+suffix,name:'P20 synthetic component',itemType:'COMPONENT',unit:'EA'}});
 await prisma.inventoryStock.createMany({data:[
  {itemId:ea.id,locationCode:'P20-WH-A',lotNo:'P20-A1-'+suffix,qtyOnHand:10,qtyAllocated:2,unitCode:'EA'},
  {itemId:ea.id,locationCode:'P20-WH-B',lotNo:'P20-A2-'+suffix,qtyOnHand:5,qtyAllocated:1,unitCode:'EA'},
  {itemId:kg.id,locationCode:'P20-WH-C',lotNo:'P20-K1-'+suffix,qtyOnHand:1.5,qtyAllocated:0.5,unitCode:'KG'},
 ]});
 const bom=await prisma.bom.create({data:{parentItemId:parent.id,version:'P20-1',isActive:true,lines:{create:[{sequence:1,componentItemId:component.id,quantity:2.5,scrapRate:0.02}]}}});
 const routing=await prisma.routing.create({data:{itemId:parent.id,version:'P20-1',isActive:true,steps:{create:[{sequence:1,operationCode:'P20-CUT',operationName:'P20 cutting',workCenterId:wc.id,standardTimeMin:3.5},{sequence:2,operationCode:'P20-ASSY',operationName:'P20 assembly',workCenterId:wc.id,standardTimeMin:7}]}}});
 const stocks=await good('GET','/inventory/stocks',undefined,manager),semi=stocks.filter(x=>x.itemType==='SEMI_PRODUCT'&&x.itemCode.startsWith('P20-SEMI-'));
 assert.equal(semi.length,3);assert.equal(semi.filter(x=>x.unitCode==='EA').reduce((a,x)=>a+x.qtyOnHand,0),15);assert.equal(semi.filter(x=>x.unitCode==='KG').reduce((a,x)=>a+x.qtyOnHand,0),1.5);
 const bomApi=await good('GET','/boms/'+bom.id,undefined,manager),routingApi=await good('GET','/routings/'+routing.id,undefined,manager),tact=await good('GET','/kpi/tact-time',undefined,manager);
 assert.equal(bomApi.lines.length,1);assert.equal(Number(bomApi.lines[0].quantity),2.5);assert.equal(routingApi.steps.length,2);assert.deepEqual(routingApi.steps.map(x=>Number(x.standardTimeMin)),[3.5,7]);assert.ok(Array.isArray(tact));
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function login(user,dest){page=await browser.newPage({viewport:{width:1365,height:900}});await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(dest));await page.getByPlaceholder('email@example.com').fill(user);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000})}
 await login('p20-manager',menu('물류','log-090'));
 await check('P20-01 semi stock consolidates same item/unit only and keeps empty search',async()=>{
  await page.getByRole('heading',{name:'반제품 재고 통합 관리'}).waitFor({timeout:8000});
  const eaRow=page.locator('tr[data-item-id="'+ea.id+'"]'),kgRow=page.locator('tr[data-item-id="'+kg.id+'"]');await eaRow.waitFor({timeout:7000});await kgRow.waitFor({timeout:7000});assert.equal(await page.locator('tbody tr').count(),2);await eaRow.getByText('15',{exact:true}).waitFor();await kgRow.getByText('1.5',{exact:true}).waitFor();await eaRow.getByText('EA',{exact:true}).waitFor();await kgRow.getByText('KG',{exact:true}).waitFor();
  await page.getByLabel('반제품 검색').fill('P20-NO-MATCH');await page.getByText('조건에 맞는 반제품 재고가 없습니다.',{exact:true}).waitFor({timeout:5000});
 });
 await check('P20-02 process information and BOM screens use persisted routing/BOM relationships',async()=>{
  await page.goto(web.origin+menu('MRM','mrm-031'));await page.getByRole('heading',{name:'공정 기준정보'}).waitFor({timeout:8000});await page.getByText('P20-PROD-'+suffix).waitFor({timeout:7000});
  await page.goto(web.origin+menu('MRM','mrm-032'));await page.getByRole('heading',{name:'BOM 설계'}).waitFor({timeout:8000});const bomRow=page.getByRole('button').filter({hasText:'P20-PROD-'+suffix});await bomRow.waitFor({timeout:7000});await bomRow.click();await page.getByText('P20-COMP-'+suffix).waitFor({timeout:7000});await page.getByText('2.500',{exact:true}).waitFor({timeout:5000});
 });
 await check('P20-03 standard time uses RoutingStep values, not planned logistics dates',async()=>{
  await page.goto(web.origin+menu('MRM','mrm-033'));await page.getByRole('heading',{name:'작업표준시간'}).waitFor({timeout:8000});await page.getByText('P20-CUT').waitFor({timeout:7000});await page.getByText('3.5',{exact:true}).waitFor({timeout:5000});await page.getByText('P20-ASSY').waitFor({timeout:7000});await page.getByText('7.0',{exact:true}).waitFor({timeout:5000});
 });
 await check('P20-04 viewer reads all four screens without mutation requests',async()=>{
  await page.context().close();await login('p20-viewer',menu('물류','log-090'));let writes=0;page.on('request',r=>{if(r.url().includes('/api/')&&['POST','PATCH','DELETE'].includes(r.method()))writes++});
  for(const [cat,id,heading] of [['물류','log-090','반제품 재고 통합 관리'],['MRM','mrm-031','공정 기준정보'],['MRM','mrm-032','BOM 설계'],['MRM','mrm-033','작업표준시간']]){await page.goto(web.origin+menu(cat,id));await page.getByRole('heading',{name:heading}).waitFor({timeout:8000})}
  assert.equal(writes,0,'viewer inquiry must make no mutating API request');assert.equal((await req('POST','/inventory/movements',{itemId:ea.id,locationCode:'P20-WH-A',movementType:'RECEIPT',qty:1},viewer)).status,403);
 });
 console.log(JSON.stringify(results));if(results.some(x=>!x.pass))process.exitCode=1
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
