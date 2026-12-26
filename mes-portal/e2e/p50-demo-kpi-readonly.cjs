/* P50 demo dashboard stays labelled and never contacts the live API. */
const assert=require('node:assert/strict'),{chromium}=require('playwright')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const page=await browser.newPage({viewport:{width:1365,height:900}}),apiRequests=[]
  const api=new URL(process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000')
  page.on('request',request=>{if(new URL(request.url()).origin===api.origin)apiRequests.push(request.method()+' '+new URL(request.url()).pathname)})
  await page.goto(process.env.BASE_URL+'/')
  await page.getByText('오프라인 (목업)',{exact:true}).waitFor({timeout:10000})
  assert.equal(apiRequests.length,0,'demo KPI must not contact live API')
  assert.match(await page.locator('body').innerText(),/실시간 현황/)
  console.log('P50 demo Chromium: labelled mock KPI and zero live API requests')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
