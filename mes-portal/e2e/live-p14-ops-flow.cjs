/* Real Portal + Nest + fresh local synthetic PostgreSQL only. */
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
const prisma=new PrismaClient();const password=randomUUID();let adminToken,adminId,browser,page;
const result=[];const failures=[];
async function request(method,url,body,extraHeaders={}){
 const r=await fetch(api.origin+'/api'+url,{method,headers:{'Content-Type':'application/json',...(adminToken?{Authorization:`Bearer ${adminToken}`}:{ }),...extraHeaders},...(body===undefined?{}:{body:JSON.stringify(body)})});
 let data;try{data=await r.json()}catch{data=null};assert.ok(r.ok,`${method} ${url} HTTP ${r.status}: ${JSON.stringify(data)}`);return data?.data??data;
}
async function check(id,fn){try{await fn();result.push({id,pass:true});console.log('PASS',id)}catch(e){result.push({id,pass:false,error:String(e)});console.log('FAIL',id,String(e).slice(0,1000))}}
async function open(route){await page.goto(web.origin+route);await page.locator('main').waitFor()}
async function login(){
 const landing='/menu/'+encodeURIComponent('생산')+'?screen=mes-pm-001';
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(landing));
 await page.getByPlaceholder('email@example.com').fill('p14-browser-admin');
 await page.locator('input[type=password]').fill(password);
 await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();
 await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});
}
(async()=>{
 const setup=await request('POST','/auth/setup',{username:'p14-browser-admin',password,name:'P14 Synthetic Admin',email:'p14-browser@example.invalid'},{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET});
 adminToken=setup.token;adminId=setup.user.id;
 const wc=await prisma.workCenter.create({data:{code:'P14-BROWSER-WC',name:'P14 Synthetic Line'}});
 const machine=await prisma.machine.create({data:{machineCode:'P14-BROWSER-M01',name:'P14 Synthetic Press',workCenterId:wc.id}});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 page=await browser.newPage({viewport:{width:1365,height:900}});page.setDefaultTimeout(8000);
 page.on('pageerror',e=>failures.push('pageerror: '+e.message));
 page.on('dialog',d=>d.accept());
 await login();

 await check('P14-B01 PM create/start/complete through operator screen',async()=>{
  await open('/menu/'+encodeURIComponent('생산')+'?screen=mes-pm-001');
  await page.getByRole('button',{name:/PM 등록/}).click();
  const modal=page.locator('.fixed.inset-0').last();
  await modal.getByRole('heading',{name:'PM 요청 등록'}).waitFor();
  await modal.locator('select').nth(0).selectOption(machine.id);
  await modal.getByPlaceholder('예: 유압 실린더 누유 수리').fill('P14 Browser synthetic PM');
  await modal.getByPlaceholder('관찰된 이상 증상 또는 결함 내용').fill('Synthetic vibration');
  await modal.getByRole('button',{name:'등록',exact:true}).click();
  const row=page.getByRole('row').filter({hasText:'P14 Browser synthetic PM'});
  await row.waitFor();await row.getByRole('button',{name:'작업 시작'}).click();
  await row.getByRole('button',{name:'완료 처리'}).click();
  await page.getByPlaceholder('수행한 작업 요약').fill('Synthetic bearing checked');
  await page.getByPlaceholder('0').fill('18');
  await page.getByRole('button',{name:'완료 확정'}).click();
  await row.getByText('완료',{exact:true}).waitFor();
  const saved=await prisma.maintenanceRequest.findFirst({where:{title:'P14 Browser synthetic PM'}});
  assert.equal(saved.status,'COMPLETED');assert.equal(saved.downtime,18);assert.ok(saved.startedAt&&saved.completedAt);
 });

 await check('P14-B02 SOP create/review/approve/obsolete in document screen',async()=>{
  await open('/menu/'+encodeURIComponent('시스템')+'?screen=sys-doc-001');
  await page.getByRole('button',{name:'문서 등록'}).click();
  const title='P14 Browser synthetic SOP';
  const modal=page.locator('.fixed.inset-0').last();
  await modal.getByPlaceholder('문서 제목을 입력하세요').fill(title);
  await modal.getByRole('button',{name:'등록',exact:true}).click();
  await page.getByText(title,{exact:true}).waitFor();
  const doc=await prisma.document.findFirstOrThrow({where:{title}});
  await request('PATCH',`/documents/${doc.id}`,{status:'REVIEW'});
  await page.reload();
  const row=page.getByRole('row').filter({hasText:title});
  await row.getByRole('button',{name:'승인'}).waitFor();
  await row.getByRole('button',{name:'승인'}).click();
  await row.getByText('승인됨',{exact:true}).waitFor();
  const approved=await prisma.document.findUniqueOrThrow({where:{id:doc.id}});
  assert.equal(approved.status,'APPROVED');assert.equal(approved.approvedById,adminId);
  await row.getByRole('button',{name:'폐기'}).click();
  await row.getByText('폐기',{exact:true}).waitFor();
  assert.equal((await prisma.document.findUniqueOrThrow({where:{id:doc.id}})).status,'OBSOLETE');
 });

 await check('P14-B03 AI quality screen shows explicit model-service offline fallback',async()=>{
  const summaryResponse=page.waitForResponse(r=>r.url().includes('/api/ai/quality/summary'));
  await open('/menu/'+encodeURIComponent('품질분석')+'?screen=ai-quality-001');
  await page.locator('main').getByRole('heading',{name:'AI 품질예측 대시보드',exact:true}).waitFor();
  const response=await summaryResponse;assert.equal(response.status(),200);
  const summary=await response.json();assert.equal(summary._fallback,true);
  await page.getByText('AI 서비스 미기동 (시뮬레이션 모드)',{exact:false}).waitFor();
  await page.getByText('데이터 없음',{exact:true}).first().waitFor();
  assert.match(await page.locator('main').innerText(),/시뮬레이션 데이터로 UI를 표시합니다/);
 });

 await check('P14-B04 production dashboard receives live synthetic KPI over socket',async()=>{
  await prisma.machineStatusLog.create({data:{machineId:machine.id,status:'RUNNING',reason:'Synthetic P14 dashboard fixture'}});
  await open('/');
  await page.getByText('실시간 현황',{exact:true}).waitFor();
  await page.getByText('LIVE',{exact:true}).waitFor({timeout:15000});
  await page.getByText('가동 중 설비',{exact:true}).waitFor();
  const running=await prisma.machineStatusLog.count({where:{endedAt:null,status:'RUNNING'}});
  assert.ok(running>=1);
 });

 console.log('P14_BROWSER_RESULTS',JSON.stringify({result,failures}));
 if(result.some(x=>!x.pass)||failures.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();await prisma.$disconnect()});
