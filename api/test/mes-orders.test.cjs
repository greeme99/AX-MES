/* Real HTTP API + isolated PostgreSQL. Never run against existing MES data. */
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createBadgeFixture}=require('./badge-fixture.cjs');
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
let badge;
async function req(method,path,body){
 if(method==='POST' && badge) body=await badge.prepare(path,body,token);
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
 badge=createBadgeFixture(()=>prisma,(body)=>req('POST','/operators/badge-pin/verify',body));
 const setup=good(await req('POST','/auth/setup',{username:'e2e-admin',password:randomUUID(),name:'E2E Synthetic',email:'e2e@example.invalid'}),201);
 token=setup.token;assert.ok(token);
 await seed();
});
after(async()=>{if(app)await app.close()});

const itemCode='ERP-P7-ITEM';
let item,other;
const sync=(no,patch={})=>req('POST','/integration/erp/orders/sync',{requestId:'P7-'+no,orders:[{erpOrderNo:no,productCode:itemCode,planQty:100,dueDate:'2099-01-05',...patch}]});
async function order(no,patch={}) {
 const r=good(await sync(no,patch),201);assert.equal(r.created,1);
 return prisma.productionOrder.findUniqueOrThrow({where:{erpOrderNo:no}})
}
async function status(po,status){return req('PATCH','/production-orders/'+po.id+'/status',{status})}
async function allocate(po,qty){return req('POST','/production-orders/'+po.id+'/work-orders',qty===undefined?{}:{qty})}
async function seed(){
 item=await prisma.item.create({data:{itemCode,name:'Synthetic ERP item',itemType:'PRODUCT'}});
 other=await prisma.item.create({data:{itemCode:'ERP-P7-OTHER',name:'Other synthetic item',itemType:'PRODUCT'}});
 const wc=await prisma.workCenter.create({data:{code:'P7-WC',name:'Synthetic center'}});
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:{sequence:1,operationCode:'A',operationName:'Assembly',workCenterId:wc.id}}}});
}
test('P7-01 idempotent ERP import and explicit partial/remainder allocation',async()=>{
 const po=await order('P7-GOLD',{planQty:100.125});
 assert.equal(good(await sync('P7-GOLD',{planQty:100.125}),201).updated,1);
 good(await status(po,'PLANNED'));good(await status(po,'RELEASED'));
 const a=good(await allocate(po,40.125),201);assert.equal(a.status,'IN_PROGRESS');assert.equal(a.allocatedQty,40.125);assert.equal(a.remainingQty,60);
 const b=good(await allocate(po),201);assert.equal(b.remainingQty,0);assert.equal(b.workOrders.length,2);
 assert.equal(await prisma.productionOrder.count({where:{erpOrderNo:'P7-GOLD'}}),1);
});
test('P7-02 ERP resync shrinking below allocated or changing item is skipped',async()=>{
 const po=await order('P7-SHRINK');good(await allocate(po,80),201);
 for(const patch of [{planQty:70},{productCode:'ERP-P7-OTHER'}]){
  const result=good(await sync('P7-SHRINK',patch),201);assert.equal(result.skipped.length,1);assert.equal(result.updated,0);
 }
 const current=await prisma.productionOrder.findUniqueOrThrow({where:{id:po.id}});assert.equal(Number(current.planQty),100);assert.equal(current.itemId,item.id);
});
test('P7-03 simultaneous ERP shrink vs allocation cannot overallocate',async()=>{
 const po=await order('P7-RACE');
 await Promise.all([allocate(po,80),sync('P7-RACE',{planQty:50})]);
 const p=await prisma.productionOrder.findUniqueOrThrow({where:{id:po.id},include:{workOrders:true}});
 assert.ok(p.workOrders.reduce((a,w)=>a+Number(w.plannedQty),0)<=Number(p.planQty));
});
test('P7-04 invalid ERP date/precision rejected before write',async()=>{
 for(const [i,p] of [{dueDate:'2026-02-30'},{dueDate:'invalid'},{planQty:1.0001}].entries()){
  const no='P7-INVALID-'+i;bad(await sync(no,p));assert.equal(await prisma.productionOrder.count({where:{erpOrderNo:no}}),0);
 }
});
test('P7-05 cannot cancel parent while linked active WO remains',async()=>{
 const po=await order('P7-CANCEL');const created=good(await allocate(po,10),201);
 bad(await status(po,'CANCELLED'));assert.equal((await prisma.productionOrder.findUniqueOrThrow({where:{id:po.id}})).status,'RECEIVED');
 good(await req('PATCH','/work-orders/'+created.workOrders[0].id+'/status',{status:'CANCELLED'}));good(await status(po,'CANCELLED'));
});
test('P7-06 cannot mark incomplete parent completed',async()=>{
 const po=await order('P7-COMPLETE');good(await status(po,'PLANNED'));good(await status(po,'RELEASED'));good(await allocate(po,10),201);
 bad(await status(po,'COMPLETED'));assert.equal((await prisma.productionOrder.findUniqueOrThrow({where:{id:po.id}})).status,'IN_PROGRESS');
});
test('P7-07 invalid reversed schedule cannot create WO',async()=>{
 const po=await order('P7-SCHEDULE');bad(await req('POST','/production-orders/'+po.id+'/work-orders',{qty:10,plannedStart:'2099-01-04T10:00:00Z',plannedEnd:'2099-01-04T09:00:00Z'}));
 assert.equal(await prisma.workOrder.count({where:{productionOrderId:po.id}}),0);
});
test('P7-08 search pagination and date range reject bad input',async()=>{
 await order('P7-SEARCH');const r=good(await req('GET','/production-orders?q=P7-SEARCH&dueFrom=2099-01-05&dueTo=2099-01-05&page=1&limit=50'));assert.equal(r.total,1);
 for(const q of ['page=0','limit=101','page=1x','status=WRONG','dueFrom=2026-02-30','dueFrom=2099-01-06&dueTo=2099-01-05'])bad(await req('GET','/production-orders?'+q),[400]);
});
test('P7-09 completed allocation can close with actual yield shortfall visible',async()=>{
 const po=await order('P7-YIELD',{planQty:10});good(await status(po,'PLANNED'));good(await status(po,'RELEASED'));const p=good(await allocate(po),201);const wo=p.workOrders[0];
 good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'}));
 const ops=good(await req('GET','/operations/by-work-order/'+wo.id));
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'}));good(await req('POST','/operations/'+ops[0].id+'/results',{goodQty:9,defectQty:1}),201);good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'COMPLETED'}));good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'COMPLETED'}));
 const closed=good(await status(po,'COMPLETED'));assert.equal(closed.status,'COMPLETED');assert.equal(closed.progressRate,90);assert.equal(closed.remainingQty,0);
});
test('P7-10 date-only due defaults to local business-day end, not next morning',async()=>{
 process.env.TZ='Asia/Seoul';
 const po=await order('P7-DUE-LOCAL');
 const result=good(await allocate(po,5),201);
 const wo=await prisma.workOrder.findUniqueOrThrow({where:{id:result.workOrders[0].id}});
 assert.equal(wo.plannedEnd.toISOString(),'2099-01-05T14:59:59.999Z');
});
