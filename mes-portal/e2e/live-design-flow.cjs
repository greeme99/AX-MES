/* Current portal + strict Nest API + new local PostgreSQL only. */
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
const prisma=new PrismaClient();const pass=randomUUID(),outcomes=[];
let browser,page,token;
async function req(method,endpoint,body,headers={}){
 const r=await fetch(api.origin+'/api'+endpoint,{method,headers:{'content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const payload=await r.json();assert.ok(r.ok,JSON.stringify({endpoint,status:r.status,message:payload.message}));return payload.data??payload
}
const route=(category,id)=>'/menu/'+encodeURIComponent(category)+'?screen='+id;
const product=route('제조설계','design-001'), bom=route('제조설계','design-002'), routing=route('제조설계','design-003'), standard=route('제조설계','design-004');
const workcenters=route('MRM','mes-wc-001'),operators=route('MRM','mes-op-wc-001'),wo=route('생산','mes-wo-001');
async function check(name,fn){try{await fn();outcomes.push({name,pass:true});console.log('PASS',name)}catch(e){outcomes.push({name,pass:false,error:String(e)});console.log('FAIL',name,String(e).slice(0,450))}}
async function navigate(url){await page.goto(web.origin+url);await page.locator('main').waitFor()}
async function login(username){
 if(page)await page.context().close();
 page=await browser.newPage({viewport:{width:1365,height:900}});page.setDefaultTimeout(6500);
 await page.goto(web.origin+'/login?callbackUrl='+encodeURIComponent(product));
 await page.getByPlaceholder('email@example.com').fill(username);
 await page.locator('form input[type=password]').fill(pass);
 await page.locator('form').getByRole('button',{name:'로그인',exact:true}).click();
 await page.waitForURL(u=>u.pathname.startsWith('/menu/'),{timeout:20000});
}
async function absentOrDisabled(l){for(const el of await l.all()) assert.ok(!(await el.isVisible())||!(await el.isEnabled()),'Unauthorized mutation control enabled')}
(async()=>{
 await req('POST','/auth/setup',{username:'design-admin',password:pass,name:'Synthetic design admin',email:'design@example.invalid'},{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET});
 token=(await req('POST','/auth/login',{username:'design-admin',password:pass})).token;
 const roles=await req('GET','/roles');const viewer=roles.find(x=>x.code==='VIEWER');assert.ok(viewer);
 await req('POST','/users',{username:'design-viewer',name:'Synthetic viewer',email:'viewer@example.invalid',password:pass,roleId:viewer.id});
 const seed=(code,itemType,unit)=>prisma.item.create({data:{itemCode:code,name:code,itemType,unit}});
 const fg=await seed('P13-FG','PRODUCT','EA'),semi=await seed('P13-SEMI','SEMI_PRODUCT','EA'),part=await seed('P13-PART','COMPONENT','EA'),raw=await seed('P13-RAW','RAW_MATERIAL','G');
 const wc=await prisma.workCenter.create({data:{code:'P13-WC',name:'P13 Center'}});
 await prisma.operator.create({data:{employeeNo:'P13-OP',name:'P13 Operator',skills:['ASSEMBLY']}});
 await prisma.bom.create({data:{parentItemId:fg.id,version:'P13',lines:{create:[{sequence:1,componentItemId:part.id,quantity:2},{sequence:2,componentItemId:raw.id,quantity:3}]}}});
 await prisma.routing.create({data:{itemId:fg.id,version:'P13',steps:{create:[{sequence:1,operationCode:'P13-ASSY',operationName:'P13 Assembly',workCenterId:wc.id,standardTimeMin:2.5,note:'P13 SOP'},{sequence:2,operationCode:'P13-QC',operationName:'P13 Inspect',workCenterId:wc.id,standardTimeMin:1.5,isInspection:true}]}}});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 await login('design-admin');
 await check('DESIGN-01 actual item enum filter (semi and raw)',async()=>{
  await navigate(product);
  const respFor=()=>page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/items')&&new URL(r.url()).searchParams.has('itemType'));
  const semiResp=respFor();await page.getByRole('button',{name:'반제품',exact:true}).click();const sr=await semiResp;
  assert.equal(sr.status(),200);assert.equal(new URL(sr.url()).searchParams.get('itemType'),'SEMI_PRODUCT');
  await page.getByRole('row').filter({hasText:semi.itemCode}).waitFor();
  assert.equal(await page.getByRole('row').filter({hasText:fg.itemCode}).count(),0);
  const rawResp=respFor();await page.getByRole('button',{name:'원자재',exact:true}).click();const rr=await rawResp;
  assert.equal(rr.status(),200);assert.equal(new URL(rr.url()).searchParams.get('itemType'),'RAW_MATERIAL');
  await page.getByRole('row').filter({hasText:raw.itemCode}).waitFor();
 });
 await check('DESIGN-02 actual component creation and continuous typing',async()=>{
  await navigate(product);await page.getByRole('button',{name:'품목 등록',exact:true}).first().click();
  const code=page.getByPlaceholder('예: FG-A001');await code.pressSequentially('P13-NEW');
  assert.equal(await code.inputValue(),'P13-NEW');
  await page.getByPlaceholder('예: 전자 컨트롤 보드 A').fill('P13 New Component');
  await page.locator('select').last().selectOption('COMPONENT');
  await page.getByRole('button',{name:'품목 등록',exact:true}).last().click();
  await page.getByText('P13 New Component',{exact:true}).waitFor();
  assert.equal((await prisma.item.findUnique({where:{itemCode:'P13-NEW'}})).itemType,'COMPONENT');
 });
 await check('DESIGN-03 actual mixed-unit BOM details are not summed across units',async()=>{
  await navigate(bom);await page.getByRole('button',{name:/P13-FG/}).click();
  await page.getByText('P13-PART',{exact:true}).first().waitFor();await page.getByText('P13-RAW',{exact:true}).first().waitFor();
  await page.getByText(/총 소요량.*2\.000 EA.*3\.000 G/).waitFor();
 });
 await check('DESIGN-04 actual routing and work standard process evidence',async()=>{
  await navigate(routing);await page.getByRole('button',{name:/P13-FG/}).click();
  await page.getByText('P13-ASSY',{exact:true}).waitFor();await page.getByText('P13-QC',{exact:true}).waitFor();
  await navigate(standard);await page.getByRole('button',{name:/P13-FG/}).click();
  await page.getByText('P13 SOP',{exact:true}).waitFor();
 });
 await check('DESIGN-05 WO creation selector accepts actual semi product',async()=>{
  await navigate(wo);await page.getByRole('button',{name:'작업지시 생성'}).first().click();
  await page.getByText('품목 선택…',{exact:true}).waitFor({state:'attached'});
  await page.locator('option').filter({hasText:'P13-SEMI'}).waitFor({state:'attached'});
  assert.ok(await page.locator('option').filter({hasText:'P13-FG'}).count());
 });
 await login('design-viewer');
 await check('DESIGN-06 viewer can read items but lacks admin mutation controls',async()=>{
  await navigate(product);await page.getByText('P13-FG',{exact:true}).first().waitFor();
  await absentOrDisabled(page.getByRole('button',{name:'품목 등록',exact:true}));
  const row=page.getByRole('row').filter({hasText:'P13-FG'});await absentOrDisabled(row.getByRole('button'));
 });
 await check('DESIGN-07 viewer workcenter/operator read-only actions',async()=>{
  for(const [url,text] of [[workcenters,'P13 Center'],[operators,'P13 Operator']]){
   await navigate(url);await page.getByText(text,{exact:true}).first().waitFor();
   await absentOrDisabled(page.getByRole('button',{name:'등록',exact:true}));
   await absentOrDisabled(page.locator('button[title="수정"],button[title="삭제"],button[title="비활성화"]'));
   await page.getByText(text,{exact:true}).first().click();
   await absentOrDisabled(page.getByRole('button',{name:'수정',exact:true}));
   await absentOrDisabled(page.getByRole('button',{name:'삭제',exact:true}));
   await absentOrDisabled(page.getByRole('button',{name:'비활성화',exact:true}));
  }
 });
 console.log(JSON.stringify(outcomes)); if(outcomes.some(x=>!x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();await prisma.$disconnect()});
