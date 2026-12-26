/* P45 public demo inventory is browse-only; never issue an inventory write. */
const assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 const page=await browser.newPage({viewport:{width:1365,height:900}}),writes=[];
 page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname.endsWith('/api/inventory/movements'))writes.push(r.url())});
 await page.goto(process.env.BASE_URL+'/menu/'+encodeURIComponent('물류')+'?screen=log-060');
 await page.getByRole('heading',{name:'재고/WIP 관리'}).waitFor({timeout:10000});
 const register=page.getByRole('button',{name:'입출고 등록',exact:true});assert.ok(await register.isDisabled(),'demo inventory must remain read-only');
 await register.evaluate(element=>element.click());assert.equal(await page.getByRole('heading',{name:'입출고 등록'}).count(),0);
 assert.equal(writes.length,0,'demo UI must not issue a stock movement POST');
 console.log('P45 demo Chromium: inventory register disabled and no stock write sent');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
