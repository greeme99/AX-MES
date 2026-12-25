/* P48 system-status diagnostics: synthetic API/PostgreSQL and real Chromium sessions. */
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),path=require('node:path'),{chromium}=require('playwright')
const api=new URL(process.env.NEXT_PUBLIC_API_URL),web=new URL(process.env.BASE_URL)
for(const u of[api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname))
assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false')
const{PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client')),prisma=new PrismaClient()
const password=randomUUID(),suffix=randomUUID().slice(0,8).toUpperCase(),screenPath='/menu/'+encodeURIComponent('MRM')+'?screen=mrm-040'
let browser,viewerToken,routeMode='actual',raceStarted,requestCount=0,nonGetApi=[]
async function req(method,path,body,token,extra={}){const r=await fetch(api.origin+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=null};return{status:r.status,data:data&&typeof data.statusCode==='number'&&Object.prototype.hasOwnProperty.call(data,'data')?data.data:data}}
async function login(page,username){await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(screenPath));await page.getByPlaceholder('email@example.com').fill(username);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});await page.locator('[data-screen-id="mrm-040"]').waitFor({timeout:10000})}
;(async()=>{
 const setup=await req('POST','/auth/setup',{username:'p48-admin-'+suffix,name:'P48 synthetic admin',email:'p48-admin-'+suffix+'@example.invalid',password},undefined,{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET})
 assert.equal(setup.status,201);const adminToken=setup.data.token;assert.ok(adminToken)
 const viewerRole=await prisma.role.create({data:{code:'P48-VIEWER-'+suffix,name:'P48 synthetic viewer',permissions:['*:read']}})
 const created=await req('POST','/users',{username:'p48-viewer-'+suffix,name:'P48 viewer',email:'p48-viewer-'+suffix+'@example.invalid',password,roleId:viewerRole.id},adminToken)
 assert.equal(created.status,201)
 const viewerLogin=await req('POST','/auth/login',{username:'p48-viewer-'+suffix,password});assert.equal(viewerLogin.status,201);viewerToken=viewerLogin.data.token;assert.ok(viewerToken)
 const anonymousHealth=await req('GET','/health/ping',undefined,undefined);assert.equal(anonymousHealth.status,200);assert.equal(anonymousHealth.data.status,'ok');assert.ok(Number.isFinite(Date.parse(anonymousHealth.data.timestamp)))
 assert.equal((await req('GET','/health',undefined,undefined)).status,401)
 assert.equal((await req('GET','/health',undefined,adminToken)).status,200)

 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 const page=await browser.newPage({viewport:{width:1365,height:900}})
 page.on('request',r=>{if(new URL(r.url()).origin===api.origin&&r.method()!=='GET')nonGetApi.push(r.method()+' '+new URL(r.url()).pathname)})
 await login(page,'p48-admin-'+suffix)
 const screen=page.locator('[data-screen-id="mrm-040"]')
 await screen.getByRole('heading',{name:'시스템 운영 상태 진단'}).waitFor()
 const state=screen.getByTestId('api-probe-state')
 await state.getByText(/API 응답 정상/).waitFor({timeout:10000})
 assert.equal(await screen.getByTestId('portal-mode').innerText(),'Real · live API 모드')
 assert.equal(await screen.getByTestId('session-state').innerText(),'로그인됨')
 assert.match(await screen.innerText(),/역할: Administrator|역할: 관리자/)
 assert.match(await screen.getByTestId('api-reported-time').innerText(),/API 응답 시각:/)
 assert.match(await screen.getByTestId('checked-at').innerText(),/마지막 확인 시작:/)
 assert.doesNotMatch(await screen.innerText(),new RegExp(api.origin.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')),'configured API address must not be displayed')
 assert.match(await screen.innerText(),/DB·ERP·재고·전표.*검사하지 않습니다/)

 await page.route('**/api/health/ping',async route=>{
   if(routeMode==='network'){await route.abort('failed');return}
   if(routeMode==='401'){await route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:'secret token and internal url must not be shown'})});return}
   if(routeMode==='403'){await route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'restricted internal details'})});return}
   if(routeMode==='race'){
     requestCount++
     if(requestCount===1){if(raceStarted)raceStarted();await new Promise(resolve=>setTimeout(resolve,700));try{await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({status:'old-response',timestamp:'2030-01-01T00:00:00.000Z'})})}catch{};return}
     await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({status:'current-response',timestamp:'2030-01-02T00:00:00.000Z'})});return
   }
   await route.continue()
 })
 routeMode='network';await screen.getByRole('button',{name:'상태 새로고침'}).click()
 await state.getByText(/네트워크 또는 서버 응답 확인 필요/).waitFor()
 routeMode='401';await screen.getByRole('button',{name:'상태 새로고침'}).click();await state.getByText(/HTTP 401/).waitFor()
 assert.doesNotMatch(await screen.innerText(),/secret token|internal url/)
 routeMode='403';await screen.getByRole('button',{name:'상태 새로고침'}).click();await state.getByText(/HTTP 403/).waitFor()
 routeMode='race';requestCount=0;let resolveStarted;const started=new Promise(resolve=>{resolveStarted=resolve});raceStarted=resolveStarted
 await screen.getByRole('button',{name:'상태 새로고침'}).click();await started
 await screen.getByRole('button',{name:'상태 새로고침'}).click()
 await screen.getByTestId('api-reported-time').getByText('2030-01-02T00:00:00.000Z').waitFor({timeout:5000})
 await page.waitForTimeout(850)
 assert.match(await state.innerText(),/current-response/)
 assert.doesNotMatch(await state.innerText(),/old-response/)
 assert.equal(nonGetApi.length,0,'diagnostics use GET only')

 const viewerPage=await browser.newPage({viewport:{width:1365,height:900}})
 await login(viewerPage,'p48-viewer-'+suffix)
 const viewerScreen=viewerPage.locator('[data-screen-id="mrm-040"]')
 await viewerScreen.getByRole('heading',{name:'시스템 운영 상태 진단'}).waitFor()
 await viewerScreen.getByText(new RegExp('역할: '+viewerRole.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))).waitFor()
 assert.match(await viewerScreen.getByTestId('session-state').innerText(),/로그인됨/)
 assert.equal(await viewerScreen.getByRole('button',{name:'상태 새로고침'}).count(),1)
 assert.equal(nonGetApi.length,0)
 console.log('P48 Chromium: safe config presence, session role, public ping, network failure, 401/403, stale response race, GET-only read-only path')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()})
