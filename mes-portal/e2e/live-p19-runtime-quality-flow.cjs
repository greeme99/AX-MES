/* P19 observed equipment time + final-operation quality, synthetic isolated PostgreSQL only. */
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),path=require('node:path'),{chromium}=require('playwright');
const db=new URL(process.env.DATABASE_URL),api=new URL(process.env.NEXT_PUBLIC_API_URL),web=new URL(process.env.BASE_URL);for(const u of [db,api,web])assert.ok(['localhost','127.0.0.1'].includes(u.hostname));assert.equal(process.env.MES_E2E,'1');assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE,'false');
const {PrismaClient}=require(path.join(process.env.MES_API_DIR,'node_modules/@prisma/client')),prisma=new PrismaClient();let browser,page;const password=randomUUID(),results=[];
const menu=(cat,id)=>'/menu/'+encodeURIComponent(cat)+'?screen='+id;
async function req(method,p,body,token,headers={}){const r=await fetch(api.origin+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return{status:r.status,data:await r.json()}}
async function good(method,p,body,token,headers){const r=await req(method,p,body,token,headers);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:p,status:r.status,data:r.data}));return r.data?.statusCode&&r.data?.data?r.data.data:r.data}
async function check(id,fn){try{await fn();results.push({id,pass:true});console.log('PASS',id)}catch(e){results.push({id,pass:false,error:String(e).slice(0,500)});console.error('FAIL',id,String(e).slice(0,500))}}
(async()=>{
 const setup=await good('POST','/auth/setup',{username:'p19-admin',name:'P19 synthetic admin',email:'p19-admin@example.invalid',password},null,{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET});
 const roles=await good('GET','/roles',undefined,setup.token);for(const code of ['MANAGER','VIEWER'])await good('POST','/users',{username:'p19-'+code.toLowerCase(),name:'P19 '+code,email:'p19-'+code.toLowerCase()+'@example.invalid',password,roleId:roles.find(r=>r.code===code).id},setup.token);
 const manager=(await good('POST','/auth/login',{username:'p19-manager',password},null)).token,viewer=(await good('POST','/auth/login',{username:'p19-viewer',password},null)).token;
 const suffix=randomUUID().slice(0,8),wc=await prisma.workCenter.create({data:{code:'P19-'+suffix,name:'P19 synthetic center'}});
 const machine=await prisma.machine.create({data:{machineCode:'P19-M-'+suffix,name:'P19 synthetic machine',workCenterId:wc.id}});
 const now=new Date(),midnight=new Date(now);midnight.setHours(0,0,0,0);
 await prisma.machineStatusLog.createMany({data:[
  {machineId:machine.id,status:'RUNNING',startedAt:new Date(midnight.getTime()-30*60000),endedAt:null,reason:'synthetic cross-midnight open state'},
  {machineId:machine.id,status:'RUNNING',startedAt:new Date(midnight.getTime()+5*60000),endedAt:null,reason:'synthetic overlapping duplicate interval'},
 ]});
 const itemA=await prisma.item.create({data:{itemCode:'P19-EA-'+suffix,name:'P19 synthetic EA item',itemType:'PRODUCT',unit:'EA'}});
 const itemB=await prisma.item.create({data:{itemCode:'P19-KG-'+suffix,name:'P19 synthetic KG item',itemType:'PRODUCT',unit:'KG'}});
 const itemC=await prisma.item.create({data:{itemCode:'P19-BOX-'+suffix,name:'P19 zero-output item',itemType:'PRODUCT',unit:'BOX'}});
 const rows=[];
 for(const [item,mark] of [[itemA,'A'],[itemB,'B'],[itemC,'C']]){
  const routing=await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'P19-FINAL',operationName:'P19 final step',workCenterId:wc.id}]}}});
  const po=await prisma.productionOrder.create({data:{erpOrderNo:'P19-PO-'+mark+'-'+suffix,itemId:item.id,planQty:10,dueDate:new Date(Date.now()+86400000),status:'RELEASED',customer:'Synthetic only'}});
  const result=await good('POST','/production-orders/'+po.id+'/work-orders',{qty:10},manager),wo=result.workOrders[0];
  await good('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'},manager);
  const op=(await good('GET','/operations/by-work-order/'+wo.id,undefined,manager))[0];
  await prisma.productionResult.createMany({data:[{operationId:op.id,goodQty:mark==='C'?0:4,defectQty:mark==='C'?0:1,defectCode:'P19-SYN',note:'P19 synthetic first partial report'},{operationId:op.id,goodQty:mark==='C'?0:4,defectQty:mark==='C'?0:1,defectCode:'P19-SYN',note:'P19 synthetic second partial report'}]});
  rows.push({item,wo,op});
 }
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function login(user,dest){page=await browser.newPage({viewport:{width:1365,height:900}});await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(dest));await page.getByPlaceholder('email@example.com').fill(user);await page.locator('form input[type=password]').fill(password);await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000})}
 await login('p19-manager',menu('설비','eqp-021'));
 await check('P19-01 midnight-crossing/open overlapping logs are clipped and deduplicated',async()=>{
  const data=await good('GET','/machines/'+machine.id+'/oee',undefined,manager);
  assert.equal(data.date,now.toLocaleDateString('en-CA',{timeZone:'Asia/Seoul'}));assert.equal(data.timeZone,'Asia/Seoul');
  assert.ok(data.totalMin>=0);assert.ok(data.runningMin<=data.totalMin+1,'runtime cannot exceed elapsed window');assert.ok(data.runningMin>=Math.max(0,data.totalMin-2),'continuous RUNNING state across midnight is retained');assert.ok(data.unobservedMin<=1);
  await page.getByRole('heading',{name:'설비 관측 상태시간'}).waitFor({timeout:8000});await page.getByText(/계획 대비 효율\/OEE 아님/).waitFor({timeout:5000});await page.getByText(/Asia\/Seoul/).waitFor({timeout:5000});await page.getByText(/가동/).first().waitFor({timeout:5000});
 });
 await check('P19-02 final-operation output quality aggregates partial reports per unit',async()=>{
  await page.goto(web.origin+menu('제조품질','mfgq-003'));await page.getByRole('heading',{name:'최종공정 불량률'}).waitFor({timeout:8000});
  await page.getByText(/P19-EA-/).waitFor({timeout:7000});await page.getByText(/P19-KG-/).waitFor({timeout:7000});
  assert.match(await page.locator('body').innerText(),/20\.00%/);await page.getByText(/중간 공정 검사 누계\/전체 공정 불량률이 아닙니다/).waitFor({timeout:5000});
 });
 await check('P19-03 viewer can read both KPIs without mutation requests',async()=>{
  await page.context().close();await login('p19-viewer',menu('설비','eqp-021'));let writes=0;page.on('request',r=>{if(r.url().includes('/api/')&&['POST','PATCH','DELETE'].includes(r.method()))writes++});
  await page.getByRole('heading',{name:'설비 관측 상태시간'}).waitFor({timeout:8000});await page.goto(web.origin+menu('제조품질','mfgq-003'));await page.getByRole('heading',{name:'최종공정 불량률'}).waitFor({timeout:8000});assert.equal(writes,0);
  assert.equal((await req('PATCH','/machines/'+machine.id+'/status',{status:'DOWN',reason:'viewer should be denied'},viewer)).status,403);
 });
 console.log(JSON.stringify(results));if(results.some(x=>!x.pass))process.exitCode=1
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await prisma.$disconnect()});
