/* Real HTTP API + isolated PostgreSQL. Never run against existing MES data. */
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid');
assert.ok(['localhost','127.0.0.1'].includes(db.hostname)&&db.pathname==='/mes_e2e','Use a new LOCAL mes_e2e database only');
assert.equal(process.env.MES_E2E,'1','Explicit synthetic E2E opt-in required');
process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';process.env.JWT_SECRET=randomUUID();
process.env.OUTBOX_RELAY_MS='3600000';process.env.EVENT_RELAY_MAP='{}';
require('reflect-metadata');
const {NestFactory}=require('@nestjs/core');
const {ValidationPipe}=require('@nestjs/common');
const {AppModule}=require('../dist/src/app.module');
const {PrismaService}=require('../dist/src/prisma/prisma.service');
let app, prisma, base, token;
async function req(method,path,body){
 const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw}
 return {status:r.status,data:data?.data&&'statusCode' in data?data.data:data};
}
function good(r,status=200){assert.equal(r.status,status,JSON.stringify(r.data));return r.data}
function bad(r,allowed=[400,409]){assert.ok(allowed.includes(r.status),JSON.stringify(r));return r}
before(async()=>{
 app=await NestFactory.create(AppModule,{logger:['error','warn']});
 app.setGlobalPrefix('api');app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true,transformOptions:{enableImplicitConversion:true}}));
 await app.listen(0,'127.0.0.1');
 base=await app.getUrl();prisma=app.get(PrismaService);
 const setup=good(await req('POST','/auth/setup',{username:'e2e-admin',password:randomUUID(),name:'E2E Synthetic',email:'e2e@example.invalid'}),201);
 token=setup.token;assert.ok(token);
 await seed();
});
after(async()=>{if(app)await app.close()});


process.env.TZ='Asia/Seoul';
let fg,part,kg,wc,routing,steps;
const day=new Date();day.setHours(12,0,0,0);
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const stamp=(d,h)=>{const x=new Date(d);x.setHours(h,0,0,0);return x};
async function wo(no,item,extras={}){return prisma.workOrder.create({data:{woNumber:no,itemId:item.id,plannedQty:10,plannedStart:day,plannedEnd:stamp(day,23),status:'PLANNED',...extras}})}
async function seed(){
 fg=await prisma.item.create({data:{itemCode:'P8-FG',name:'Synthetic final',itemType:'PRODUCT',unit:'EA'}});
 part=await prisma.item.create({data:{itemCode:'P8-PART',name:'Synthetic part',itemType:'COMPONENT',unit:'EA'}});
 kg=await prisma.item.create({data:{itemCode:'P8-KG',name:'Synthetic weight',itemType:'SEMI_PRODUCT',unit:'KG'}});
 wc=await prisma.workCenter.create({data:{code:'P8-WC',name:'Synthetic center'}});
 routing=await prisma.routing.create({data:{itemId:fg.id,version:'1',steps:{create:[{sequence:1,operationCode:'A',operationName:'Assembly',standardTimeMin:1,workCenterId:wc.id},{sequence:9,operationCode:'B',operationName:'Final',standardTimeMin:1,workCenterId:wc.id}]}},include:{steps:{orderBy:{sequence:'asc'}}}});steps=routing.steps;
}
test('P8-01 same business day includes local midnight and late evening, excludes tomorrow',async()=>{
 await wo('P8-MIDNIGHT',fg,{plannedStart:stamp(day,0)});await wo('P8-LATE',fg,{plannedStart:stamp(day,22)});const tomorrow=new Date(day);tomorrow.setDate(day.getDate()+1);await wo('P8-TOMORROW',fg,{plannedStart:stamp(tomorrow,0)});
 const r=good(await req('GET','/work-orders?plannedStartFrom='+dateKey(day)+'&plannedStartTo='+dateKey(day)+'&limit=50'));assert.deepEqual(r.data.map(w=>w.woNumber).sort(),['P8-LATE','P8-MIDNIGHT']);
});
test('P8-02 component plan scope includes component/semi-product only, authoritative count and quantities by unit',async()=>{
 await prisma.workOrder.createMany({data:Array.from({length:105},(_,i)=>({woNumber:'P8-BULK-'+i,itemId:part.id,plannedQty:1,plannedStart:day,plannedEnd:stamp(day,23),status:'PLANNED'}))});
 await wo('P8-WEIGHT',kg,{plannedQty:2.125,completedQty:1.125,status:'COMPLETED'});
 await wo('P8-CANCEL',part,{plannedQty:900,status:'CANCELLED'});
 const url='/work-orders?planScope=components&plannedStartFrom='+dateKey(day)+'&plannedStartTo='+dateKey(day)+'&limit=50';
 const r=good(await req('GET',url));assert.equal(r.total,107);assert.equal(r.data.length,50);assert.ok(r.data.every(w=>['COMPONENT','SEMI_PRODUCT'].includes(w.item.itemType)));
 const sum=good(await req('GET',url.replace('/work-orders?','/work-orders/plan-summary?')));assert.equal(sum.total,107);assert.equal(sum.activeTotal,106);assert.equal(sum.completed,1);
 assert.deepEqual(sum.byUnit.map(x=>[x.unit,Number(x.plannedQty),Number(x.completedQty)]).sort(),[['EA',105,0],['KG',2.125,1.125]]);
 const q=good(await req('GET',url+'&search=P8-KG'));assert.equal(q.total,1);
});
test('P8-03 malformed and reversed date query rejected',async()=>{
 for(const q of ['plannedStartFrom=2026-02-30','plannedStartFrom=2099-01-02&plannedStartTo=2099-01-01'])bad(await req('GET','/work-orders?'+q),[400]);
});
async function op(w,step,opts={}){return prisma.operation.create({data:{workOrderId:w.id,workCenterId:wc.id,routingStepId:step?.id,sequence:step?.sequence||1,status:'COMPLETED',plannedQty:10,actualQty:10,defectQty:0,startedAt:new Date(day.getTime()-600000),completedAt:day,...opts}})}
async function report(o,goodQty,defectQty,reportedAt=new Date(Date.now()-1000)){return prisma.productionResult.create({data:{operationId:o.id,goodQty,defectQty,reportedAt}})}
test('P8-04 tact analysis uses valid completed enum and weighted elapsed / processed qty, ignores invalid duration',async()=>{
 const a=await wo('P8-TACT-1',fg,{routingId:routing.id,status:'COMPLETED'});await op(a,steps[0],{actualQty:1,startedAt:new Date(day.getTime()-600000)});
 const b=await wo('P8-TACT-2',fg,{routingId:routing.id,status:'COMPLETED'});await op(b,steps[0],{actualQty:8,defectQty:1,startedAt:new Date(day.getTime()-540000)});
 const c=await wo('P8-TACT-3',fg,{routingId:routing.id,status:'COMPLETED'});await op(c,steps[0],{startedAt:new Date(day.getTime()+600000)});
 const r=good(await req('GET','/kpi/tact-time')).find(x=>x.stepId===steps[0].id);assert.equal(r.sampleCount,2);assert.equal(r.actualAvgMin,1.9);assert.equal(r.achieveRatio,190);assert.equal(r.status,'danger');
});
test('P8-05 production analysis counts final-step output only; separates units and 7-day business range',async()=>{
 const w=await wo('P8-PROD-FG',fg,{routingId:routing.id,status:'COMPLETED'});const first=await op(w,steps[0]);const final=await op(w,steps[1]);
 await report(first,100,10);await report(final,8.125,1.875);
 const weight=await wo('P8-PROD-KG',kg,{status:'COMPLETED'});const last=await op(weight,null);await report(last,1.125,0.125);
 const boundary=new Date(day);boundary.setDate(day.getDate()-7);await report(final,999,0,boundary);
 const cancelled=await wo('P8-PROD-CANCEL',fg,{status:'CANCELLED'});await report(await op(cancelled,null),999,0);
 const rows=good(await req('GET','/kpi/production-analysis?days=7'));const ea=rows.find(x=>x.itemCode===fg.itemCode),k=rows.find(x=>x.itemCode===kg.itemCode);
 assert.deepEqual([ea.unit,ea.goodQty,ea.defectQty,ea.totalQty,ea.reportCount],['EA',8.125,1.875,10,1]);
 assert.deepEqual([k.unit,k.goodQty,k.defectQty,k.totalQty],['KG',1.125,0.125,1.25]);
 for(const d of ['0','91','x','7abc'])bad(await req('GET','/kpi/production-analysis?days='+d),[400]);
});
test('P8-06 dashboard today excludes tomorrow and includes held overdue work',async()=>{
 const tomorrow=new Date(day);tomorrow.setDate(day.getDate()+1);
 await wo('P8-DASH-TOMORROW',fg,{plannedStart:tomorrow,status:'COMPLETED'});
 await wo('P8-DASH-HOLD',fg,{plannedEnd:new Date(Date.now()-1000),status:'ON_HOLD'});
 const start=stamp(day,0),end=new Date(start);end.setDate(end.getDate()+1);
 const all=await prisma.workOrder.count({where:{plannedStart:{gte:start,lt:end},status:{not:'CANCELLED'}}});
 const complete=await prisma.workOrder.count({where:{plannedStart:{gte:start,lt:end},status:{in:['COMPLETED','CLOSED']}}});
 const delayed=await prisma.workOrder.count({where:{plannedEnd:{lt:new Date()},status:{notIn:['COMPLETED','CLOSED','CANCELLED']}}});
 const r=good(await req('GET','/kpi/production'));
 assert.equal(r.find(x=>x.id==='kpi-prod-rate').value,Math.round(complete/all*1000)/10);
 assert.equal(r.find(x=>x.id==='kpi-prod-delay').value,delayed);
});
