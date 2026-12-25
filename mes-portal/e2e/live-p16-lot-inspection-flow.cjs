/* P16 LOT inspection inquiry: real API + browser on isolated synthetic PostgreSQL. */
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const path=require('node:path');
const {chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid'),api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000'),web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');
for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false');const setupSecret=process.env.SETUP_ADMIN_SECRET;assert.ok(setupSecret);
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));const prisma=new PrismaClient();let browser,page,admin,quality,viewer;
const password=randomUUID(),results=[],route='/menu/'+encodeURIComponent('제조품질')+'?screen=mfgq-012';
async function req(method,p,body,token=admin,headers={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()};}
async function good(method,p,body,token,headers){const r=await req(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,message:r.data.message}));return r.data?.statusCode&&r.data?.data?r.data.data:r.data;}
async function check(id,fn){try{await fn();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false});console.log('FAIL',id,String(e).slice(0,450))}}
(async()=>{
 assert.equal((await req('GET','/work-orders/lot/search?q=private')).status,401);
 admin=(await good('POST','/auth/setup',{username:'p16-admin',name:'P16 synthetic admin',email:'p16-admin@example.invalid',password},null,{'x-setup-admin-secret':setupSecret})).token;
 const roles=await good('GET','/roles');for(const code of ['QUALITY','VIEWER'])await good('POST','/users',{username:'p16-'+code.toLowerCase(),name:'P16 '+code,email:'p16-'+code.toLowerCase()+'@example.invalid',password,roleId:roles.find(r=>r.code===code).id});
 quality=(await good('POST','/auth/login',{username:'p16-quality',password},null)).token;viewer=(await good('POST','/auth/login',{username:'p16-viewer',password},null)).token;
 const suffix=randomUUID().slice(0,8),item=await prisma.item.create({data:{itemCode:'P16-'+suffix,name:'Synthetic trace inspection',itemType:'PRODUCT'}}),wc=await prisma.workCenter.create({data:{code:'P16-'+suffix,name:'P16 inspection center'}});
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'P16-QC',operationName:'Final inspection '+suffix,workCenterId:wc.id}]}}});
 const po=await prisma.productionOrder.create({data:{erpOrderNo:'P16-'+suffix,itemId:item.id,planQty:10,dueDate:new Date(Date.now()+86400000),status:'RELEASED',customer:'Synthetic only'}}),order=await good('POST','/production-orders/'+po.id+'/work-orders',{qty:10}),wo=order.workOrders[0],lotNo='P16-LOT-'+suffix;
 await prisma.workOrder.update({where:{id:wo.id},data:{lotNo}});wo.lotNo=lotNo;
 await good('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'});const ops=await good('GET','/operations/by-work-order/'+wo.id),op=ops[0];assert.ok(op&&wo.lotNo);
 const saved=await good('POST','/inspections',{operationId:op.id,inspectionType:'OUTGOING',inspectedQty:10,passQty:8,failQty:2,result:'CONDITIONAL',note:'Synthetic shipment inspection'},quality);assert.ok(saved.id);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function login(user){page=await browser.newPage({viewport:{width:1365,height:900}});await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(route));await page.getByPlaceholder('email@example.com').fill(user);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});}
 async function lookup(text){await page.goto(web.origin+route);await page.getByText('LOT 검사결과 조회',{exact:true}).first().waitFor({timeout:10000});const input=page.getByPlaceholder('LOT-… 또는 WO-…');await input.fill(text);await page.getByRole('button',{name:new RegExp(text)}).click({timeout:8000});}
 await login('p16-quality');
 await check('P16-01 LOT selection shows persisted inspection and operation history only',async()=>{await lookup(wo.lotNo);await page.getByText('LOT 검사결과: '+wo.lotNo,{exact:true}).waitFor({timeout:7000});await page.getByText('Final inspection '+suffix,{exact:true}).waitFor({timeout:7000});await page.getByText('Synthetic shipment inspection',{exact:true}).waitFor({timeout:7000});await page.getByText('출하검사',{exact:true}).waitFor({timeout:7000});assert.equal(await page.getByText('공정 계보',{exact:true}).count(),0);assert.equal(await page.getByText('NCR 부적합 이력',{exact:false}).count(),0);});
 await check('P16-02 unknown LOT produces an empty result instead of stale prior data',async()=>{await page.getByPlaceholder('LOT-… 또는 WO-…').fill('P16-NOT-FOUND-'+suffix);await page.getByText('검색 결과 없음',{exact:true}).waitFor({timeout:5000});assert.equal(await page.getByText('Synthetic shipment inspection',{exact:true}).count(),0);});
 await check('P16-03 viewer can read inspection results and cannot mutate them',async()=>{await page.context().close();await login('p16-viewer');await lookup(wo.lotNo);await page.getByText('Synthetic shipment inspection',{exact:true}).waitFor({timeout:7000});const buttons=(await page.getByRole('button').allTextContents()).map(x=>x.trim());assert.equal(buttons.some(x=>['검사 등록','판정 등록','출하 중지','출하 해제'].includes(x)),false,JSON.stringify(buttons));const read=await req('GET','/work-orders/lot/search?q='+encodeURIComponent(wo.lotNo),undefined,viewer);assert.equal(read.status,200);});
 console.log(JSON.stringify(results));if(results.some(x=>!x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
