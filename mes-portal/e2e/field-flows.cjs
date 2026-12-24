const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.BASE_URL||'http://127.0.0.1:3101';
const path=(category,screen)=>'/menu/'+encodeURIComponent(category)+'?screen='+screen;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1365,height:900}});
 const bad=[];page.on('pageerror',e=>bad.push(e.message));
 await page.route(/localhost:(4000|3010)/,r=>{bad.push('unexpected backend '+r.request().url());return r.abort()});
 const go=async(p)=>{await page.goto(base+p);await page.getByText('데모 데이터 · 조회 전용 (실제 ERP/MES 저장 및 연동은 수행하지 않습니다)',{exact:true}).waitFor()};
 const visible=async(text)=>page.getByText(text,{exact:false}).first().waitFor({timeout:8000});
 const results=[];async function step(id,fn){try{await fn();results.push({id,status:'PASS'});console.log(id,'PASS')}catch(e){results.push({id,status:'FAIL',error:String(e)});console.error(id,String(e))}}
 await step('MES-P01',async()=>{
  await go('/playbooks');await visible('긴급 수주 납기 위험 확인');await page.getByRole('link',{name:'수요계획 > 수주 현황 조회'}).click();
  await page.getByPlaceholder('오더/품목/고객 검색').fill('ERP-2026-001');await page.getByText('ERP-2026-001',{exact:true}).click();
  await visible('WO-2026-001');await visible('64%');
  assert.equal(await page.getByRole('button',{name:/ERP.*동기화/}).isEnabled(),false);
 });
 await step('MES-P02',async()=>{
  await go(path('제조품질','mfgq-001'));await page.locator('main select').first().selectOption('wo-001');await page.getByRole('button',{name:'불합격',exact:true}).click();
  await page.getByRole('row').filter({hasText:'WO-2026-001'}).filter({hasText:'불합격'}).first().waitFor();assert.equal(await page.getByRole('button',{name:'검사 등록'}).isEnabled(),false);
  const row=await page.getByRole('row').filter({hasText:'WO-2026-001'}).filter({hasText:'불합격'}).first().innerText();assert.match(row,/80/);assert.match(row,/72/);assert.match(row,/8/);
  await go(path('제조품질','mfgq-ncr-001'));await visible('NCR-001');
  await go(path('설비','eqp-040'));await page.getByPlaceholder('LOT-… 또는 WO-…').fill('LOT-DEMO-001');
  await page.getByRole('button',{name:/LOT-DEMO-001/}).click();await visible('WO-2026-001');await visible('리플로우');
 });
 await step('MES-P03',async()=>{
  await go(path('생산','mes-mat-001'));await visible('MT-2001');await visible('50%');
  await go(path('물류','log-060'));await page.getByText('부족만',{exact:true}).click();await visible('MT-2001');await visible('-5,000');
  await go(path('물류','log-010'));await visible('MV-003');
 });
 await step('MES-P04',async()=>{
  await go(path('설비','mes-mc-001'));await visible('MCH-C01');
  await go(path('생산','mes-alarm-001'));await visible('MCH-C01 설비 다운');
  await go(path('설비','eqp-002'));await visible('PM-001');
 });
 await step('MES-P05',async()=>{
  await go(path('물류','log-030'));await page.getByPlaceholder('출하번호·고객사·품목코드').fill('SH-003');await visible('SH-003');await visible('60.0%');
 });
 await step('Guide navigation',async()=>{await go('/manual');await page.getByRole('link',{name:'현장 플레이북'}).click();await page.getByRole('heading',{name:'현장 플레이북',exact:true}).waitFor();await page.locator('article').first().waitFor();assert.equal(await page.locator('article').count(),5);const download=page.waitForEvent('download');await page.getByRole('link',{name:'검증용 샘플 CSV 다운로드'}).click();const file=await (await download).path();assert.match(require('node:fs').readFileSync(file,'utf8'),/MES-P05,SH-003,remaining_qty,40,EA/)});
 await page.setViewportSize({width:820,height:900});await step('Fold layout',async()=>{await go('/playbooks');await visible('현장 플레이북');assert.ok(await page.locator('article').first().isVisible());const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false)});
 await browser.close();
 require('node:fs').writeFileSync(process.argv[2]||'/tmp/ax-field-flows.json',JSON.stringify({results,bad},null,2));
 if(bad.length||results.some(r=>r.status!=='PASS'))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
