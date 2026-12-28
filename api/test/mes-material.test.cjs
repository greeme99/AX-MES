/* Real Nest HTTP and disposable synthetic PostgreSQL only. */
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid');
assert.ok(['localhost','127.0.0.1'].includes(db.hostname)&&db.pathname==='/mes_e2e');
assert.equal(process.env.MES_E2E,'1');
process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';process.env.JWT_SECRET=randomUUID();process.env.OUTBOX_RELAY_MS='3600000';process.env.EVENT_RELAY_MAP='{}';
require('reflect-metadata');
const {NestFactory}=require('@nestjs/core');const {ValidationPipe}=require('@nestjs/common');
const {AppModule}=require('../dist/src/app.module');const {PrismaService}=require('../dist/src/prisma/prisma.service');
let app,prisma,base,token;
async function req(method,p,body){
 const r=await fetch(base+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw}return {status:r.status,data};
}
function good(r,status=201){assert.equal(r.status,status,JSON.stringify(r));return r.data}
function bad(r){assert.equal(r.status,400,JSON.stringify(r))}
before(async()=>{
 app=await NestFactory.create(AppModule,{logger:['error','warn']});app.setGlobalPrefix('api');app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true,transformOptions:{enableImplicitConversion:true}}));
 await app.listen(0,'127.0.0.1');base=await app.getUrl();prisma=app.get(PrismaService);
 token=good(await req('POST','/auth/setup',{username:'e2e-material-admin',password:randomUUID(),name:'Synthetic admin',email:'material@example.invalid'})).token;
});
after(async()=>{if(app)await app.close()});
async function fixture(label){
 const id=label+'-'+randomUUID().slice(0,8);
 const product=await prisma.item.create({data:{itemCode:'P-'+id,name:'Synthetic product',itemType:'PRODUCT'}});
 const material=await prisma.item.create({data:{itemCode:'M-'+id,name:'Synthetic material',itemType:'RAW_MATERIAL',unit:'KG'}});
 const wo=await prisma.workOrder.create({data:{woNumber:'WO-'+id,itemId:product.id,plannedQty:10,plannedStart:new Date(),plannedEnd:new Date(Date.now()+86400000),status:'RELEASED'}});
 return {wo,material,body:{workOrderId:wo.id,materialId:material.id,plannedQty:5}};
}
const create=(b)=>req('POST','/material-inputs',b);
const update=(id,b)=>req('PATCH','/material-inputs/'+id,b);
const status=async wo=>good(await req('GET','/material-inputs/kitting-status/'+wo.id),200);
test('MAT-01 six-decimal partial to complete with lot and operator trace',async()=>{
 const f=await fixture('decimal');const operator=await prisma.operator.create({data:{employeeNo:'MAT-'+randomUUID(),name:'Synthetic operator',skills:[]}});
 const a=good(await create({...f.body,plannedQty:1.234567,actualQty:0,lotNo:'L-SYN',operatorId:operator.id}));
 assert.equal(a.isKitted,false);assert.equal(a.inputAt,null);
 const b=good(await update(a.id,{actualQty:0.617283,lotNo:'L-PART'}),200);assert.equal(b.isKitted,false);assert.equal(b.kittingRate,50);assert.ok(b.inputAt);
 const c=good(await update(a.id,{actualQty:1.234567}),200);assert.equal(c.isKitted,true);assert.equal(c.lotNo,'L-PART');assert.equal(c.operatorId,operator.id);assert.equal((await status(f.wo)).rate,100);
});
test('MAT-02 tiny planned input and excessive precision/overflow rejected before write',async()=>{
 const f=await fixture('bounds');
 for(const vals of [{plannedQty:0.0000001},{plannedQty:1000000000},{actualQty:0.0000001},{actualQty:1000000000},{actualQty:null}]){
  bad(await create({...f.body,...vals}));
 }
 assert.equal(await prisma.materialInput.count({where:{workOrderId:f.wo.id}}),0);
});
test('MAT-03 invalid update cannot round or overwrite material quantity',async()=>{
 const f=await fixture('update');const a=good(await create({...f.body,actualQty:1}));
 for(const q of [0.0000001,1000000000,null,-1])bad(await update(a.id,{actualQty:q}));
 assert.equal(Number((await prisma.materialInput.findUnique({where:{id:a.id}})).actualQty),1);
});
test('MAT-04 historical zero planned row is not falsely fully kitted',async()=>{
 const f=await fixture('historical');await prisma.materialInput.create({data:{...f.body,plannedQty:0,actualQty:0}});
 const rows=good(await req('GET','/material-inputs?workOrderId='+f.wo.id),200);assert.equal(rows[0].isKitted,false);
 const k=await status(f.wo);assert.equal(k.kitted,0);assert.equal(k.rate,0);
});
test('MAT-05 zero correction clears current input timestamp and explicit null LOT',async()=>{
 const f=await fixture('correction');const a=good(await create({...f.body,actualQty:1,lotNo:'L-OLD'}));
 const b=good(await update(a.id,{actualQty:0,lotNo:null}),200);
 assert.equal(b.actualQty,0);assert.equal(b.inputAt,null);assert.equal(b.lotNo,null);assert.equal(b.isKitted,false);
});
test('MAT-06 recorded input is independent from warehouse ledger; no implicit stock write',async()=>{
 const f=await fixture('stock');const receipt=good(await req('POST','/inventory/movements',{itemId:f.material.id,locationCode:'WH-A',lotNo:'LOT-SYN',movementType:'RECEIPT',qty:10}));
 const a=good(await create({...f.body,actualQty:2,lotNo:'LOT-SYN'}));good(await update(a.id,{actualQty:5}),200);
 assert.equal(Number((await prisma.inventoryStock.findUnique({where:{id:receipt.id}})).qtyOnHand),10);
 assert.equal(await prisma.stockMovement.count({where:{stockId:receipt.id}}),1);
 assert.equal((await status(f.wo)).rate,100);
});
test('MAT-07 exact item+LOT reverse trace is bounded, current-only and read-only',async()=>{
 const f=await fixture('trace');const lot='MAT-TRACE-'+randomUUID().slice(0,8);
 const recorded=good(await create({...f.body,actualQty:2,lotNo:lot}));
 await create({...f.body,actualQty:0,lotNo:lot});
 const otherMaterial=await prisma.item.create({data:{itemCode:'M-OTHER-'+randomUUID().slice(0,8),name:'Other synthetic material',itemType:'RAW_MATERIAL',unit:'EA'}});
 await create({...f.body,materialId:otherMaterial.id,actualQty:1,lotNo:lot});
 const batch=Array.from({length:51},(_,i)=>({woNumber:`WO-TRACE-${i}-${randomUUID().slice(0,8)}`,itemId:f.wo.itemId,plannedQty:1,plannedStart:new Date(),plannedEnd:new Date(Date.now()+86400000),status:'RELEASED'}));
 await prisma.workOrder.createMany({data:batch});
 const linked=await prisma.workOrder.findMany({where:{woNumber:{in:batch.map(row=>row.woNumber)}},select:{id:true}});
 await prisma.materialInput.createMany({data:linked.map(wo=>({workOrderId:wo.id,materialId:f.material.id,lotNo:lot,plannedQty:1,actualQty:1,inputAt:new Date()}))});
 const query=`/material-inputs/lot-trace?itemId=${f.material.id}&lotNo=${lot}`;
 const first=good(await req('GET',query+'&page=1&limit=50'),200);
 const second=good(await req('GET',query+'&page=2&limit=50'),200);
 assert.equal(first.total,52);assert.equal(first.data.length,50);assert.equal(second.data.length,2);
 assert.ok([...first.data,...second.data].every(row=>row.material.id===f.material.id&&row.lotNo===lot&&row.actualQty>0));
 assert.equal(good(await req('GET',`/material-inputs/lot-trace?itemId=${otherMaterial.id}&lotNo=${lot}`),200).total,1);
 assert.equal(good(await req('GET',`/material-inputs/lot-trace?itemId=${f.material.id}&lotNo=UNKNOWN`),200).total,0);
 bad(await req('GET','/material-inputs/lot-trace?itemId=&lotNo='+lot));
 bad(await req('GET',query+'&page=1&limit=51'));
 good(await update(recorded.id,{actualQty:0}),200);
 assert.equal(good(await req('GET',query),200).total,51);
 assert.equal(await prisma.materialInput.count({where:{materialId:f.material.id,lotNo:lot}}),53);
});
test('MAT-08 current effective BOM is advisory; absent, overlap, revision and actual-input gaps remain explicit',async()=>{
 const f=await fixture('bom-reference'),path=`/material-inputs/bom-reference/${f.wo.id}`;
 const extra=await prisma.item.create({data:{itemCode:'M-EXTRA-'+randomUUID().slice(0,8),name:'Synthetic other',itemType:'RAW_MATERIAL',unit:'EA'}});
 const missing=await prisma.item.create({data:{itemCode:'M-MISSING-'+randomUUID().slice(0,8),name:'Synthetic missing',itemType:'RAW_MATERIAL',unit:'M'}});
 let result=good(await req('GET',path),200);assert.equal(result.status,'NO_REFERENCE');assert.equal(result.reference,null);
 const b=await prisma.bom.create({data:{parentItemId:f.wo.itemId,version:'1',effectiveFrom:new Date(Date.now()-86400000),lines:{create:[{sequence:1,componentItemId:f.material.id,quantity:1},{sequence:2,componentItemId:missing.id,quantity:1}]}}});
 await create({...f.body,actualQty:1,lotNo:'SYN-BOM'});
 await create({...f.body,materialId:extra.id,actualQty:1,lotNo:'SYN-OTHER'});
 await create({...f.body,materialId:missing.id,actualQty:0,lotNo:'SYN-ZERO'});
 result=good(await req('GET',path),200);assert.equal(result.status,'COMPARABLE');assert.equal(result.basis,'CURRENT_EFFECTIVE_BOM_REFERENCE');assert.equal(result.reference.id,b.id);
 assert.deepEqual(result.notInReference.map(x=>x.id),[extra.id]);assert.deepEqual(result.notRecorded.map(x=>x.id),[missing.id]);
 assert.equal(result.recorded.length,2);assert.ok(result.recorded.every(x=>x.recordCount===1));
 const overlap=await prisma.bom.create({data:{parentItemId:f.wo.itemId,version:'2',effectiveFrom:new Date(Date.now()-3600000),lines:{create:[{sequence:1,componentItemId:extra.id,quantity:1}]}}});
 result=good(await req('GET',path),200);assert.equal(result.status,'AMBIGUOUS_REFERENCE');assert.equal(result.reference,null);assert.equal(result.recorded.length,0);
 await prisma.bom.update({where:{id:b.id},data:{effectiveTo:new Date(Date.now()-1000)}});
 result=good(await req('GET',path),200);assert.equal(result.status,'COMPARABLE');assert.equal(result.reference.id,overlap.id);
 assert.deepEqual(result.notInReference.map(x=>x.id),[f.material.id]);
 assert.equal(await prisma.materialInput.count({where:{workOrderId:f.wo.id}}),3);
 bad(await req('GET','/material-inputs/bom-reference/%20'));
});
