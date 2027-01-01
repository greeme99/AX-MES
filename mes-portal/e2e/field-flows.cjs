const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.env.BASE_URL||'http://127.0.0.1:3101';
const path=(category,screen)=>'/menu/'+encodeURIComponent(category)+'?screen='+screen;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1365,height:900}});
 const bad=[],mutations=[];
 page.on('pageerror',e=>bad.push(e.message));
 page.on('request',r=>{if(['POST','PATCH','DELETE'].includes(r.method())&&/localhost:(4000|3010)/.test(r.url()))mutations.push(r.method()+' '+r.url())});
 await page.route(/localhost:(4000|3010)/,r=>r.abort());
 const go=async(p)=>{const response=await page.goto(base+p,{waitUntil:'domcontentloaded'});assert.ok(response?.ok(),p+' HTTP status');await page.getByText('데모 데이터 · 조회 전용 (실제 ERP/MES 저장 및 연동은 수행하지 않습니다)',{exact:true}).waitFor({timeout:10000});const screenId=new URL(base+p).searchParams.get('screen');if(screenId){const screen=page.locator('main [data-screen-id="'+screenId+'"]:visible').first();await screen.waitFor({state:'visible',timeout:12000});await page.waitForFunction(id=>{const el=[...document.querySelectorAll('main [data-screen-id="'+id+'"]')].find(n=>n.getClientRects().length>0);return !!el&&!el.innerText.includes('화면 로딩 중…')},screenId,{timeout:12000});await page.waitForTimeout(750);assert.equal(new URL(page.url()).searchParams.get('screen'),screenId,p+' screen query must persist');await screen.waitFor({state:'visible',timeout:12000})}return response};
 const visible=async(text)=>page.getByText(text,{exact:false}).first().waitFor({timeout:8000});
 const results=[];async function step(id,fn){try{await fn();results.push({id,status:'PASS'});console.log(id,'PASS')}catch(e){const detail=(await page.locator('main').innerText().catch(()=>'' )).slice(0,3000);results.push({id,status:'FAIL',error:String(e),detail});console.error(id,String(e),detail)}}
 await step('Legacy demo P01: order and production progress',async()=>{
  await go(path('수요계획','scm-ord-001'));await page.getByPlaceholder('오더/품목/고객 검색').fill('ERP-2026-001');await visible('ERP-2026-001');await visible('64%');assert.equal(await page.getByRole('button',{name:/ERP.*동기화/}).isEnabled(),false);
 });
 await step('Legacy demo P02: inspection, NCR and LOT',async()=>{
  await go(path('제조품질','mfgq-001'));await page.locator('main select').first().selectOption('wo-001');await page.getByRole('button',{name:'불합격',exact:true}).click();
  const row=page.getByRole('row').filter({hasText:'WO-2026-001'}).filter({hasText:'불합격'}).first();await row.waitFor();assert.equal(await page.getByRole('button',{name:'검사 등록'}).isEnabled(),false);assert.match(await row.innerText(),/80/);assert.match(await row.innerText(),/72/);assert.match(await row.innerText(),/8/);
  await go(path('제조품질','mfgq-ncr-001'));await visible('NCR-001');await go(path('설비','eqp-040'));await page.getByPlaceholder('LOT-… 또는 WO-…').fill('LOT-DEMO-001');await page.getByRole('button',{name:/LOT-DEMO-001/}).click();await visible('WO-2026-001');
  await go(path('제조품질','mfgq-020'));await visible('라인 Audit 관찰 초안');await visible('데모 보기 전용');assert.equal(await page.getByRole('button',{name:'관찰 초안 등록'}).count(),0,'demo line observations have no write action');
 });
 await step('Legacy demo P03: material and stock distinction',async()=>{
  await go(path('생산','mes-mat-001'));await visible('작업지시를 스캔하거나 명시적으로 선택하세요.');
  assert.equal(await page.getByRole('button',{name:'자재 추가'}).isEnabled(),false);
  await page.getByRole('textbox',{name:'자재투입 작업지시 바코드'}).fill('WO-2026-001');
  await page.getByRole('textbox',{name:'자재투입 작업지시 바코드'}).press('Enter');
  await visible('MT-2001');await visible('50%');await go(path('물류','log-060'));await page.getByText('부족만',{exact:true}).click();await visible('MT-2001');await visible('-5,000');await go(path('물류','log-010'));await visible('MV-003');
 });
 await step('Legacy demo P04: equipment and PM',async()=>{
  await go(path('설비','mes-mc-001'));await visible('MCH-C01');await go(path('생산','mes-alarm-001'));await visible('MCH-C01 설비 다운');await go(path('설비','eqp-002'));await visible('PM-001');
 });
 await step('Legacy demo P05: partial shipment is an example only',async()=>{
  await go(path('물류','log-030'));await page.getByPlaceholder('출하번호·고객사·품목코드').fill('SH-003');await visible('SH-003');await visible('60.0%');assert.match(await page.locator('main').innerText(),/데모|조회 전용/);
 });
 await step('MES-P34-01: ten playbooks and data completeness',async()=>{
  await go('/playbooks');await page.getByRole('heading',{name:'현장 플레이북',exact:true}).waitFor();const articles=page.locator('article[data-playbook-id]');assert.equal(await articles.count(),10);
  for(const id of ['MES-P01','MES-P02','MES-P03','MES-P04','MES-P05','MES-P06','MES-P07','MES-P08','MES-P09','MES-P10']){
   const card=page.locator('article[data-playbook-id="'+id+'"]');assert.ok(await card.isVisible(),id);
   for(const label of ['선행 조건','예외 발생 시','현장 대응','완료 기준','합성 E2E 근거'])assert.equal(await card.getByRole('heading',{name:label,exact:true}).count(),1,id+' '+label);
   assert.ok((await card.innerText()).includes('조회 전용'),id+' demo read-only note');
  }
  assert.match(await page.locator('main').innerText(),/구현 83개, placeholder 81개/);
  assert.match(await page.locator('main').innerText(),/별칭 경로는 별도 기능으로 중복 계산하지 않습니다/);
 });
 await step('MES-P34-02: all linked menu routes are real screens',async()=>{
  await go('/playbooks');const articles=page.locator('article[data-playbook-id]');assert.equal(await articles.count(),10);
  const routeGroups=await articles.evaluateAll(cards=>cards.map(card=>[...card.querySelectorAll('ol a')].map(link=>link.href)));
  assert.equal(routeGroups.length,10);
  for(const routes of routeGroups){
   assert.ok(routes.length>=2);
   for(const href of routes){
    const parsed=new URL(href,base),screenId=parsed.searchParams.get('screen');assert.ok(screenId,'linked menu screen id');
    const response=await page.goto(href,{waitUntil:'domcontentloaded'});assert.ok(response?.ok(),href+' HTTP');
    const screen=page.locator('main [data-screen-id="'+screenId+'"]:visible').first();await screen.waitFor({state:'visible',timeout:10000});
    assert.equal(await screen.getAttribute('data-screen-state'),'implemented',screenId+' must not be a placeholder');
    await page.waitForFunction(id=>{const el=[...document.querySelectorAll('main [data-screen-id="'+id+'"]')].find(n=>n.getClientRects().length>0);return !!el&&!el.innerText.includes('화면 로딩 중…')},screenId,{timeout:12000});
    assert.match(await page.locator('body').innerText(),/데모 데이터 · 조회 전용/);
   }
  }
 });
 await step('MES-P34-03: forecast source stays separate from accuracy',async()=>{
  await go(path('수요계획','scm-fc-001'));await visible('DEMO 샘플 데이터');const text=await page.locator('main').innerText();assert.match(text,/고정 fixture/);assert.doesNotMatch(text,/MAPE \(평균절대오차율\)/);
  await go(path('수요계획','scm-fc-002'));await visible('데모 모드에서는 실제 모델 초안을 조회하지 않습니다');assert.match(await page.locator('main').innerText(),/실제 모델 초안을 조회하지 않습니다/);
 });
 await step('Guide index download and Fold layout',async()=>{
  await go('/manual');await page.getByRole('link',{name:'현장 플레이북 10개 보기'}).click();await page.getByRole('heading',{name:'현장 플레이북',exact:true}).waitFor();
  const download=page.waitForEvent('download');await page.getByRole('link',{name:'현장 플레이북 인덱스 CSV 다운로드'}).click();const file=await download.then(x=>x.path());const text=fs.readFileSync(file,'utf8');for(let i=1;i<=10;i++)assert.match(text,new RegExp('MES-P'+String(i).padStart(2,'0')));
  for(const width of [820,390]){await page.setViewportSize({width,height:900});const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false,'Fold/mobile width '+width);assert.ok(await page.locator('article[data-playbook-id]').first().isVisible())}
 });
 await browser.close();fs.writeFileSync(process.argv[2]||'/tmp/ax-field-flows.json',JSON.stringify({results,bad,mutations},null,2));
 if(bad.length||mutations.length||results.some(r=>r.status!=='PASS'))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
