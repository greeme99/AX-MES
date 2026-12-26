/* P48 demo route must not contact the live API, even when refresh is clicked. */
const assert=require('node:assert/strict'),{chromium}=require('playwright')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const page=await browser.newPage({viewport:{width:1365,height:900}}),pingRequests=[]
  page.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/api/health/ping'))pingRequests.push(request.url())})
  await page.goto(process.env.BASE_URL+'/menu/'+encodeURIComponent('MRM')+'?screen=mrm-040')
  const screen=page.locator('[data-screen-id="mrm-040"]')
  await screen.getByRole('heading',{name:'시스템 운영 상태 진단'}).waitFor({timeout:10000})
  assert.match(await screen.getByTestId('portal-mode').innerText(),/Demo/)
  assert.match(await screen.getByTestId('api-probe-state').innerText(),/live API 확인 안 함/)
  assert.match(await screen.innerText(),/API 주소 설정: 미설정/)
  assert.equal(await screen.getByRole('button',{name:'상태 새로고침'}).isDisabled(),true)
  assert.match(await screen.innerText(),/DB·ERP·재고·전표.*검사하지 않습니다/)
  assert.equal(pingRequests.length,0,'demo diagnostics must not probe the live API')
  console.log('P48 demo Chromium: explicit demo/config label; health ping skipped; refresh disabled')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
