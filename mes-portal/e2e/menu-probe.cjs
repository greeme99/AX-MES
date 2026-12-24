const fs=require('node:fs');
const ts=require('typescript');
const {chromium}=require('playwright');
const source=fs.readFileSync('src/data/menu-data.ts','utf8');
const mod={exports:{}};
new Function('module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(mod,mod.exports);
const entries=mod.exports.getAllMenuItems();
const ids=new Set([...fs.readFileSync('src/components/ScreenRouter.tsx','utf8').matchAll(/^\s*'([^']+)':/gm)].map(m=>m[1]));
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const mapped=entries.filter(e=>ids.has(e.id));
const cases=process.env.ALL_MENUS==='1'?entries:mapped;
const result=[];
let n=0;
await Promise.all(Array.from({length:4},async()=>{
const page=await browser.newPage();
let network=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(/localhost:4000|localhost:3010|\/socket.io\//.test(r.url()))network.push(r.url().replace(/\?.*/,''));});
await page.route(/localhost:(4000|3010)/,r=>r.abort());
while(n<cases.length){
const e=cases[n++];network=[];errors=[];
try{const res=await page.goto((process.env.BASE_URL||'http://127.0.0.1:3101')+e.path,{waitUntil:'domcontentloaded',timeout:20000});await page.waitForTimeout(650);const body=await page.locator('body').innerText();result.push({id:e.id,label:e.label,status:res.status(),errors:[...errors],net:[...new Set(network)],issue:body.split('\n').filter(x=>/Failed to fetch|불러오지 못|로드 실패|연결 오류|데이터 로드|데이터 조회 실패|연결 실패|Application error|오류 발생/.test(x)).slice(0,4),sample:body.split('\n').slice(-25).join('|').slice(0,230)});}catch(err){result.push({id:e.id,issue:[String(err)]})}
}await page.close();
}));await browser.close();
fs.writeFileSync(process.argv[2]||'/tmp/ax-mes-probe.json',JSON.stringify({total:entries.length,mapped:mapped.length,placeholders:entries.filter(e=>!ids.has(e.id)).map(e=>({id:e.id,label:e.label,path:e.path})),result},null,2));
const failures=result.filter(x=>x.status!==200||x.issue.length||x.errors?.length||x.net?.length);
console.log('menus',entries.length,'tested',cases.length,'mapped',mapped.length,'errors',failures.length); if(failures.length)process.exitCode=1
})().catch(e=>{console.error(e);process.exitCode=1})
