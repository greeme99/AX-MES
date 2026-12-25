const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),path=require('node:path'),{chromium}=require('playwright')
const db=new URL(process.env.DATABASE_URL),api=new URL(process.env.NEXT_PUBLIC_API_URL),web=new URL(process.env.BASE_URL)
for(const u of[db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false')
const{PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client')),prisma=new PrismaClient(),password=randomUUID();let browser,page,manager
const menu=(category,id)=>'/menu/'+encodeURIComponent(category)+'?screen='+id
async function req(method,p,body,token,extra={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw};return{status:r.status,data:data?.statusCode&&data?.data?data.data:data}}
async function good(method,p,body,token,extra){const r=await req(method,p,body,token,extra);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,data:r.data}));return r.data}
async function login(username,dest){await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(dest));await page.getByPlaceholder('email@example.com').fill(username);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000})}
;(async()=>{
 const suffix=randomUUID().slice(0,8).toUpperCase()
 const setup=await good('POST','/auth/setup',{username:'p37-admin',name:'P37 synthetic admin',email:'p37-admin@example.invalid',password},undefined,{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET})
 const roles=await good('GET','/roles',undefined,setup.token),managerRole=roles.find(x=>x.code==='MANAGER');assert.ok(managerRole)
 await good('POST','/users',{username:'p37-manager',name:'P37 Manager',email:'p37-manager@example.invalid',password,roleId:managerRole.id},setup.token)
 manager=(await good('POST','/auth/login',{username:'p37-manager',password})).token
 const wc=await prisma.workCenter.create({data:{code:'P37-WC-'+suffix,name:'P37 synthetic line'}})
 const machines=await Promise.all(Array.from({length:101},(_,i)=>prisma.machine.create({data:{machineCode:'P37-M-'+suffix+'-'+String(i+1).padStart(3,'0'),name:'P37 synthetic equipment '+(i+1),workCenterId:wc.id}})))
 const items=await Promise.all(Array.from({length:101},(_,i)=>prisma.item.create({data:{itemCode:'P37-I-'+suffix+'-'+String(i+1).padStart(3,'0'),name:'P37 synthetic part '+(i+1),itemType:'COMPONENT',unit:'EA'}})))
 const lastMachine=machines[100],lastItem=items[100],pm=await prisma.maintenanceRequest.create({data:{pmNumber:'P37-PM-'+suffix+'-101',machineId:lastMachine.id,title:'P37 selector needle 101'}})
 const machinePage=await good('GET','/machines?search='+encodeURIComponent(lastMachine.machineCode)+'&page=1&limit=100',undefined,manager)
 assert.ok(machinePage.data.data.some(x=>x.id===lastMachine.id),'machine API search must return 101st master')
 const itemPage=await good('GET','/items?search='+encodeURIComponent(lastItem.itemCode)+'&isActive=true&page=1&limit=100',undefined,manager)
 assert.ok(itemPage.data.data.some(x=>x.id===lastItem.id),'item API search must return 101st master')
 const pmSearch=await good('GET','/maintenance?'+new URLSearchParams({machineId:lastMachine.id,search:pm.pmNumber,page:'1',limit:'100'}),undefined,manager)
 assert.equal(pmSearch.length,1);assert.equal(pmSearch[0].id,pm.id)
 assert.equal((await req('GET','/maintenance?limit=201',undefined,manager)).status,400)

 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});page=await browser.newPage({viewport:{width:1365,height:900}})
 await login('p37-manager',web.origin+menu('MRM','mrm-011'))
 const jig=page.locator('[data-screen-id="mrm-011"]');await jig.getByRole('heading',{name:'Jig 기준정보 연결'}).waitFor()
 await jig.getByRole('button',{name:'다음 설비'}).click();await jig.getByText('설비 2/2',{exact:true}).waitFor()
 const machineSearch=jig.getByLabel('설비 검색');await machineSearch.fill('P37-M-'+suffix+'-10');await machineSearch.fill(lastMachine.machineCode)
 const machineSelect=jig.getByLabel('연결 설비');await machineSelect.locator('option[value="'+lastMachine.id+'"]').waitFor({state:'attached',timeout:15000});await machineSelect.selectOption(lastMachine.id)
 await jig.getByRole('button',{name:'다음 품목'}).click();await jig.getByText('품목 2/2',{exact:true}).waitFor()
 const itemSelect=jig.getByLabel('연결 품목');await itemSelect.locator('option[value="'+lastItem.id+'"]').waitFor({state:'attached',timeout:15000});await itemSelect.selectOption(lastItem.id)
 await machineSearch.fill('P37-no-match-'+suffix);await page.waitForTimeout(400);assert.equal(await machineSelect.inputValue(),lastMachine.id);await jig.getByLabel('연결 설비').locator('option[value="'+lastMachine.id+'"]').waitFor({state:'attached'})
 await jig.getByLabel('품목 검색').fill('P37-no-match-'+suffix);await page.waitForTimeout(400);assert.equal(await itemSelect.inputValue(),lastItem.id)
 await jig.getByLabel('정비 요청 검색').fill(pm.pmNumber);await jig.getByLabel('정비 요청 참고').locator('option[value="'+pm.id+'"]').waitFor({state:'attached',timeout:15000});await jig.getByLabel('정비 요청 참고').selectOption(pm.id)
 await jig.getByLabel('기준 연결 메모').fill('P37 selector page 101');await jig.getByRole('button',{name:'기준 연결 등록'}).click()
 const jigRow=jig.locator('tr[data-reference-id]');await jigRow.waitFor({timeout:10000});const jigRef=await prisma.equipmentItemReference.findFirstOrThrow({where:{machineId:lastMachine.id,itemId:lastItem.id,kind:'JIG'}});assert.equal(jigRef.maintenanceRequestId,pm.id);assert.equal(jigRef.note,'P37 selector page 101')

 await page.goto(web.origin+menu('MRM','mrm-012'));const spare=page.locator('[data-screen-id="mrm-012"]');await spare.getByRole('heading',{name:'예비부품 설비 매핑'}).waitFor()
 await spare.getByLabel('설비 검색').fill(lastMachine.machineCode);const spareMachine=spare.getByLabel('연결 설비');await spareMachine.locator('option[value="'+lastMachine.id+'"]').waitFor({state:'attached',timeout:15000});await spareMachine.selectOption(lastMachine.id)
 await spare.getByLabel('품목 검색').fill(lastItem.itemCode);const spareItem=spare.getByLabel('연결 품목');await spareItem.locator('option[value="'+lastItem.id+'"]').waitFor({state:'attached',timeout:15000});await spareItem.selectOption(lastItem.id)
 await spare.getByLabel('정비 요청 검색').fill(pm.pmNumber);await spare.getByLabel('정비 요청 참고').locator('option[value="'+pm.id+'"]').waitFor({state:'attached',timeout:15000});await spare.getByLabel('정비 요청 참고').selectOption(pm.id)
 await spare.getByRole('button',{name:'기준 연결 등록'}).click();const spareRef=await prisma.equipmentItemReference.findFirstOrThrow({where:{machineId:lastMachine.id,itemId:lastItem.id,kind:'SPARE_PART'}});assert.equal(spareRef.maintenanceRequestId,pm.id)

 await page.goto(web.origin+menu('PROD','mes-wo-001'));await page.getByRole('button',{name:'작업지시 생성',exact:true}).click()
 const woSearch=page.getByLabel('작업지시 품목 검색');await woSearch.fill(lastItem.itemCode)
 const woItem=page.getByLabel('작업지시 품목 선택');await woItem.locator('option[value="'+lastItem.id+'"]').waitFor({state:'attached',timeout:15000});await woItem.selectOption(lastItem.id)
 await woSearch.fill('P37-no-match-'+suffix);await page.waitForTimeout(400);assert.equal(await woItem.inputValue(),lastItem.id);await woItem.locator('option[value="'+lastItem.id+'"]').waitFor({state:'attached'})
 console.log('P37 Chromium E2E: 101-item/machine fixtures, page 2 and server search for master #101, rapid query race and selected-value retention, PM server filtering, work-order selector, reference persistence')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()})
