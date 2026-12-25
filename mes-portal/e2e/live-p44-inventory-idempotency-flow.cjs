/* P44 actual inventory UI lost-ack retry E2E. Disposable synthetic PostgreSQL only. */
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),path=require('node:path'),{chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL),api=new URL(process.env.NEXT_PUBLIC_API_URL),web=new URL(process.env.BASE_URL);
for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false');
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client')),prisma=new PrismaClient();
const password=randomUUID(),routePath='/menu/'+encodeURIComponent('물류')+'?screen=log-060';let browser,page;
async function request(method,p,body,token,headers={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=await r.text()}return{status:r.status,data}}
async function good(method,p,body,token,headers){const r=await request(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify(r));return r.data?.data??r.data}
(async()=>{
 const setup=await good('POST','/auth/setup',{username:'p44-admin',name:'P44 synthetic admin',email:'p44-admin@example.invalid',password},undefined,{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET});
 const item=await prisma.item.create({data:{itemCode:'P44-UI-'+randomUUID().slice(0,8),name:'P44 retry receipt',itemType:'RAW_MATERIAL',unit:'EA'}});
 const accessToken=setup.token;assert.ok(accessToken,'setup must return the isolated admin token');
 const listed=await good('GET','/items?isActive=true&limit=100',undefined,accessToken);const listedRows=Array.isArray(listed)?listed:listed.data;assert.ok(Array.isArray(listedRows),'item API must return paged data');assert.ok(listedRows.some(row=>row.id===item.id),`synthetic item must be visible through the real item API; got ${listedRows.length} rows`);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 page=await browser.newPage({viewport:{width:1365,height:900}});
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(routePath));
 await page.getByPlaceholder('email@example.com').fill('p44-admin@example.invalid');
 await page.locator('form input[type=password]').fill(password);
 await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();
 await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});
 await page.getByRole('heading',{name:'재고/WIP 관리'}).waitFor({timeout:8000});
 const keys=[];let writes=0;
 await page.route('**/api/inventory/movements',async route=>{
  if(route.request().method()!=='POST')return route.continue();
  const body=route.request().postDataJSON();keys.push(body.idempotencyKey);writes++;
  assert.equal(typeof body.idempotencyKey,'string');assert.ok(body.idempotencyKey.length>0);
  const upstream=await route.fetch();assert.equal(upstream.status(),201);
  if(writes===1)return route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({statusCode:502,message:'synthetic lost acknowledgement'})});
  return route.fulfill({response:upstream});
 });
 await page.getByRole('button',{name:'입출고 등록',exact:true}).click();
 await page.getByRole('heading',{name:'입출고 등록'}).waitFor();
 await page.locator('select').nth(0).selectOption(item.id);
 await page.locator('input[type=number]').fill('13.75');
 await page.getByPlaceholder('WH-01').fill('P44-WH');
 await page.getByRole('button',{name:'등록',exact:true}).click();
 await page.getByText(/synthetic lost acknowledgement|502/).waitFor({timeout:5000});
 await page.getByRole('button',{name:'등록',exact:true}).click();
 await page.getByRole('heading',{name:'입출고 등록'}).waitFor({state:'detached',timeout:8000});
 assert.equal(writes,2);assert.equal(keys.length,2);assert.equal(keys[0],keys[1],'same UI intent must reuse one idempotency key');
 const stock=await prisma.inventoryStock.findFirstOrThrow({where:{itemId:item.id,locationCode:'P44-WH',lotNo:null}});
 assert.equal(Number(stock.qtyOnHand),13.75);
 const ledger=await prisma.stockMovement.findMany({where:{stockId:stock.id}});
 assert.equal(ledger.length,1);assert.equal(Number(ledger[0].qty),13.75);
 assert.equal(await prisma.inventoryMovementRequest.count({where:{idempotencyKey:keys[0]}}),1);
 console.log('P44 browser: simulated response loss retried with same key; one stock delta, one ledger row, one request receipt');
 await browser.close();await prisma.$disconnect();
})().catch(async e=>{console.error(e);if(browser)await browser.close().catch(()=>{});await prisma.$disconnect().catch(()=>{});process.exitCode=1});
