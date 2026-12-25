/* P47 read-only spare-part stock: real synthetic PostgreSQL/Nest/Next and Chromium. */
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),path=require('node:path'),{chromium}=require('playwright')
const db=new URL(process.env.DATABASE_URL),api=new URL(process.env.NEXT_PUBLIC_API_URL),web=new URL(process.env.BASE_URL)
for(const u of[db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname))
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false')
const{PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client')),prisma=new PrismaClient()
const password=randomUUID(),suffix=randomUUID().slice(0,8).toUpperCase(),routePath='/menu/'+encodeURIComponent('설비')+'?screen=eqp-010'
let browser,manager,viewer,machine,machine2,parts,mutationRequests=[]
async function req(method,p,body,token,extra={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw};return{status:r.status,data:data&&typeof data.statusCode==='number'&&Object.prototype.hasOwnProperty.call(data,'data')?data.data:data}}
async function good(method,p,body,token,extra){const r=await req(method,p,body,token,extra);assert.ok(r.status>=200&&r.status<300,JSON.stringify({p,status:r.status,data:r.data}));return r.data}
async function login(page,username){await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(routePath));await page.getByPlaceholder('email@example.com').fill(username);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});await page.locator('[data-screen-id="eqp-010"]').waitFor({timeout:10000})}
;(async()=>{
 const setup=await good('POST','/auth/setup',{username:'p47-admin-'+suffix,name:'P47 admin',email:'p47-admin-'+suffix+'@example.invalid',password},undefined,{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET})
 const managerRole=await prisma.role.create({data:{code:'P47-MANAGER-'+suffix,name:'P47 synthetic manager',permissions:['machine:*','inventory:*']}})
 const viewerRole=await prisma.role.create({data:{code:'P47-VIEWER-'+suffix,name:'P47 synthetic viewer',permissions:['*:read']}})
 await good('POST','/users',{username:'p47-manager-'+suffix,name:'P47 manager',email:'p47-manager-'+suffix+'@example.invalid',password,roleId:managerRole.id},setup.token)
 await good('POST','/users',{username:'p47-viewer-'+suffix,name:'P47 viewer',email:'p47-viewer-'+suffix+'@example.invalid',password,roleId:viewerRole.id},setup.token)
 manager=(await good('POST','/auth/login',{username:'p47-manager-'+suffix,password})).token
 viewer=(await good('POST','/auth/login',{username:'p47-viewer-'+suffix,password})).token
 const wc=await prisma.workCenter.create({data:{code:'P47-WC-'+suffix,name:'P47 synthetic workcenter'}})
 const wc2=await prisma.workCenter.create({data:{code:'P47-WC2-'+suffix,name:'P47 synthetic second workcenter'}})
 machine=await prisma.machine.create({data:{machineCode:'P47-M-'+suffix,name:'P47 synthetic machine',workCenterId:wc.id}})
 machine2=await prisma.machine.create({data:{machineCode:'P47-M2-'+suffix,name:'P47 synthetic shared-part machine',workCenterId:wc2.id}})
 parts=await Promise.all(Array.from({length:101},(_,i)=>prisma.item.create({data:{itemCode:'P47-I-'+suffix+'-'+String(i+1).padStart(3,'0'),name:'P47 synthetic spare '+String(i+1).padStart(3,'0'),itemType:'COMPONENT',unit:'EA'}})))
 await prisma.equipmentItemReference.createMany({data:parts.map(item=>({machineId:machine.id,itemId:item.id,kind:'SPARE_PART',createdById:'p47',createdByName:'P47 synthetic',updatedById:'p47',updatedByName:'P47 synthetic'}))})
 await prisma.equipmentItemReference.create({data:{machineId:machine2.id,itemId:parts[100].id,kind:'SPARE_PART',createdById:'p47',createdByName:'P47 synthetic',updatedById:'p47',updatedByName:'P47 synthetic'}})
 await prisma.inventoryStock.createMany({data:Array.from({length:101},(_,i)=>({itemId:parts[100].id,locationCode:'P47-LOC-'+String(i+1).padStart(3,'0'),lotNo:null,qtyOnHand:i===100?0:i+1,qtyAllocated:0,unitCode:i===100?'BOX':'EA'}))})
 const noStockRowsBefore=await prisma.inventoryStock.count({where:{itemId:parts[0].id}});assert.equal(noStockRowsBefore,0)
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 const page=await browser.newPage({viewport:{width:1365,height:900}})
 page.on('request',r=>{if(['POST','PATCH','DELETE'].includes(r.method())&&/inventory\/stocks|inventory\/movements|item-references/.test(r.url()))mutationRequests.push(r.method()+' '+r.url())})
 let failStockOnce=true
 await page.route('**/api/inventory/stocks?*',async route=>{
   const u=new URL(route.request().url())
   if(failStockOnce&&u.searchParams.get('itemId')===parts[0].id){failStockOnce=false;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({statusCode:503,message:'synthetic stock read failure'})})}
   return route.continue()
 })
 await login(page,'p47-manager-'+suffix)
 const screen=page.locator('[data-screen-id="eqp-010"]')
 await screen.getByRole('heading',{name:'Spare Parts 현재고 조회'}).waitFor()
 const machineSearch=screen.getByLabel('설비 검색')
 await machineSearch.fill(machine.machineCode)
 await screen.getByRole('button',{name:new RegExp(machine.machineCode)}).waitFor()
 await screen.getByRole('button',{name:new RegExp(machine.machineCode)}).click()
 await screen.getByText(/예비부품 연결 101건/).waitFor()
 const partSearch=screen.getByLabel('예비부품 검색')
 const delayedQuery='P47-OLD-'+suffix
 let delayedSeen=false
 await page.route('**/api/machines/item-references?*',async route=>{
   const u=new URL(route.request().url())
   if(u.searchParams.get('search')===delayedQuery){const response=await route.fetch();delayedSeen=true;await new Promise(resolve=>setTimeout(resolve,700));return route.fulfill({response})}
   return route.continue()
 })
 const oldRequest=page.waitForRequest(r=>r.method()==='GET'&&new URL(r.url()).searchParams.get('search')===delayedQuery)
 await partSearch.fill(delayedQuery);await oldRequest
 const targetRequest=page.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).searchParams.get('search')===parts[100].itemCode)
 await partSearch.fill(parts[100].itemCode);await targetRequest
 const targetButton=screen.getByRole('button',{name:new RegExp(parts[100].itemCode)})
 await targetButton.waitFor();await page.waitForTimeout(800);assert.ok(delayedSeen);assert.equal(await screen.getByRole('button',{name:new RegExp(parts[100].itemCode)}).count(),1,'late search response must not replace the latest result')
 await targetButton.click()
 const stockSection=screen.getByRole('heading',{name:/위치·LOT별 재고 원장/}).locator('..')
 await stockSection.getByText(/재고 원장 101건/).waitFor()
 const nextButtons=stockSection.getByRole('button',{name:'다음'})
 await nextButtons.click();await stockSection.getByText('2/5페이지').waitFor()
 await nextButtons.click();await stockSection.getByText('3/5페이지').waitFor()
 await nextButtons.click();await stockSection.getByText('4/5페이지').waitFor()
 await nextButtons.click();await stockSection.getByText('5/5페이지').waitFor()
 const lastLocation=stockSection.locator('tr[data-stock-id]').filter({hasText:'P47-LOC-101'})
 await lastLocation.waitFor()
 assert.match(await lastLocation.innerText(),/0/)
 assert.match(await lastLocation.innerText(),/BOX/)
 assert.match(await lastLocation.innerText(),/단위 불일치 · 변환\/합산 안 함/)
 assert.equal(await stockSection.locator('tr[data-stock-id]').count(),1,'last bounded page must contain one of 101 rows')

 await partSearch.fill(parts[0].itemCode)
 const emptyCandidate=screen.getByRole('button',{name:new RegExp(parts[0].itemCode)})
 await emptyCandidate.waitFor();await emptyCandidate.click()
 await screen.getByRole('alert').filter({hasText:/503/}).waitFor()
 assert.equal(await stockSection.getByText(/재고 원장 행이 없습니다/).count(),0,'read error must not be shown as an empty/zero balance')
 await partSearch.fill(parts[1].itemCode)
 const emptyPart=screen.getByRole('button',{name:new RegExp(parts[1].itemCode)})
 await emptyPart.waitFor();await emptyPart.click()
 await stockSection.getByText(/예비부품 연결은 있으나 현재 재고 원장 행이 없습니다/).waitFor()

 await page.getByLabel('설비 검색').fill(machine2.machineCode)
 await screen.getByRole('button',{name:new RegExp(machine2.machineCode)}).waitFor()
 await screen.getByRole('button',{name:new RegExp(machine2.machineCode)}).click()
 await screen.getByText(/예비부품 연결 1건/).waitFor()
 await screen.getByLabel('예비부품 검색').fill(parts[100].itemCode)
 await screen.getByRole('button',{name:new RegExp(parts[100].itemCode)}).waitFor()
 await screen.getByRole('button',{name:new RegExp(parts[100].itemCode)}).click()
 await screen.getByRole('heading',{name:/위치·LOT별 재고 원장/}).locator('..').getByText(/재고 원장 101건/).waitFor()
 assert.equal(await prisma.inventoryStock.count({where:{itemId:parts[100].id}}),101,'two machine references must not create or sum duplicate stock rows')
 assert.equal(mutationRequests.length,0,'Spare Parts screen must issue no mutation requests')

 const viewerPage=await browser.newPage({viewport:{width:1365,height:900}})
 viewerPage.on('request',r=>{if(['POST','PATCH','DELETE'].includes(r.method())&&['/api/inventory/stocks','/api/inventory/movements','/api/machines/item-references'].some(path=>r.url().includes(path)))mutationRequests.push(r.method()+' '+r.url())})
 await login(viewerPage,'p47-viewer-'+suffix)
 await viewerPage.getByLabel('설비 검색').fill(machine.machineCode)
 await viewerPage.getByRole('button',{name:new RegExp(machine.machineCode)}).waitFor()
 await viewerPage.getByRole('button',{name:new RegExp(machine.machineCode)}).click()
 await viewerPage.getByText(/예비부품 연결 101건/).waitFor()
 assert.equal(await viewerPage.getByRole('button',{name:/^(등록|저장|수정|삭제|적용|입출고)$/}).count(),0,'viewer is read-only')
 assert.equal(mutationRequests.length,0)
 console.log('P47 Chromium: real paged 101 spare links and stock rows, search race, exact itemId, shared part no duplicate sum, zero-row vs no-row vs 503, unit mismatch, viewer read-only')
 await browser.close();await prisma.$disconnect()
})().catch(async e=>{console.error(e);if(browser)await browser.close().catch(()=>{});await prisma.$disconnect().catch(()=>{});process.exitCode=1})
