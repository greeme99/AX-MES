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
});
after(async()=>{if(app)await app.close()});
async function fixture(label,qty=100) {
 const key=label+'-'+randomUUID().slice(0,8);
 const item=await prisma.item.create({data:{itemCode:'E2E-'+key,name:'Synthetic module '+key,itemType:'PRODUCT'}});
 const wc=await prisma.workCenter.create({data:{code:'E2E-'+key,name:'Synthetic center'}});
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'A',operationName:'Assembly',workCenterId:wc.id},{sequence:7,operationCode:'B',operationName:'Inspection',workCenterId:wc.id,isInspection:true}]}}});
 const po=await prisma.productionOrder.create({data:{erpOrderNo:'E2E-'+key,itemId:item.id,planQty:qty,dueDate:new Date(Date.now()+86400000),status:'RELEASED',customer:'Synthetic'}});
 return {po,item,wc};
}
async function release(label){const {po}=await fixture(label);const order=good(await req('POST','/production-orders/'+po.id+'/work-orders',{qty:100}),201);const wo=order.workOrders[0];
 good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'}));
 const ops=good(await req('GET','/operations/by-work-order/'+wo.id));assert.deepEqual(ops.map(x=>x.sequence),[1,7]);return {po,wo,ops};}
test('P1-01 PO quantity cannot exceed unallocated remaining',async()=>{
 const {po}=await fixture('over');bad(await req('POST','/production-orders/'+po.id+'/work-orders',{qty:101}));
 assert.equal(await prisma.workOrder.count({where:{productionOrderId:po.id}}),0);
});
test('P1-02 concurrent PO allocations cannot overcommit',async()=>{
 const {po}=await fixture('concurrent');
 const results=await Promise.all([req('POST','/production-orders/'+po.id+'/work-orders',{qty:75}),req('POST','/production-orders/'+po.id+'/work-orders',{qty:75})]);
 assert.equal(results.filter(r=>r.status===201).length,1,JSON.stringify(results));bad(results.find(r=>r.status!==201));
 const sum=await prisma.workOrder.aggregate({where:{productionOrderId:po.id},_sum:{plannedQty:true}});assert.equal(Number(sum._sum.plannedQty),75);
});
test('P1-03 predecessor (non-ten sequence) must be completed',async()=>{
 const {ops}=await release('sequence');bad(await req('PATCH','/operations/'+ops[1].id+'/status',{status:'IN_PROGRESS'}));
 assert.equal((await prisma.operation.findUnique({where:{id:ops[1].id}})).status,'WAITING');
});
test('P1-04 concurrent start cannot duplicate labor log or succeed twice',async()=>{
 const {ops}=await release('start');const operator=await prisma.operator.create({data:{employeeNo:'E2E-'+randomUUID(),name:'Synthetic operator',skills:[]}});
 const results=await Promise.all([req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS',operatorId:operator.id}),req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS',operatorId:operator.id})]);
 assert.equal(results.filter(r=>r.status===200).length,1,JSON.stringify(results));bad(results.find(r=>r.status!==200));
 assert.equal(await prisma.laborLog.count({where:{operationId:ops[0].id}}),1);
});
test('P1-05 inspection must conserve quantities; reject without DB write',async()=>{
 const {ops}=await release('inspection');const p='/inspections';const common={operationId:ops[0].id,inspectionType:'IN_PROCESS',result:'FAIL'};
 bad(await req('POST',p,{...common,inspectedQty:80,passQty:81,failQty:0}));
 bad(await req('POST',p,{...common,inspectedQty:80,passQty:72,failQty:7}));
 assert.equal(await prisma.inspection.count({where:{operationId:ops[0].id}}),0);
});
test('P1-06 NCR rejects foreign work-order operation',async()=>{
 const {wo,ops}=await release('ncrA');const other=await release('ncrB');
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'}));
 bad(await req('POST','/ncr',{workOrderId:wo.id,operationId:other.ops[0].id,defectType:'PROCESS',defectQty:2,description:'Synthetic mismatch'}));
 assert.equal(await prisma.nonConformanceReport.count({where:{workOrderId:wo.id}}),0);
});
test('P1-07 valid order→WO→results→inspection→NCR→LOT→completion and outbox',async()=>{
 const {po,wo,ops}=await release('golden');
 const status=(op,s)=>req('PATCH','/operations/'+op.id+'/status',{status:s});
 const result=(op,goodQty,defectQty)=>req('POST','/operations/'+op.id+'/results',{goodQty,defectQty});
 const started=good(await status(ops[0],'IN_PROGRESS'));assert.equal(started.status,'IN_PROGRESS');
 bad(await result(ops[0],0,0));
 good(await result(ops[0],98,2),201);good(await status(ops[0],'COMPLETED'));
 good(await status(ops[1],'IN_PROGRESS'));good(await result(ops[1],96,2),201);
 const ins=good(await req('POST','/inspections',{operationId:ops[1].id,inspectionType:'FINAL',inspectedQty:98,passQty:96,failQty:2,result:'FAIL'}),201);
 const ncr=good(await req('POST','/ncr',{workOrderId:wo.id,operationId:ops[1].id,defectType:'PROCESS',defectQty:2,description:'Synthetic inspection fail'}),201);
 assert.equal(ncr.operationId,ops[1].id);
 const trace=good(await req('GET','/work-orders/lot/trace/'+encodeURIComponent((await prisma.workOrder.findUnique({where:{id:wo.id}})).lotNo)));
 assert.equal(trace.id,wo.id);assert.equal(Number(trace.operations[1].inspections[0].failQty),2);assert.ok(ins.id);
 good(await status(ops[1],'COMPLETED'));bad(await result(ops[1],1,0));
 good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'COMPLETED'}));
 const order=good(await req('GET','/production-orders/'+po.id));assert.equal(order.completedQty,96);
 const events=await prisma.mesOutbox.findMany({where:{type:'com.ax.mes.production-result.recorded.v1'}});
 assert.equal(events.filter(e=>e.payload.workOrderId===wo.id).length,2);
});
test('P1-08 held work order rejects production result and leaves quantities unchanged',async()=>{
 const {wo,ops}=await release('hold');
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'}));
 good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'ON_HOLD',reason:'Synthetic quality hold'}));
 bad(await req('POST','/operations/'+ops[0].id+'/results',{goodQty:1,defectQty:0}));
 assert.equal(Number((await prisma.operation.findUnique({where:{id:ops[0].id}})).actualQty),0);
 assert.equal(await prisma.productionResult.count({where:{operationId:ops[0].id}}),0);
});
test('P1-09 concurrent report versus completion leaves coherent rows and no late report',async()=>{
 const {ops}=await release('race-result');const op=ops[0];
 good(await req('PATCH','/operations/'+op.id+'/status',{status:'IN_PROGRESS'}));
 const [r,s]=await Promise.all([req('POST','/operations/'+op.id+'/results',{goodQty:5,defectQty:1}),req('PATCH','/operations/'+op.id+'/status',{status:'COMPLETED'})]);
 good(s);if(r.status!==201)bad(r);
 const actual=await prisma.operation.findUnique({where:{id:op.id}});
 const records=await prisma.productionResult.findMany({where:{operationId:op.id}});
 assert.equal(actual.status,'COMPLETED');assert.equal(Number(actual.actualQty),records.reduce((n,x)=>n+Number(x.goodQty),0));
 assert.equal(records.length,r.status===201?1:0);
 bad(await req('POST','/operations/'+op.id+'/results',{goodQty:1}));
});
test('P1-10 failed outbox insert rolls back production result and quantity',async()=>{
 const {ops}=await release('rollback');const op=ops[0];good(await req('PATCH','/operations/'+op.id+'/status',{status:'IN_PROGRESS'}));
 // Isolated test DB only. Fail the next event INSERT without altering existing rows.
 await prisma.$executeRawUnsafe('ALTER TABLE "MesOutbox" ADD CONSTRAINT e2e_reject_event CHECK (type <> \'com.ax.mes.production-result.recorded.v1\') NOT VALID');
 try {
   const r=await req('POST','/operations/'+op.id+'/results',{goodQty:7,defectQty:1});
   assert.equal(r.status,500);
   assert.equal(await prisma.productionResult.count({where:{operationId:op.id}}),0);
   const current=await prisma.operation.findUnique({where:{id:op.id}});assert.equal(Number(current.actualQty),0);assert.equal(Number(current.defectQty),0);
 } finally {await prisma.$executeRawUnsafe('ALTER TABLE "MesOutbox" DROP CONSTRAINT e2e_reject_event')}
 good(await req('POST','/operations/'+op.id+'/results',{goodQty:7,defectQty:1}),201);
});
test('P42 production actuals may exceed planning quantities and ERP completion reports the recorded source',async()=>{
 const {wo,ops}=await release('p42-over-plan');
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'}));
 good(await req('POST','/operations/'+ops[0].id+'/results',{goodQty:101,defectQty:0}),201);
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'COMPLETED'}));
 good(await req('PATCH','/operations/'+ops[1].id+'/status',{status:'IN_PROGRESS'}));
 good(await req('POST','/operations/'+ops[1].id+'/results',{goodQty:103,defectQty:2}),201);
 good(await req('PATCH','/operations/'+ops[1].id+'/status',{status:'COMPLETED'}));
 good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'COMPLETED'}));
 const events=await prisma.mesOutbox.findMany({where:{type:'com.ax.mes.work-order.completed.v1'}});const event=events.find(x=>x.payload.workOrderId===wo.id);assert.ok(event);
 assert.equal(event.payload.goodQty,'103');assert.equal(event.payload.defectQty,'2');
});
test('P41 ERP completion staging rejects disagreement between final production results and operation counters',async()=>{
 const {wo,ops}=await release('p41-erp-precheck');
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'}));good(await req('POST','/operations/'+ops[0].id+'/results',{goodQty:100,defectQty:0}),201);good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'COMPLETED'}));
 const final=ops[1];good(await req('PATCH','/operations/'+final.id+'/status',{status:'IN_PROGRESS'}));good(await req('POST','/operations/'+final.id+'/results',{goodQty:98,defectQty:2}),201);
 await prisma.operation.update({where:{id:final.id},data:{defectQty:1}}); // synthetic legacy/corruption case; HTTP paths never mutate this counter independently
 good(await req('PATCH','/operations/'+final.id+'/status',{status:'COMPLETED'}));
 bad(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'COMPLETED'}));
 assert.equal((await prisma.workOrder.findUniqueOrThrow({where:{id:wo.id}})).status,'IN_PROGRESS');
 const events=await prisma.mesOutbox.findMany({where:{type:'com.ax.mes.work-order.completed.v1'}});assert.equal(events.filter(e=>e.payload.workOrderId===wo.id).length,0);
});
test('P42 stable submission key deduplicates retries and conflicts on changed payload',async()=>{
 const {ops}=await release('p42-idempotent');const op=ops[0];good(await req('PATCH','/operations/'+op.id+'/status',{status:'IN_PROGRESS'}));
 const key=randomUUID();const payload={goodQty:4,defectQty:1,defectCode:'PROCESS',submissionKey:key};
 const accepted=good(await req('POST','/operations/'+op.id+'/results',payload),201);
 const lostResponseRetry=good(await req('POST','/operations/'+op.id+'/results',payload),201);assert.equal(lostResponseRetry.id,accepted.id);
 const changed=bad(await req('POST','/operations/'+op.id+'/results',{...payload,goodQty:5}));assert.equal(changed.status,409);
 const separate=good(await req('POST','/operations/'+op.id+'/results',{...payload,submissionKey:randomUUID()}),201);assert.notEqual(separate.id,accepted.id);
 const legacyOne=good(await req('POST','/operations/'+op.id+'/results',{goodQty:1,defectQty:0}),201);
 const legacyTwo=good(await req('POST','/operations/'+op.id+'/results',{goodQty:1,defectQty:0}),201);assert.notEqual(legacyOne.id,legacyTwo.id);
 assert.equal(await prisma.productionResult.count({where:{operationId:op.id}}),4);
 const outbox=await prisma.mesOutbox.findMany({where:{type:'com.ax.mes.production-result.recorded.v1'}});assert.equal(outbox.filter(x=>x.payload.operationId===op.id).length,4);
 const current=await prisma.operation.findUniqueOrThrow({where:{id:op.id}});assert.equal(Number(current.actualQty),10);assert.equal(Number(current.defectQty),2);
});
test('P42 concurrent same-key requests create one result and one outbox event',async()=>{
 const {ops}=await release('p42-same-key-race');const op=ops[0];good(await req('PATCH','/operations/'+op.id+'/status',{status:'IN_PROGRESS'}));
 const payload={goodQty:6,defectQty:2,submissionKey:randomUUID()};
 const both=await Promise.all([req('POST','/operations/'+op.id+'/results',payload),req('POST','/operations/'+op.id+'/results',payload)]);
 const results=both.map(x=>good(x,201));assert.equal(results[0].id,results[1].id);
 assert.equal(await prisma.productionResult.count({where:{operationId:op.id}}),1);
 const events=await prisma.mesOutbox.findMany({where:{type:'com.ax.mes.production-result.recorded.v1'}});assert.equal(events.filter(x=>x.payload.operationId===op.id).length,1);
 const current=await prisma.operation.findUniqueOrThrow({where:{id:op.id}});assert.equal(Number(current.actualQty),6);assert.equal(Number(current.defectQty),2);
});
test('P42 exact keyed retry succeeds after operation and work order completion',async()=>{
 const {wo,ops}=await release('p42-after-completion');
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'}));good(await req('POST','/operations/'+ops[0].id+'/results',{goodQty:10,defectQty:0}),201);good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'COMPLETED'}));
 const final=ops[1],payload={goodQty:7,defectQty:1,submissionKey:randomUUID()};
 good(await req('PATCH','/operations/'+final.id+'/status',{status:'IN_PROGRESS'}));const first=good(await req('POST','/operations/'+final.id+'/results',payload),201);
 good(await req('PATCH','/operations/'+final.id+'/status',{status:'COMPLETED'}));good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'COMPLETED'}));
 const retry=good(await req('POST','/operations/'+final.id+'/results',payload),201);assert.equal(retry.id,first.id);
 assert.equal(await prisma.productionResult.count({where:{operationId:final.id}}),1);
 const events=await prisma.mesOutbox.findMany({where:{type:'com.ax.mes.production-result.recorded.v1'}});assert.equal(events.filter(x=>x.payload.operationId===final.id).length,1);
});

test('P01 newly registered MES LOT binds two partial results without guessing legacy LOT IDs',async()=>{
 const {wo,ops}=await release('p01-lot');
 const actualWo=await prisma.workOrder.findUniqueOrThrow({where:{id:wo.id}});
 await prisma.item.update({where:{id:actualWo.itemId},data:{mdmItemId:randomUUID()}});
 bad(await req('POST','/work-orders/'+wo.id+'/production-lot',{lotNo:'OTHER-LOT'}),[400]);
 const lot=good(await req('POST','/work-orders/'+wo.id+'/production-lot',{lotNo:actualWo.lotNo}),201);
 assert.equal(lot.workOrderId,wo.id);assert.equal(lot.lotNo,actualWo.lotNo);
 assert.equal(good(await req('POST','/work-orders/'+wo.id+'/production-lot',{lotNo:actualWo.lotNo}),201).id,lot.id);
 const duplicate=await Promise.all([req('POST','/work-orders/'+wo.id+'/production-lot',{lotNo:actualWo.lotNo}),req('POST','/work-orders/'+wo.id+'/production-lot',{lotNo:actualWo.lotNo})]);
 assert.ok(duplicate.every(r=>r.status===201&&r.data.id===lot.id),JSON.stringify(duplicate));
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'}));
 bad(await req('POST','/operations/'+ops[0].id+'/results',{goodQty:6}),[400]);
 bad(await req('POST','/operations/'+ops[0].id+'/results',{goodQty:6,productionLotId:'wrong-lot'}),[400]);
 const firstBody={goodQty:6,defectQty:0,productionLotId:lot.id,submissionKey:randomUUID()};
 const first=good(await req('POST','/operations/'+ops[0].id+'/results',firstBody),201);
 const second=good(await req('POST','/operations/'+ops[0].id+'/results',{goodQty:4,defectQty:0,productionLotId:lot.id,submissionKey:randomUUID()}),201);
 assert.notEqual(first.id,second.id);assert.equal(first.productionLotId,lot.id);assert.equal(second.productionLotId,lot.id);
 assert.equal(good(await req('POST','/operations/'+ops[0].id+'/results',firstBody),201).id,first.id);
 bad(await req('POST','/operations/'+ops[0].id+'/results',{...firstBody,productionLotId:'other'}),[409]);
 const records=await prisma.productionResult.findMany({where:{operationId:ops[0].id}});
 assert.equal(records.length,2);assert.ok(records.every(row=>row.productionLotId===lot.id));
 const events=await prisma.mesOutbox.findMany({where:{type:'com.ax.mes.production-result.recorded.v1'}});
 assert.equal(events.filter(event=>event.payload.operationId===ops[0].id&&event.payload.productionLotId===lot.id).length,2);
});

test('P01 existing production result cannot be retroactively assigned a new LOT identity',async()=>{
 const {wo,ops}=await release('p01-legacy');
 const actualWo=await prisma.workOrder.findUniqueOrThrow({where:{id:wo.id}});
 await prisma.item.update({where:{id:actualWo.itemId},data:{mdmItemId:randomUUID()}});
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'}));
 good(await req('POST','/operations/'+ops[0].id+'/results',{goodQty:1}),201);
 bad(await req('POST','/work-orders/'+wo.id+'/production-lot',{lotNo:actualWo.lotNo}),[409]);
 assert.equal(await prisma.productionLot.count({where:{workOrderId:wo.id}}),0);
});
test('P01 first report and LOT registration race cannot leave an unlinked result under a registered LOT',async()=>{
 const {wo,ops}=await release('p01-lot-race');
 const actualWo=await prisma.workOrder.findUniqueOrThrow({where:{id:wo.id}});
 await prisma.item.update({where:{id:actualWo.itemId},data:{mdmItemId:randomUUID()}});
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'}));
 const [registration,report]=await Promise.all([
   req('POST','/work-orders/'+wo.id+'/production-lot',{lotNo:actualWo.lotNo}),
   req('POST','/operations/'+ops[0].id+'/results',{goodQty:1,submissionKey:randomUUID()}),
 ]);
 assert.ok([201,409].includes(registration.status),JSON.stringify(registration));
 assert.ok([201,400].includes(report.status),JSON.stringify(report));
 assert.notEqual(registration.status,report.status,JSON.stringify([registration,report]));
 const lot=await prisma.productionLot.findUnique({where:{workOrderId:wo.id}});
 const results=await prisma.productionResult.findMany({where:{operationId:ops[0].id}});
 if(lot){assert.equal(results.length,0);assert.equal(report.status,400)}
 else{assert.equal(results.length,1);assert.equal(results[0].productionLotId,null);assert.equal(registration.status,409)}
});
test('P1-11 cancelled WO releases allocation for replacement',async()=>{
 const {po}=await fixture('replacement');
 const first=good(await req('POST','/production-orders/'+po.id+'/work-orders',{qty:100}),201).workOrders[0];
 good(await req('PATCH','/work-orders/'+first.id+'/status',{status:'CANCELLED'}));
 const next=good(await req('POST','/production-orders/'+po.id+'/work-orders',{}),201);
 assert.equal(next.workOrders.filter(x=>x.status!=='CANCELLED').reduce((n,x)=>n+x.plannedQty,0),100);
});
