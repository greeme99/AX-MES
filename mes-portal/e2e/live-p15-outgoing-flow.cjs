/* P15 outgoing inspection E2E on isolated synthetic PostgreSQL. */
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const path=require('node:path');
const {chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid'),api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000'),web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');
for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false');
const setupSecret=process.env.SETUP_ADMIN_SECRET;assert.ok(setupSecret);
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));
const prisma=new PrismaClient();let browser,page,admin,quality,viewer;
const password=randomUUID(),results=[];
const route='/menu/'+encodeURIComponent('제조품질')+'?screen=mfgq-010';
async function req(method,p,body,token=admin,headers={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()};}
async function good(method,p,body,token,headers){const r=await req(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,message:r.data.message}));return r.data?.statusCode&&r.data?.data?r.data.data:r.data;}
async function check(id,fn){try{await fn();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false});console.log('FAIL',id,String(e).slice(0,500))}}
(async()=>{
 assert.equal((await req('GET','/work-orders')).status,401);
 admin=(await good('POST','/auth/setup',{username:'p15-admin',name:'P15 synthetic admin',email:'p15-admin@example.invalid',password},null,{'x-setup-admin-secret':setupSecret})).token;
 const roles=await good('GET','/roles');
 for(const code of ['QUALITY','VIEWER'])await good('POST','/users',{username:'p15-'+code.toLowerCase(),name:'P15 '+code,email:'p15-'+code.toLowerCase()+'@example.invalid',password,roleId:roles.find(r=>r.code===code).id});
 quality=(await good('POST','/auth/login',{username:'p15-quality',password},null)).token;
 viewer=(await good('POST','/auth/login',{username:'p15-viewer',password},null)).token;
 const suffix=randomUUID().slice(0,8),item=await prisma.item.create({data:{itemCode:'P15-'+suffix,name:'Synthetic outgoing inspection',itemType:'PRODUCT'}}),wc=await prisma.workCenter.create({data:{code:'P15-'+suffix,name:'P15 inspection center'}});
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'P15-QC',operationName:'Final outgoing inspection',workCenterId:wc.id}]}}});
 const po=await prisma.productionOrder.create({data:{erpOrderNo:'P15-'+suffix,itemId:item.id,planQty:10,dueDate:new Date(Date.now()+86400000),status:'RELEASED',customer:'Synthetic only'}});
 const order=await good('POST','/production-orders/'+po.id+'/work-orders',{qty:10}),wo=order.workOrders[0];
 await good('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'});
 const ops=await good('GET','/operations/by-work-order/'+wo.id),op=ops[0];assert.ok(op,'Released synthetic WO must include its routing operation');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 page=await browser.newPage({viewport:{width:1365,height:900}});
 async function login(tokenUser){await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(route));await page.getByPlaceholder('email@example.com').fill(tokenUser);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});}
 async function openForm(){await page.goto(web.origin+route);await page.getByRole('heading',{name:'출하검사 실시'}).waitFor({timeout:10000});const woSelect=page.locator('main select').first();await woSelect.locator('option[value="'+wo.id+'"]').waitFor({state:'attached',timeout:8000});await woSelect.selectOption(wo.id);const btn=page.getByRole('button',{name:'검사 등록',exact:true});await btn.click();const opSelect=page.locator('select').last();await opSelect.locator('option[value="'+op.id+'"]').waitFor({state:'attached',timeout:8000});await opSelect.selectOption(op.id);}
 await login('p15-quality');
 await check('P15-01 outgoing type is fixed and quantities persist to the chosen operation',async()=>{
  await openForm();assert.equal(await page.getByRole('button',{name:'출하검사',exact:true}).count(),0);
  const nums=page.locator('input[type=number]');await nums.nth(0).fill('10');await nums.nth(1).fill('8');
  const response=page.waitForResponse(r=>r.url().endsWith('/api/inspections')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'판정 등록'}).click();assert.equal((await response).status(),201);
  const row=await prisma.inspection.findFirst({where:{operationId:op.id}});assert.ok(row);assert.equal(row.inspectionType,'OUTGOING');assert.equal(Number(row.inspectedQty),10);assert.equal(Number(row.passQty),8);assert.equal(Number(row.failQty),2);assert.equal(row.result,'CONDITIONAL');
  await page.getByRole('row').filter({hasText:wo.woNumber}).filter({hasText:'출하검사'}).waitFor({timeout:5000});
 });
 await check('P15-02 pass quantity above inspected quantity is rejected without a request',async()=>{
  await openForm();const nums=page.locator('input[type=number]');await nums.nth(0).fill('4');await nums.nth(1).fill('5');let sent=0;
  const watch=r=>{if(r.url().endsWith('/api/inspections')&&r.method()==='POST')sent++;};page.on('request',watch);
  try{await page.getByRole('button',{name:'판정 등록'}).click();await page.getByText('합격수량은 검사수량을 초과할 수 없습니다.',{exact:true}).waitFor({timeout:3000});assert.equal(sent,0);assert.equal(await prisma.inspection.count({where:{operationId:op.id}}),1);}finally{page.off('request',watch);}
 });
 await check('P15-03 viewer is read-only in the screen and server rejects create',async()=>{
  await page.context().close();page=await browser.newPage({viewport:{width:1365,height:900}});await login('p15-viewer');await page.getByRole('heading',{name:'출하검사 실시'}).waitFor();const btn=page.getByRole('button',{name:'검사 등록',exact:true});assert.equal(await btn.isEnabled(),false);
  const response=await req('POST','/inspections',{operationId:op.id,inspectionType:'OUTGOING',inspectedQty:1,passQty:1,failQty:0,result:'PASS'},viewer);assert.equal(response.status,403);
 });
 console.log(JSON.stringify(results));if(results.some(x=>!x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
