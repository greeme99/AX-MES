/* Real HTTP API + isolated PostgreSQL. Never run against existing MES data. */
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createBadgeFixture}=require('./badge-fixture.cjs');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid');
assert.ok(['localhost','127.0.0.1'].includes(db.hostname)&&db.pathname==='/mes_e2e','Use a new LOCAL mes_e2e database only');
assert.equal(process.env.MES_E2E,'1','Explicit synthetic E2E opt-in required');
process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';process.env.JWT_SECRET=randomUUID();
process.env.OUTBOX_RELAY_MS='3600000';process.env.EVENT_RELAY_MAP='{}';process.env.INTERNAL_EVENT_SECRET='p9-test-only';
require('reflect-metadata');
const {NestFactory}=require('@nestjs/core');
const {ValidationPipe}=require('@nestjs/common');
const {AppModule}=require('../dist/src/app.module');
const {PrismaService}=require('../dist/src/prisma/prisma.service');
let app, prisma, base, token;
let badge;
const {OutboxRelayService}=require('../dist/src/common/outbox/outbox-relay.service');
const {createServer}=require('node:http');
const COMPLETED='com.ax.mes.work-order.completed.v1';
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
 await prisma.routing.create({data:{itemId:item.id,version:'1',steps:{create:[{sequence:1,operationCode:'A',operationName:'Assembly',workCenterId:wc.id},{sequence:2,operationCode:'B',operationName:'Final',workCenterId:wc.id}]}}});
}
test('P9-01 completed ERP-linked WO emits one separate output envelope; no intermediate output',async()=>{
 const po=await order('P9-OUTPUT',{planQty:10});
 good(await status(po,'PLANNED'));good(await status(po,'RELEASED'));
 const wo=good(await allocate(po),201).workOrders[0];
 good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'}));
 const ops=good(await req('GET','/operations/by-work-order/'+wo.id));
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'IN_PROGRESS'}));
 good(await req('POST','/operations/'+ops[0].id+'/results',{goodQty:9,defectQty:1}),201);
 assert.equal(await prisma.mesOutbox.count({where:{type:COMPLETED}}),0);
 good(await req('PATCH','/operations/'+ops[0].id+'/status',{status:'COMPLETED'}));
 good(await req('PATCH','/operations/'+ops[1].id+'/status',{status:'IN_PROGRESS'}));
 good(await req('POST','/operations/'+ops[1].id+'/results',{goodQty:7,defectQty:1}),201);
 good(await req('PATCH','/operations/'+ops[1].id+'/status',{status:'COMPLETED'}));
 good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'COMPLETED'}));
 const events=await prisma.mesOutbox.findMany({where:{type:COMPLETED}});
 assert.equal(events.length,1);
 assert.equal(events[0].payload.erpOrderNo,'P9-OUTPUT');
 assert.equal(events[0].payload.goodQty,'7');assert.equal(events[0].payload.defectQty,'1');
 assert.equal(events[0].payload.plannedQty,'10');
 assert.equal(events[0].payload.finalOperationStatus,'COMPLETED');
 assert.equal(events[0].payload.finalOperationCode,'B');
 assert.equal(events[0].payload.finalOperationSequence,2);
 assert.equal(events[0].payload.itemCode,itemCode);
 bad(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'COMPLETED'}));
 assert.equal(await prisma.mesOutbox.count({where:{type:COMPLETED}}),1);
});
// Optional end-to-end against an isolated actual AX-ERP FastAPI + PostgreSQL server.
test('P9-04 real ERP HTTP receives and retries the completed event without posting inventory',
 {skip:!process.env.P9_ERP_URL||process.env.P43_RELEASE_E2E==='1'},async()=>{
 const url=new URL(process.env.P9_ERP_URL);assert.equal(url.hostname,'127.0.0.1');
 const root=url.origin;
 const login=await fetch(root+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'production@standard-erp.local',password:'demo1234'})});
 assert.equal(login.status,200);const token=(await login.json()).access_token;
 const headers={Authorization:'Bearer '+token};
 const query=async path=>{const r=await fetch(root+path,{headers});assert.equal(r.status,200);return r.json()};
 const before=await query('/api/inventory/transactions');
 const row=await prisma.mesOutbox.findFirstOrThrow({where:{type:COMPLETED}});
 process.env.ERP_COMPLETION_URL=url.toString();process.env.ERP_EVENT_API_KEY=process.env.P9_ERP_KEY;
 try{
  const relay=app.get(OutboxRelayService);await relay.drain();
  assert.ok((await prisma.mesOutbox.findUnique({where:{id:row.id}})).publishedAt);
  let records=await query('/api/integrations/mes/completions');
  assert.equal(records.filter(x=>x.event_id===row.id).length,1);
  assert.equal(records.find(x=>x.event_id===row.id).review_status,'PENDING_RECONCILIATION');
  const evidence=JSON.parse(records.find(x=>x.event_id===row.id).payload_json).data;
  assert.equal(evidence.finalOperationCode,'B');assert.equal(evidence.finalOperationSequence,2);
  await prisma.mesOutbox.update({where:{id:row.id},data:{publishedAt:null}});
  await relay.drain();assert.ok((await prisma.mesOutbox.findUnique({where:{id:row.id}})).publishedAt);
  records=await query('/api/integrations/mes/completions');
  assert.equal(records.filter(x=>x.event_id===row.id).length,1);
  assert.deepEqual(await query('/api/inventory/transactions'),before);
 } finally {delete process.env.ERP_COMPLETION_URL;delete process.env.ERP_EVENT_API_KEY}
});
test('P9-02 production missing and invalid relay config never publishes undelivered event',async()=>{
 const relay=app.get(OutboxRelayService);
 const row=await prisma.mesOutbox.create({data:{type:'test.no-target',payload:{}}});
 const env=process.env.NODE_ENV;process.env.NODE_ENV='production';
 try{
  for(const config of ['{}','bad json',JSON.stringify({'test.no-target':42})]){
   process.env.EVENT_RELAY_MAP=config;await relay.drain();
   assert.equal((await prisma.mesOutbox.findUnique({where:{id:row.id}})).publishedAt,null);
  }
 }finally{process.env.NODE_ENV=env;process.env.EVENT_RELAY_MAP='{}'}
});
test('P9-03 ERP delivery requires authenticated durable receipt; retry preserves event id',async()=>{
 const requests=[];let accept=false;
 const server=createServer(async(req,res)=>{
  let body='';for await(const chunk of req)body+=chunk;
  requests.push({key:req.headers['x-api-key'],body:JSON.parse(body)});
  res.setHeader('content-type','application/json');
  res.end(JSON.stringify({status:accept?'RECEIVED':'NOT_DURABLE',eventId:JSON.parse(body).id}));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const row=await prisma.mesOutbox.create({data:{type:COMPLETED,payload:{test:'retry'}}});
 const relay=app.get(OutboxRelayService);
 try{
  process.env.ERP_COMPLETION_URL='http://127.0.0.1:'+server.address().port;
  delete process.env.ERP_EVENT_API_KEY;await relay.drain();
  assert.equal(requests.length,0);assert.equal((await prisma.mesOutbox.findUnique({where:{id:row.id}})).publishedAt,null);
  process.env.ERP_EVENT_API_KEY='synthetic-erp-key-only-for-test-0001';await relay.drain();
  assert.equal((await prisma.mesOutbox.findUnique({where:{id:row.id}})).publishedAt,null);
  accept=true;await relay.drain();
  assert.ok((await prisma.mesOutbox.findUnique({where:{id:row.id}})).publishedAt);
  const found=requests.filter(x=>x.body.id===row.id);
  assert.equal(found.length,2);assert.ok(found.every(x=>x.key==='synthetic-erp-key-only-for-test-0001'));
 }finally{delete process.env.ERP_COMPLETION_URL;delete process.env.ERP_EVENT_API_KEY;await new Promise(r=>server.close(r))}
});
test('P9-05 partial generic delivery retries same id; archive is independent',async()=>{
 const calls=[];let secondOk=false;let archiveOk=false;
 const server=createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  if(req.url==='/token'){res.setHeader('content-type','application/json');return res.end(JSON.stringify({access_token:'synthetic',expires_in:60}))}
  calls.push({path:req.url,id:JSON.parse(raw).id});
  if(req.url==='/second'&&!secondOk || req.url==='/archive'&&!archiveOk){res.statusCode=503}
  res.end('{}')
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const row=await prisma.mesOutbox.create({data:{type:'test.partial',payload:{}}});
 Object.assign(process.env,{EVENT_RELAY_MAP:JSON.stringify({'test.partial':[url+'/first',url+'/second']}),
  ARCHIVE_URL:url+'/archive',ARCHIVE_TOKEN_URL:url+'/token',ARCHIVE_CLIENT_ID:'synthetic',ARCHIVE_CLIENT_SECRET:'synthetic'});
 try{
  const relay=new OutboxRelayService(prisma);await relay.drain();
  let state=await prisma.mesOutbox.findUnique({where:{id:row.id}});
  assert.equal(state.publishedAt,null);assert.equal(state.archivedAt,null);assert.equal(state.attempts,1);
  archiveOk=true;await relay.drain();state=await prisma.mesOutbox.findUnique({where:{id:row.id}});
  assert.equal(state.publishedAt,null);assert.ok(state.archivedAt);
  secondOk=true;await relay.drain();state=await prisma.mesOutbox.findUnique({where:{id:row.id}});
  assert.ok(state.publishedAt);assert.equal(state.attempts,2);
  assert.equal(calls.filter(x=>x.id===row.id&&x.path==='/first').length,3);
 }finally{
  for(const k of ['ARCHIVE_URL','ARCHIVE_TOKEN_URL','ARCHIVE_CLIENT_ID','ARCHIVE_CLIENT_SECRET'])delete process.env[k];
  process.env.EVENT_RELAY_MAP='{}';await new Promise(r=>server.close(r));
 }
});
test('P9-06 MPS logical plan replay, revisions, invalid quantities and ambiguous schedules',async()=>{
 process.env.MPS_AUTO_CREATE_ENABLED='true';
 const mpsId='MPS-P9-'+randomUUID();
 const event=(patch={})=>({specversion:'1.0',id:randomUUID(),source:'/domains/ppmrp',type:'com.ax.ppmrp.mps.updated.v1',
  time:'2099-01-01T00:00:00Z',data:{mpsId,itemId:item.id,itemCode,periodWeek:'2099-W02',quantity:'2.125',updatedAt:'2099-01-01T00:00:00Z',...patch}});
 async function send(e){const r=await fetch(base+'/api/internal/events/ppmrp-mps-updated',{method:'POST',headers:{'content-type':'application/json','x-internal-event-secret':'p9-test-only'},body:JSON.stringify(e)});return {status:r.status,data:await r.json()}}
 try{
  for(const patch of [{quantity:'0'},{quantity:'NaN'},{quantity:'1.2345'},{periodWeek:'2099-01'},{itemId:other.id}]){
   const response=await send(event(patch));assert.ok([400,409,422].includes(response.status),JSON.stringify(response));
  }
  const applied=await send(event());assert.equal(applied.status,200);assert.equal(applied.data.status,'APPLIED');
  const id=applied.data.workOrderId;
  const replay=await send(event());assert.equal(replay.data.status,'DUPLICATE_PLAN');
  const changed=await send(event({quantity:'4'}));assert.equal(changed.status,409);
  const wo=await prisma.workOrder.findUniqueOrThrow({where:{id}});
  assert.equal(wo.plannedQty.toString(),'2.125');assert.equal(wo.plannedStart.toISOString().slice(0,10),'2099-01-05');
  assert.equal(await prisma.workOrder.count({where:{mpsId}}),1);
  const noRouting=event({mpsId:'MPS-NO-ROUTING',itemId:other.id,itemCode:other.itemCode});
  assert.equal((await send(noRouting)).status,409);
  assert.equal(await prisma.mesInboxEvent.count({where:{eventId:noRouting.id}}),0);
  const disabled=event({mpsId:'MPS-DISABLED'});delete process.env.MPS_AUTO_CREATE_ENABLED;
  assert.equal((await send(disabled)).status,409);
 }finally{delete process.env.MPS_AUTO_CREATE_ENABLED}
});

test('P11-01 real MES partial allocations match ERP process codes and reserve distinct work orders',
 {skip:process.env.P43_RELEASE_E2E!=='1'||!process.env.P9_ERP_URL},async()=>{
 const endpoint=new URL(process.env.P9_ERP_URL);assert.equal(endpoint.hostname,'127.0.0.1');
 const root=endpoint.origin;
 const login=async email=>{
   const r=await fetch(root+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:'demo1234'})});
   assert.equal(r.status,200);return {Authorization:'Bearer '+(await r.json()).access_token};
 };
 const producer=await login('production@standard-erp.local'), admin=await login('admin@standard-erp.local');
 const read=async (path,headers=producer)=>{const r=await fetch(root+path,{headers});assert.equal(r.status,200);return r.json()};
 const decide=async (event_id,action,revision,mapping,headers=producer)=>{
   const r=await fetch(root+'/api/integrations/mes/review',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({event_id,action,revision,reason:'P11 synthetic',mapping})});
   assert.equal(r.status,200,await r.text());
 };
 const inventory=await read('/api/inventory/transactions');
 const po=await order('P11-PARTIAL',{planQty:10});good(await status(po,'PLANNED'));good(await status(po,'RELEASED'));
 for(const n of [6,4]){
   const wo=good(await allocate(po,n),201).workOrders.find(x=>Number(x.plannedQty)===n);
   assert.ok(wo);
   good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'}));
   const ops=good(await req('GET','/operations/by-work-order/'+wo.id));
   for(const op of ops){
     good(await req('PATCH','/operations/'+op.id+'/status',{status:'IN_PROGRESS'}));
     good(await req('POST','/operations/'+op.id+'/results',{goodQty:n-1,defectQty:1}),201);
     good(await req('PATCH','/operations/'+op.id+'/status',{status:'COMPLETED'}));
   }
   good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'COMPLETED'}));
 }
 const rows=(await prisma.mesOutbox.findMany({where:{type:COMPLETED}})).filter(x=>x.payload.erpOrderNo==='P11-PARTIAL');
 assert.equal(rows.length,2);
 process.env.ERP_COMPLETION_URL=endpoint.toString();process.env.ERP_EVENT_API_KEY=process.env.P9_ERP_KEY;
 try{
   await app.get(OutboxRelayService).drain();
   let last;
   for (const row of rows){
     assert.equal(row.payload.finalOperationCode,'B');assert.equal(row.payload.finalOperationSequence,2);
     assert.ok((await prisma.mesOutbox.findUnique({where:{id:row.id}})).publishedAt);
     const data=await read('/api/integrations/mes/review?event_id='+encodeURIComponent(row.id));
     assert.ok(data.options.length>0);
     assert.ok(data.options.every(x=>x.routing_step==='B'));
     const candidate=data.options[0];assert.notEqual(candidate.work_order_id,last);last=candidate.work_order_id;
     await decide(row.id,'SUBMITTED',0,candidate);
     await decide(row.id,'APPROVED',1,undefined,admin);
     assert.equal((await read('/api/integrations/mes/review?event_id='+encodeURIComponent(row.id))).history.at(-1).state,'APPROVED');
   }
   assert.deepEqual(await read('/api/inventory/transactions'),inventory);
 } finally {delete process.env.ERP_COMPLETION_URL;delete process.env.ERP_EVENT_API_KEY}
});
test('P11-02 actual ERP PostgreSQL concurrent distinct-WO reservations cannot exceed order quantity',
 {skip:process.env.P43_RELEASE_E2E!=='1'||!process.env.P9_ERP_URL},async()=>{
 const endpoint=new URL(process.env.P9_ERP_URL);assert.equal(endpoint.hostname,'127.0.0.1');
 const root=endpoint.origin;
 const login=await fetch(root+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'production@standard-erp.local',password:'demo1234'})});
 assert.equal(login.status,200);const token=(await login.json()).access_token;
 const headers={Authorization:'Bearer '+token,'content-type':'application/json'};
 const synthetic=()=>{const now=new Date();const id=randomUUID();return {
  specversion:'1.0',id,source:'/domains/mes',type:COMPLETED,time:now.toISOString(),datacontenttype:'application/json',
  data:{workOrderId:randomUUID(),workOrderNo:'P11-RACE-'+id,erpOrderNo:'P11-RACE',itemCode,unit:'EA',lotNo:'LOT-'+id,
   plannedQty:'6',goodQty:'5',defectQty:'1',finalOperationStatus:'COMPLETED',finalOperationCode:'B',finalOperationSequence:2,
   completedAt:now.toISOString(),businessDate:now.toISOString().slice(0,10)}}};
 const rows=[synthetic(),synthetic()], bodies=[];
 for(let i=0;i<rows.length;i++){
  const e=rows[i];const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json','x-api-key':process.env.P9_ERP_KEY},body:JSON.stringify(e)});
  assert.equal(r.status,200,await r.text());
  const res=await fetch(root+'/api/integrations/mes/review?event_id='+e.id,{headers});
  assert.equal(res.status,200);const options=(await res.json()).options;
  const ids=[...new Set(options.map(x=>x.work_order_id))];assert.equal(ids.length,2);
  bodies.push({event_id:e.id,action:'SUBMITTED',revision:0,reason:'P11 race synthetic',mapping:options.find(x=>x.work_order_id===ids[i])});
 }
 const results=await Promise.all(bodies.map(body=>fetch(root+'/api/integrations/mes/review',{method:'POST',headers,body:JSON.stringify(body)})));
 assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
});

test('P43 keyed production reports survive retries and reconcile once to ERP without inventory posting',
 {skip:process.env.P43_RELEASE_E2E!=='1'||!process.env.P9_ERP_URL},async()=>{
 const endpoint=new URL(process.env.P9_ERP_URL);assert.equal(endpoint.hostname,'127.0.0.1');
 const root=endpoint.origin;
 const login=await fetch(root+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'production@standard-erp.local',password:'demo1234'})});
 assert.equal(login.status,200);const erpHeaders={Authorization:'Bearer '+(await login.json()).access_token};
 const read=async path=>{const r=await fetch(root+path,{headers:erpHeaders});assert.equal(r.status,200);return r.json()};
 const inventoryBefore=await read('/api/inventory/transactions');
 const po=await order('P11-RACE',{planQty:10});good(await status(po,'PLANNED'));good(await status(po,'RELEASED'));
 const wo=good(await allocate(po,10),201).workOrders[0];good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'RELEASED'}));
 const ops=good(await req('GET','/operations/by-work-order/'+wo.id));assert.equal(ops.length,2);
 const intermediate=ops[0];good(await req('PATCH','/operations/'+intermediate.id+'/status',{status:'IN_PROGRESS'}));
 good(await req('POST','/operations/'+intermediate.id+'/results',{goodQty:10,defectQty:0,submissionKey:randomUUID()}),201);
 good(await req('PATCH','/operations/'+intermediate.id+'/status',{status:'COMPLETED'}));
 const final=ops[1];good(await req('PATCH','/operations/'+final.id+'/status',{status:'IN_PROGRESS'}));
 const key=randomUUID(),payload={goodQty:5,defectQty:1,submissionKey:key};
 const first=good(await req('POST','/operations/'+final.id+'/results',payload),201);
 const retry=good(await req('POST','/operations/'+final.id+'/results',payload),201);assert.equal(retry.id,first.id);
 const conflict=bad(await req('POST','/operations/'+final.id+'/results',{...payload,goodQty:6}));assert.equal(conflict.status,409);
 const separate=good(await req('POST','/operations/'+final.id+'/results',{goodQty:1,defectQty:1,submissionKey:randomUUID()}),201);
 assert.notEqual(separate.id,first.id);
 good(await req('PATCH','/operations/'+final.id+'/status',{status:'COMPLETED'}));
 good(await req('PATCH','/work-orders/'+wo.id+'/status',{status:'COMPLETED'}));
 const afterCompletionRetry=good(await req('POST','/operations/'+final.id+'/results',payload),201);assert.equal(afterCompletionRetry.id,first.id);
 assert.equal(await prisma.productionResult.count({where:{operationId:final.id}}),2);
 const resultEvents=(await prisma.mesOutbox.findMany({where:{type:'com.ax.mes.production-result.recorded.v1'}})).filter(x=>x.payload.operationId===final.id);
 assert.equal(resultEvents.length,2);
 const completionEvents=(await prisma.mesOutbox.findMany({where:{type:COMPLETED}})).filter(x=>x.payload.workOrderId===wo.id);
 assert.equal(completionEvents.length,1);const event=completionEvents[0];
 assert.equal(event.payload.goodQty,'6');assert.equal(event.payload.defectQty,'2');assert.equal(event.payload.finalOperationCode,'B');assert.equal(event.payload.finalOperationSequence,2);
 process.env.ERP_COMPLETION_URL=endpoint.toString();process.env.ERP_EVENT_API_KEY=process.env.P9_ERP_KEY;
 try{
  await app.get(OutboxRelayService).drain();
  assert.ok((await prisma.mesOutbox.findUniqueOrThrow({where:{id:event.id}})).publishedAt);
  let receipts=await read('/api/integrations/mes/completions');
  let matches=receipts.filter(x=>x.event_id===event.id);assert.equal(matches.length,1);assert.equal(matches[0].review_status,'PENDING_RECONCILIATION');
  const evidence=JSON.parse(matches[0].payload_json).data;assert.equal(evidence.goodQty,'6');assert.equal(evidence.defectQty,'2');
  await prisma.mesOutbox.update({where:{id:event.id},data:{publishedAt:null}});await app.get(OutboxRelayService).drain();
  receipts=await read('/api/integrations/mes/completions');assert.equal(receipts.filter(x=>x.event_id===event.id).length,1);
  assert.deepEqual(await read('/api/inventory/transactions'),inventoryBefore);
 } finally {delete process.env.ERP_COMPLETION_URL;delete process.env.ERP_EVENT_API_KEY}
 const mismatch=await order('P43-FINAL-MISMATCH',{planQty:10});good(await status(mismatch,'PLANNED'));good(await status(mismatch,'RELEASED'));
 const mismatchWo=good(await allocate(mismatch,10),201).workOrders[0];good(await req('PATCH','/work-orders/'+mismatchWo.id+'/status',{status:'RELEASED'}));
 const mismatchOps=good(await req('GET','/operations/by-work-order/'+mismatchWo.id));
 good(await req('PATCH','/operations/'+mismatchOps[0].id+'/status',{status:'IN_PROGRESS'}));good(await req('POST','/operations/'+mismatchOps[0].id+'/results',{goodQty:10,defectQty:0,submissionKey:randomUUID()}),201);good(await req('PATCH','/operations/'+mismatchOps[0].id+'/status',{status:'COMPLETED'}));
 const mismatchFinal=mismatchOps[1];good(await req('PATCH','/operations/'+mismatchFinal.id+'/status',{status:'IN_PROGRESS'}));good(await req('POST','/operations/'+mismatchFinal.id+'/results',{goodQty:8,defectQty:2,submissionKey:randomUUID()}),201);
 await prisma.operation.update({where:{id:mismatchFinal.id},data:{defectQty:1}});
 good(await req('PATCH','/operations/'+mismatchFinal.id+'/status',{status:'COMPLETED'}));
 bad(await req('PATCH','/work-orders/'+mismatchWo.id+'/status',{status:'COMPLETED'}));
 assert.equal((await prisma.mesOutbox.findMany({where:{type:COMPLETED}})).filter(x=>x.payload.workOrderId===mismatchWo.id).length,0);
 assert.deepEqual(await read('/api/inventory/transactions'),inventoryBefore);
});
