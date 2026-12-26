/* P45 real item search, selection retention, role boundary, and lost-ack retry E2E. Isolated synthetic DB only. */
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),path=require('node:path'),{chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL),api=new URL(process.env.NEXT_PUBLIC_API_URL),web=new URL(process.env.BASE_URL);
for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false');
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client')),prisma=new PrismaClient();
const password=randomUUID(),suffix=randomUUID().slice(0,8).toUpperCase(),routePath='/menu/'+encodeURIComponent('물류')+'?screen=log-060';
let browser,page;
async function request(method,p,body,token,headers={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=await r.text()}return{status:r.status,data}}
async function good(method,p,body,token,headers){const r=await request(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify(r));return r.data?.data??r.data}
async function login(username){await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(routePath));await page.getByPlaceholder('email@example.com').fill(username);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});await page.getByRole('heading',{name:'재고/WIP 관리'}).waitFor({timeout:8000})}
(async()=>{
 const setup=await good('POST','/auth/setup',{username:'p45-admin-'+suffix,name:'P45 synthetic admin',email:'p45-admin-'+suffix+'@example.invalid',password},undefined,{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET});
 const roles=await good('GET','/roles',undefined,setup.token);const viewerRole=roles.find(x=>x.code==='VIEWER');assert.ok(viewerRole);
 await good('POST','/users',{username:'p45-viewer-'+suffix,name:'P45 synthetic viewer',email:'p45-viewer-'+suffix+'@example.invalid',password,roleId:viewerRole.id},setup.token);
 const viewerToken=(await good('POST','/auth/login',{username:'p45-viewer-'+suffix,password})).token;
 const items=await Promise.all(Array.from({length:101},(_,i)=>prisma.item.create({data:{itemCode:'P45-'+suffix+'-'+String(i+1).padStart(3,'0'),name:'P45 searchable item '+String(i+1).padStart(3,'0'),itemType:'RAW_MATERIAL',unit:'EA'}})));
 const target=items[100],early=items[0];
 const firstPage=await good('GET','/items?isActive=true&page=1&limit=100',undefined,setup.token);const firstRows=Array.isArray(firstPage)?firstPage:firstPage.data;
 assert.equal(firstRows.length,100);assert.ok(!firstRows.some(row=>row.id===target.id),'101st item must not be in the initial bounded page');
 const exact=await good('GET','/items?isActive=true&page=1&limit=100&search='+encodeURIComponent(target.itemCode),undefined,setup.token);const exactRows=Array.isArray(exact)?exact:exact.data;
 assert.equal(exactRows.length,1);assert.equal(exactRows[0].id,target.id,'server search must find the 101st item');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 page=await browser.newPage({viewport:{width:1365,height:900}});
 const olderQuery='P45-OLDER-'+suffix,missQuery='P45-NO-MATCH-'+suffix;
 const delayedRequests=[];
 await page.route('**/api/items?*',async route=>{
  if(route.request().method()!=='GET')return route.continue();
  const url=new URL(route.request().url()),search=url.searchParams.get('search')||'';
  if(search===olderQuery){const response=await route.fetch();delayedRequests.push(search);await new Promise(resolve=>setTimeout(resolve,800));return route.fulfill({response})}
  return route.continue();
 });
 await login('p45-admin-'+suffix);
 const dialog=page.getByRole('button',{name:'입출고 등록',exact:true});assert.ok(await dialog.isEnabled());
 await dialog.click();await page.getByRole('heading',{name:'입출고 등록'}).waitFor();
 const query=page.getByLabel('입출고 품목 검색'),select=page.getByLabel('입출고 품목 선택');
 const oldResponse=page.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).searchParams.get('search')===olderQuery);
 const oldRequest=page.waitForRequest(r=>r.method()==='GET'&&new URL(r.url()).searchParams.get('search')===olderQuery);
 await query.fill(olderQuery);await oldRequest;
 const targetResponse=page.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).searchParams.get('search')===target.itemCode);
 const targetRequest=page.waitForRequest(r=>r.method()==='GET'&&new URL(r.url()).searchParams.get('search')===target.itemCode);
 await query.fill(target.itemCode);await targetRequest;await targetResponse;
 await select.locator('option[value="'+target.id+'"]').waitFor({state:'attached',timeout:10000});
 await oldResponse;assert.equal(delayedRequests.length,1);
 assert.ok(await select.locator('option[value="'+target.id+'"]').count()===1,'late old response must not replace the latest candidate list');
 await select.selectOption(target.id);assert.equal(await select.inputValue(),target.id);
 const missResponse=page.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).searchParams.get('search')===missQuery);
 await query.fill(missQuery);await missResponse;
 assert.equal(await select.inputValue(),target.id,'selected 101st item must survive a search with no matches');
 assert.equal(await select.locator('option[value="'+target.id+'"]').count(),1,'selected item remains available after candidate filtering');
 const keys=[];let writes=0;
 await page.route('**/api/inventory/movements',async route=>{
  if(route.request().method()!=='POST')return route.continue();
  const payload=route.request().postDataJSON();keys.push(payload.idempotencyKey);writes++;
  assert.equal(payload.itemId,target.id);assert.ok(payload.idempotencyKey);
  const upstream=await route.fetch();assert.equal(upstream.status(),201);
  if(writes===1)return route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({statusCode:502,message:'synthetic lost acknowledgement'})});
  return route.fulfill({response:upstream});
 });
 await page.locator('input[type=number]').fill('8.5');await page.getByPlaceholder('WH-01').fill('P45-WH');
 await page.getByRole('button',{name:'등록',exact:true}).click();
 await page.getByText(/synthetic lost acknowledgement|502/).waitFor({timeout:5000});
 assert.equal(await select.inputValue(),target.id,'selected item survives failed acknowledgement');
 await page.getByRole('button',{name:'등록',exact:true}).click();
 await page.getByRole('heading',{name:'입출고 등록'}).waitFor({state:'detached',timeout:8000});
 assert.equal(writes,2);assert.equal(keys[0],keys[1],'lost acknowledgement retry must reuse one key');
 const stock=await prisma.inventoryStock.findFirstOrThrow({where:{itemId:target.id,locationCode:'P45-WH',lotNo:null}});
 assert.equal(Number(stock.qtyOnHand),8.5);
 assert.equal(await prisma.stockMovement.count({where:{stockId:stock.id}}),1);
 assert.equal(await prisma.inventoryMovementRequest.count({where:{idempotencyKey:keys[0]}}),1);
 await login('p45-viewer-'+suffix);
 const register=page.getByRole('button',{name:'입출고 등록',exact:true});assert.ok(await register.isDisabled(),'viewer must not be offered stock movement writes');
 const denied=await request('POST','/inventory/movements',{itemId:target.id,locationCode:'P45-WH',movementType:'RECEIPT',qty:1,idempotencyKey:'P45-VIEWER-'+suffix},viewerToken);
 assert.equal(denied.status,403,'viewer stock movement write must be denied server-side');
 assert.equal(Number((await prisma.inventoryStock.findFirstOrThrow({where:{itemId:target.id,locationCode:'P45-WH',lotNo:null}})).qtyOnHand),8.5);
 console.log('P45 Chromium: 101st item server search, out-of-order response guard, selection+retry retention, viewer denial, one stock delta/ledger/receipt');
 await browser.close();await prisma.$disconnect();
})().catch(async e=>{console.error(e);if(browser)await browser.close().catch(()=>{});await prisma.$disconnect().catch(()=>{});process.exitCode=1});
