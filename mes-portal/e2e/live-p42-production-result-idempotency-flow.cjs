/* Actual Portal + Nest + isolated synthetic PostgreSQL only. */
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {chromium}=require('playwright');
const path=require('node:path');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid');
const web=new URL(process.env.BASE_URL||'http://127.0.0.1:3101');
const api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://127.0.0.1:4000');
for(const u of [db,web,api])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));
assert.equal(db.pathname,'/mes_e2e');assert.equal(process.env.MES_E2E,'1');
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client'));
const prisma=new PrismaClient();const password=randomUUID();let token,browser,page;
async function request(method,url,body,extraHeaders={}){
 const r=await fetch(api.origin+'/api'+url,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{ }),...extraHeaders},...(body===undefined?{}:{body:JSON.stringify(body)})});
 let data;try{data=await r.json()}catch{data=null};assert.ok(r.ok,`${method} ${url} HTTP ${r.status}: ${JSON.stringify(data)}`);return data?.data??data;
}
async function main(){
 const setup=await request('POST','/auth/setup',{username:'p42-browser-admin',password,name:'P42 Synthetic Admin',email:'p42-browser@example.invalid'},{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET});token=setup.token;
 const key='P42-'+randomUUID().slice(0,8),item=await prisma.item.create({data:{itemCode:key,name:'P42 synthetic item',itemType:'PRODUCT'}}),wc=await prisma.workCenter.create({data:{code:key,name:'P42 synthetic center'}});
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'P42',operationName:'P42 assembly',workCenterId:wc.id}]}}});
 const po=await prisma.productionOrder.create({data:{erpOrderNo:key,itemId:item.id,planQty:20,dueDate:new Date(Date.now()+86400000),status:'RELEASED',customer:'Synthetic'}});
 const created=await request('POST','/production-orders/'+po.id+'/work-orders',{qty:20}),wo=created.workOrders[0];
 await request('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'});
 const [op]=await request('GET','/operations/by-work-order/'+wo.id);
 await request('PATCH','/operations/'+op.id+'/status',{status:'IN_PROGRESS'});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 page=await browser.newPage({viewport:{width:1365,height:900}});page.setDefaultTimeout(10000);
 const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
 const menu='/menu/'+encodeURIComponent('생산')+'?screen=mes-op-001';
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(menu));
 await page.getByPlaceholder('email@example.com').fill('p42-browser-admin');await page.locator('input[type=password]').fill(password);
 await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});
 await page.getByText('작업지시 선택…',{exact:true}).waitFor();await page.getByText('작업지시 선택…',{exact:true}).click();
 await page.getByRole('button',{name:new RegExp(wo.woNumber)}).click();
 await page.getByRole('button',{name:'실적입력'}).first().click();
 const modal=page.locator('.fixed.inset-0').last(),numbers=modal.locator('input[type=number]');
 await numbers.nth(0).fill('4');await numbers.nth(1).fill('1');await modal.locator('select').last().selectOption('PROCESS');
 const routeUrl=`${api.origin}/api/operations/${op.id}/results`,sent=[],acceptedIds=[];let loseFirstResponse=true;
 await page.route(routeUrl,async route=>{
  sent.push(route.request().postDataJSON());const actual=await route.fetch();
  assert.equal(actual.status(),201,'server accepted the first report and duplicate retry');
  const actualBody=await actual.json(),result=actualBody?.data?.data??actualBody?.data?.result??actualBody?.data??actualBody?.result??actualBody;acceptedIds.push(result?.id??null);
  console.log('P42 synthetic HTTP response',JSON.stringify(actualBody));
  if(loseFirstResponse){loseFirstResponse=false;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Synthetic response lost after server commit'})});return}
  await route.fulfill({status:actual.status(),headers:actual.headers(),body:JSON.stringify(actualBody)});
 });
 await modal.getByRole('button',{name:'실적 보고',exact:true}).click();
 await page.getByText(/이전 제출 응답을 확인하지 못했습니다/).waitFor();
 assert.ok(acceptedIds[0],`HTTP 201 response has no result id; response count=${acceptedIds.length}`);
 const accepted=await prisma.productionResult.findUnique({where:{id:acceptedIds[0]}});
 assert.ok(accepted,`HTTP 201 result ${acceptedIds[0]} is durable in the synthetic database`);
 assert.equal(accepted.operationId,op.id);
 assert.equal(await prisma.productionResult.count({where:{operationId:op.id}}),1);
 const initialEvents=await prisma.mesOutbox.findMany({where:{type:'com.ax.mes.production-result.recorded.v1'}});assert.equal(initialEvents.filter(x=>x.payload.operationId===op.id).length,1);
 await modal.getByRole('button',{name:'취소'}).click();await page.getByRole('button',{name:'실적입력'}).first().click();
 const retryModal=page.locator('.fixed.inset-0').last(),retryFields=retryModal.locator('input[type=number]');
 await page.getByText(/이전 제출 응답을 확인하지 못했습니다/).waitFor();assert.equal(await retryFields.nth(0).inputValue(),'4');assert.equal(await retryFields.nth(1).inputValue(),'1');
 assert.equal(await retryFields.nth(0).isDisabled(),true);assert.equal(await retryModal.locator('select').last().inputValue(),'PROCESS');
 await page.getByRole('button',{name:'실적 보고',exact:true}).click();
 await page.getByRole('heading',{name:'생산 실적 보고'}).waitFor({state:'detached'});
 assert.equal(sent.length,2);assert.equal(sent[0].submissionKey,sent[1].submissionKey);assert.deepEqual(sent[0],sent[1]);
 const first=await prisma.productionResult.findFirstOrThrow({where:{operationId:op.id}});
 await page.getByRole('button',{name:'실적입력'}).first().click();const second=page.locator('.fixed.inset-0').last(),fields=second.locator('input[type=number]');
 await fields.nth(0).fill('2');await fields.nth(1).fill('0');await second.getByRole('button',{name:'실적 보고',exact:true}).click();
 const rows=await prisma.productionResult.findMany({where:{operationId:op.id}}),firstRow=rows.find(x=>x.submissionKey===sent[0].submissionKey),secondRow=rows.find(x=>x.submissionKey!==sent[0].submissionKey);
 assert.equal(rows.length,2);assert.ok(firstRow&&secondRow);assert.notEqual(firstRow.submissionKey,secondRow.submissionKey);assert.equal(Number(firstRow.goodQty),4);assert.equal(Number(secondRow.goodQty),2);
 assert.equal(Number((await prisma.operation.findUniqueOrThrow({where:{id:op.id}})).actualQty),6);
 const events=await prisma.mesOutbox.findMany({where:{type:'com.ax.mes.production-result.recorded.v1'}});assert.equal(events.filter(x=>x.payload.operationId===op.id).length,2);
 assert.ok(first.id);assert.deepEqual(pageErrors,[]);
 console.log('P42 browser: synthetic response loss + keyed retry reused one result/outbox; separate partial report used a new key');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
