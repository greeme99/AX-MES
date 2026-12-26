/* P54 approved shipment HOLD baseline: real synthetic API + Chromium. */
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),path=require('node:path'),{chromium}=require('playwright')
const api=new URL(process.env.NEXT_PUBLIC_API_URL),web=new URL(process.env.BASE_URL),db=new URL(process.env.DATABASE_URL)
for(const u of[api,web,db])assert.ok(['127.0.0.1','localhost'].includes(u.hostname))
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false')
const{PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client')),prisma=new PrismaClient()
const password=randomUUID(),suffix=randomUUID().slice(0,8).toUpperCase(),route='/menu/'+encodeURIComponent('제조품질')+'?screen=mfgq-014'
let browser
async function req(method,p,body,token,extra={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=null};return{status:r.status,data:data?.statusCode&&'data'in data?data.data:data}}
async function good(method,p,body,token,extra){const r=await req(method,p,body,token,extra);assert.ok(r.status>=200&&r.status<300,JSON.stringify({p,status:r.status,data:r.data}));return r.data}
async function login(page,username){await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(route));await page.getByPlaceholder('email@example.com').fill(username);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});await page.goto(web.origin+route);await page.locator('[data-screen-id="mfgq-014"]').waitFor()}
;(async()=>{
 const setup=await good('POST','/auth/setup',{username:'p54-admin-'+suffix,name:'P54 admin',email:'p54-admin-'+suffix+'@example.invalid',password},undefined,{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET})
 const roles=await good('GET','/roles',undefined,setup.token)
 for(const code of ['QUALITY','MANAGER'])await good('POST','/users',{username:'p54-'+code.toLowerCase()+'-'+suffix,name:'P54 '+code,email:'p54-'+code.toLowerCase()+'-'+suffix+'@example.invalid',password,roleId:roles.find(r=>r.code===code).id},setup.token)
 const quality='p54-quality-'+suffix,manager='p54-manager-'+suffix
 const q=(await good('POST','/auth/login',{username:quality,password})).token,m=(await good('POST','/auth/login',{username:manager,password})).token
 const item=await prisma.item.create({data:{itemCode:'P54-I-'+suffix,name:'P54 synthetic item',itemType:'PRODUCT',unit:'EA'}})
 const wc=await prisma.workCenter.create({data:{code:'P54-WC-'+suffix,name:'P54 synthetic center',capacity:1}})
 const lot='P54-LOT-'+suffix
 const wo=await prisma.workOrder.create({data:{woNumber:'P54-WO-'+suffix,itemId:item.id,status:'IN_PROGRESS',plannedQty:8,plannedStart:new Date(Date.now()-3600000),plannedEnd:new Date(Date.now()+3600000),lotNo:lot}})
 const op=await prisma.operation.create({data:{workOrderId:wo.id,workCenterId:wc.id,sequence:1,plannedQty:8,status:'IN_PROGRESS'}})
 await prisma.inspection.create({data:{operationId:op.id,inspectionType:'OUTGOING',inspectedQty:8,passQty:8,failQty:0,result:'PASS'}})
 const shipment=await prisma.shipment.create({data:{shipmentId:'P54-SHP-'+suffix,shipDate:new Date(),customer:'Synthetic',itemId:item.id,lotId:lot,plannedQty:8,shippedQty:0,status:'PLANNED'}})
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 const page=await browser.newPage()
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(route));await page.getByPlaceholder('email@example.com').fill(quality);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});await page.goto(web.origin+route)
 const root=page.locator('[data-screen-id="mfgq-014"]')
 await root.getByRole('heading',{name:'출하 HOLD 기록'}).waitFor()
 await root.getByLabel('출하 계획').selectOption(shipment.id)
 await root.getByLabel('작업지시').selectOption(wo.id)
 const inspectionOptions=await root.getByLabel('출하검사').locator('option').allTextContents()
 assert.ok(inspectionOptions.length>1,'matching outgoing inspection is offered')
 await root.getByLabel('출하검사').selectOption({index:1})
 await root.getByLabel('등록 사유').fill('Synthetic shipment quality review')
 await root.getByRole('button',{name:'HOLD 기록'}).click()
 await root.getByText(/활성 · LOT/).waitFor()
 let rows=await good('GET','/shipments/'+shipment.id+'/holds',undefined,q)
 assert.equal(rows.length,1);assert.equal(rows[0].status,'ACTIVE')
 assert.match(await root.innerText(),/자동 출하 차단 기능은 없습니다/)
 const managerPage=await browser.newPage()
 await managerPage.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(route));await managerPage.getByPlaceholder('email@example.com').fill(manager);await managerPage.locator('form input[type=password]').fill(password);await managerPage.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await managerPage.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});await managerPage.goto(web.origin+route)
 const managerRoot=managerPage.locator('[data-screen-id="mfgq-014"]')
 await managerRoot.getByLabel('출하 계획').selectOption(shipment.id)
 await managerRoot.getByText(/활성 · LOT/).waitFor()
 await managerRoot.getByLabel('해제 사유').fill('Independent manager review complete')
 await managerRoot.getByRole('button',{name:'대사 승인·HOLD 해제'}).click()
 await managerRoot.getByText(/해제 · LOT/).waitFor()
 rows=await good('GET','/shipments/'+shipment.id+'/holds',undefined,m)
 assert.equal(rows[0].status,'RELEASED');assert.equal(rows[0].releasedByRole,'MANAGER')
 const unchanged=await prisma.shipment.findUnique({where:{id:shipment.id}});assert.equal(unchanged.status,'PLANNED');assert.equal(Number(unchanged.shippedQty),0)
 console.log('P54 Chromium/API: quality registers exact-key HOLD, manager independently releases; shipment state/qty unchanged; no dispatch gate claimed')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();await prisma.$disconnect()})
