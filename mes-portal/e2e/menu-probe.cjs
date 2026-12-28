const fs=require('node:fs');
const assert=require('node:assert/strict');
const ts=require('typescript');
const {chromium}=require('playwright');
const source=fs.readFileSync('src/data/menu-data.ts','utf8');
const mod={exports:{}};
new Function('module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(mod,mod.exports);
const entries=mod.exports.getAllMenuItems();
const ids=new Set([...fs.readFileSync('src/components/ScreenRouter.tsx','utf8').matchAll(/^\s*'([^']+)':/gm)].map(m=>m[1]));
(async()=>{
const mapped=entries.filter(e=>ids.has(e.id));
// Baseline from the integrated main E2E inventory; additions are welcome, silent losses are not.
const required=['ai-quality-001','design-001','design-002','design-003','design-004','eqp-002','eqp-004','eqp-011','eqp-020','eqp-022','eqp-040','eqp-050','log-001','log-010','log-011','log-012','log-030','log-031','log-040','log-041','log-045','log-060','log-062','log-090','mes-alarm-001','mes-db-001','mes-item-001','mes-mat-001','mes-mc-001','mes-op-001','mes-op-wc-001','mes-pm-001','mes-wc-001','mes-wo-001','mfgq-001','mfgq-002','mfgq-010','mfgq-012','mfgq-013','mfgq-ncr-001','mrm-010','mrm-020','mrm-021','mrm-031','mrm-032','mrm-033','prod-010','prod-011','prod-020','prod-021','prod-030','prod-031','prod-032','prod-033','prod-034','prod-041','scm-fc-001','scm-ord-001','scm-ord-002','sys-doc-001','sys-role-001','sys-user-001'];
required.push('qa-002','qa-003','mfgq-031');
required.push('mfgq-030','qa-020','qa-031','mrm-004','mrm-013');
required.push('prod-050','prod-052','sys-cfg-002');
required.push('prod-003','prod-004');
required.push('scm-fc-002');
required.push('qa-070','mfgq-021','mfgq-024','mrm-030','prod-002');
required.push('mrm-011','mrm-012','eqp-010');
required.push('mrm-042','mrm-040');
const mappedIds=new Set(mapped.map(x=>x.id));
assert.deepEqual(required.filter(id=>!mappedIds.has(id)),[],'Previously implemented menu route was lost');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});

const cases=process.env.ALL_MENUS==='1'?entries:mapped;
const result=[];
let n=0;
await Promise.all(Array.from({length:4},async()=>{
const page=await browser.newPage();
let network=[],errors=[],mutations=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(/localhost:4000|localhost:3010|\/socket.io\//.test(r.url()))network.push(r.url().replace(/\?.*/,''));if(['POST','PATCH','DELETE'].includes(r.method()))mutations.push(r.method()+' '+r.url());});
await page.route(/localhost:(4000|3010)/,r=>r.abort());
while(n<cases.length){
const e=cases[n++];network=[];errors=[];mutations=[];
try{const res=await page.goto((process.env.BASE_URL||'http://127.0.0.1:3101')+e.path,{waitUntil:'domcontentloaded',timeout:20000});const screen=page.locator('main [data-screen-id="'+e.id+'"]:visible').first();
await screen.waitFor({state:'visible',timeout:15000});
const expectedState=ids.has(e.id)?'implemented':'placeholder';const implementationState=await screen.getAttribute('data-screen-state');assert.equal(implementationState,expectedState,'Wrong screen rendering for '+e.id);
if(expectedState==='implemented')await page.waitForFunction(id=>{const el=[...document.querySelectorAll('[data-screen-id="'+id+'"]')].find(node=>node.getClientRects().length>0);return !!el&&!el.innerText.includes('화면 로딩 중…')},e.id,{timeout:30000});
if((e.id==='prod-003'||e.id==='prod-004')&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){await screen.getByText(/생산계획·작업지시·수주를 변경하거나 확정하지 않습니다/).waitFor({state:'visible',timeout:15000});assert.match(await screen.innerText(),/생산계획·작업지시·수주를 변경하거나 확정하지 않습니다/,'P30 must state that proposed adjustments do not apply');assert.equal(mutations.length,0,'P30 demo must remain read-only');assert.equal(await screen.getByRole('button',{name:/예외 기록|초안 저장/}).count(),0,'P30 demo must expose no write action');}
if(e.id==='eqp-010'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){const demoText=await screen.innerText();assert.match(demoText,/데모 읽기 전용 · 아래는 화면 확인용 고정 fixture/);assert.match(demoText,/실재고 조회 안 함/);assert.equal(mutations.length,0,'P47 demo must never issue inventory writes');assert.equal(network.length,0,'P47 demo must not call live MES API');}
if(e.id==='mrm-042'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.match(await screen.innerText(),/데모 읽기 전용 화면/,'P40 demo must be explicitly read-only');assert.match(await screen.innerText(),/승인된 제약, 용량, 실제 배정 또는 계획 변경을 뜻하지 않습니다/);assert.equal(mutations.length,0,'P40 demo must not write');assert.equal(await screen.getByRole('button',{name:/등록|저장|수정|삭제|적용/}).count(),0,'P40 demo must expose no write action');}
if(e.id==='scm-fc-001'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){await screen.getByText(/DEMO 샘플 데이터/).waitFor({state:'visible',timeout:15000});const forecastText=await screen.innerText();assert.match(forecastText,/고정 fixture/,'forecast fixtures must be explicitly deterministic: '+forecastText.slice(0,800));assert.equal(await screen.getByText('MAPE (평균절대오차율)',{exact:true}).count(),0,'demo must not imply an accuracy score');assert.equal(mutations.length,0);}
if(e.id==='scm-fc-002'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.match(await screen.innerText(),/데모 모드에서는 실제 모델 초안을 조회하지 않습니다/);assert.equal(mutations.length,0);assert.equal(await screen.getByRole('button',{name:/저장|철회|실행|확정/}).count(),0,'demo model drafts must be read-only');}
if(e.id==='mfgq-010'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true')assert.equal(await screen.getByRole('button',{name:'검사 등록',exact:true}).isEnabled(),false,'demo outgoing inspection must stay read-only');
if(['qa-002','qa-003','mfgq-031'].includes(e.id)&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.equal(mutations.length,0,'P24 demo monitoring must not mutate data');assert.match(await screen.innerText(),/실제 검사 기록 조회는 데모 모드에서 제공하지 않습니다/,'demo quality monitoring must disclose unavailable real records');assert.equal(await screen.getByRole('button',{name:/등록|저장|판정|승인|출하|해제/}).count(),0,'demo quality monitoring must expose no write action');}
if(e.id==='mfgq-012'){await screen.getByText(/LOT 검사결과 조회/).first().waitFor({state:'visible',timeout:15000});}
if(e.id==='mfgq-012'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true')assert.equal(await screen.getByRole('button',{name:/검사 등록|판정 등록|중지|해제/}).count(),0,'demo LOT inquiry must expose no mutation action');
if(e.id==='prod-032')assert.match(await screen.innerText(),/생산 유실 분석/,'production loss view must use final-operation KPI contract; got '+(await screen.innerText()).slice(0,1200));
if((e.id==='prod-033'||e.id==='eqp-022')&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.match(await screen.innerText(),e.id==='prod-033'?/Line Stop 현황/:/유실 등록\/분석/);assert.equal(await screen.getByRole('button',{name:/정지 등록|가동 복귀/}).count(),0,'demo equipment downtime must be read-only');}
if((e.id==='log-090'||e.id==='mrm-031'||e.id==='mrm-032'||e.id==='mrm-033')&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.equal(mutations.length,0,'demo MRP inquiry must not mutate data');assert.equal(await screen.getByRole('button',{name:/재고 등록|입출고 등록|저장|삭제|수정|구성 변경/}).count(),0,'demo MRP inquiry must expose no write action');}
if((e.id==='log-001'||e.id==='mrm-021')&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.equal(mutations.length,0,'P21 demo inquiries must not mutate data');assert.equal(await screen.getByRole('button',{name:/계획 생성|이동 확정|자재 등록|저장|삭제|수정/}).count(),0,'P21 demo inquiries must expose no write action');}
if(e.id==='mfgq-013'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.equal(mutations.length,0,'P22 demo rework inquiry must not mutate data');assert.equal(await screen.getByRole('button',{name:'재작업 의뢰 등록'}).isEnabled(),false,'P22 demo rework create must stay disabled');}
if((e.id==='eqp-050'||e.id==='mrm-010')&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.equal(mutations.length,0,'P23 demo machine master must not mutate data');assert.equal(await screen.getByRole('button',{name:'설비 등록',exact:true}).count(),0,'P23 demo machine master must expose no write action');}
if(e.id==='qa-020'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.match(await screen.innerText(),/데모 모드에서는 실제 모델\/LOT 계보 검색을 제공하지 않습니다/);assert.equal(await screen.locator('input').isDisabled(),true);assert.equal(mutations.length,0);}
if(e.id==='mrm-004'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.match(await screen.innerText(),/데모 모드에서는 실제 작업자 skill 기록을 제공하지 않습니다/);assert.equal(mutations.length,0);assert.equal(await screen.getByRole('button',{name:/등록|수정|저장|삭제/}).count(),0);}
if((e.id==='qa-031'||e.id==='mfgq-030')&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.match(await screen.innerText(),/실제 검사 기록 조회는 데모 모드에서 제공하지 않습니다/);assert.equal(mutations.length,0);}
if(e.id==='mrm-013'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.equal(mutations.length,0);assert.equal(await screen.getByRole('button',{name:'PM 등록'}).isEnabled(),false);}
if(e.id==='prod-031'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.equal(mutations.length,0,'P23 demo event inquiry must not mutate data');assert.equal(await screen.getByRole('button',{name:/등록|추가|저장|삭제/}).count(),0,'P23 demo event inquiry must expose no write action');assert.match(await screen.innerText(),/실측 이벤트만/);}
if(['prod-050','prod-052','sys-cfg-002'].includes(e.id)&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.match(await screen.innerText(),/데모 보기 전용/);assert.equal(mutations.length,0,'P26 demo code registry must not send writes');assert.equal(await screen.getByRole('button',{name:'추가'}).count(),0,'P26 demo registry must expose no create action');}
if(e.id==='qa-070'&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){await screen.getByRole('heading',{name:'검사항목 Mapping 정보'}).waitFor({state:'visible',timeout:15000});await screen.getByText('데모 보기 전용',{exact:false}).waitFor({state:'visible',timeout:15000});assert.match(await screen.innerText(),/데모 보기 전용/);assert.match(await screen.innerText(),/판정 규격이나 현장 검사 흐름에는 아직 적용되지 않습니다/);assert.equal(mutations.length,0,'P27 demo mapping screen must not send writes');assert.equal(await screen.getByRole('button',{name:'초안 추가'}).count(),0,'P27 demo mapping screen must expose no write action');}
if(e.id==='prod-041')assert.match(await screen.innerText(),/Lead Time 분석/,'Lead Time screen must use work-order actual timestamps');
if(['mfgq-021','mfgq-024'].includes(e.id)&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.match(await screen.innerText(),/데모 보기 전용/);assert.match(await screen.innerText(),/NCR 종결, 시정조치 승인/);assert.equal(mutations.length,0,'P28 demo quality improvement must not send writes');assert.equal(await screen.getByRole('button',{name:/개선과제 등록|활동 기록|활동 완료 기록/}).count(),0,'P28 demo must hide writes');}
if(['mrm-030','prod-002'].includes(e.id)&&process.env.NEXT_PUBLIC_DEMO_MODE==='true'){assert.match(await screen.innerText(),/데모 보기 전용/);assert.match(await screen.innerText(),/계획·가용능력·OEE 분모/);assert.equal(mutations.length,0,'P29 demo planning baseline must not send writes');assert.equal(await screen.getByRole('button',{name:/달력 등록|날짜 등록|구간 추가|자원 등록/}).count(),0,'P29 demo must hide writes');}
if((e.id==='prod-034'||e.id==='prod-041')&&process.env.NEXT_PUBLIC_DEMO_MODE==='true')assert.equal(await screen.getByRole('button',{name:/실적 입력|결과 보고|등록|저장|삭제/}).count(),0,'P18 read-only analysis screen must not expose write actions');
await page.waitForTimeout(650);const body=await page.locator('body').innerText();result.push({id:e.id,label:e.label,status:res.status(),implementationState,errors:[...errors],net:[...new Set(network)],issue:body.split('\n').filter(x=>/Failed to fetch|불러오지 못|로드 실패|연결 오류|데이터 로드|데이터 조회 실패|연결 실패|Application error|오류 발생/.test(x)).slice(0,4),sample:body.split('\n').slice(-25).join('|').slice(0,230)});}catch(err){result.push({id:e.id,issue:[String(err)]})}
}await page.close();
}));await browser.close();
fs.writeFileSync(process.argv[2]||'/tmp/ax-mes-probe.json',JSON.stringify({total:entries.length,mapped:mapped.length,placeholders:entries.filter(e=>!ids.has(e.id)).map(e=>({id:e.id,label:e.label,path:e.path})),result},null,2));
const failures=result.filter(x=>x.status!==200||x.issue.length||x.errors?.length||x.net?.length);
console.log('menus',entries.length,'tested',cases.length,'mapped',mapped.length,'implemented-rendered',result.filter(x=>x.implementationState==='implemented').length,'placeholder-rendered',result.filter(x=>x.implementationState==='placeholder').length,'errors',failures.length); if(failures.length)process.exitCode=1
if(failures.length)console.error('MENU_PROBE_FAILURES',JSON.stringify(failures));
})().catch(e=>{console.error(e);process.exitCode=1})
