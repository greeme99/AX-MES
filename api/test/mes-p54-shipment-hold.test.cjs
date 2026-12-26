/* P54 shipment HOLD record E2E on isolated PostgreSQL only. */
const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const dbUrl = new URL(process.env.DATABASE_URL || 'postgresql://invalid.invalid/invalid')
assert.ok(['localhost','127.0.0.1'].includes(dbUrl.hostname) && dbUrl.pathname === '/mes_e2e')
assert.equal(process.env.MES_E2E,'1')
process.env.NODE_ENV='test'
process.env.AUTH_MODE='legacy'
process.env.JWT_SECRET=randomUUID()
process.env.INTERNAL_EVENT_SECRET=randomUUID()
process.env.SETUP_ADMIN_SECRET='p54-synthetic-setup-only'
process.env.EVENT_RELAY_MAP='{}'
process.env.OUTBOX_RELAY_MS='3600000'
require('reflect-metadata')
const { NestFactory } = require('@nestjs/core')
const { ValidationPipe } = require('@nestjs/common')
const { AppModule } = require('../dist/src/app.module')
const { PrismaService } = require('../dist/src/prisma/prisma.service')
let app, prisma, base, adminToken, qualityToken, managerToken, viewerToken
const suffix=randomUUID().slice(0,8).toUpperCase()
const password=randomUUID()

async function request(method,path,token,body,extra={}) {
 const response=await fetch(base+'/api'+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...extra},...(body?{body:JSON.stringify(body)}:{})})
 const raw=await response.text();let value;try{value=JSON.parse(raw)}catch{value=raw}
 return{status:response.status,data:value&&typeof value==='object'&&'data'in value?value.data:value}
}
function expectStatus(result,status){assert.equal(result.status,status,JSON.stringify(result.data));return result.data}
async function createUser(roleCode, short) {
 const role=await prisma.role.findUnique({where:{code:roleCode}});assert.ok(role,'seeded role '+roleCode)
 const created=expectStatus(await request('POST','/users',adminToken,{username:'p54-'+short+'-'+suffix,name:'P54 '+short,email:'p54-'+short+'-'+suffix+'@example.invalid',password,roleId:role.id}),201)
 return expectStatus(await request('POST','/auth/login',undefined,{username:'p54-'+short+'-'+suffix,password}),201).token
}
async function fixture(tag, status='PARTIAL', lotSuffix=tag) {
 const item=await prisma.item.create({data:{itemCode:'P54-'+tag+'-'+suffix,name:'P54 '+tag,itemType:'PRODUCT',unit:'EA'}})
 const center=await prisma.workCenter.create({data:{code:'P54-'+tag+'-'+suffix,name:'P54 '+tag,capacity:1}})
 const lotNo='P54-LOT-'+lotSuffix+'-'+suffix
 const wo=await prisma.workOrder.create({data:{woNumber:'P54-WO-'+tag+'-'+suffix,itemId:item.id,status:'IN_PROGRESS',plannedQty:10,plannedStart:new Date(Date.now()-3600000),plannedEnd:new Date(Date.now()+3600000),lotNo}})
 const operation=await prisma.operation.create({data:{workOrderId:wo.id,workCenterId:center.id,sequence:1,plannedQty:10,status:'IN_PROGRESS'}})
 const inspection=await prisma.inspection.create({data:{operationId:operation.id,inspectionType:'OUTGOING',inspectedQty:10,passQty:10,failQty:0,result:'PASS'}})
 const shipment=await prisma.shipment.create({data:{shipmentId:'P54-SHP-'+tag+'-'+suffix,shipDate:new Date(),customer:'Synthetic customer',itemId:item.id,lotId:lotNo,plannedQty:10,shippedQty:2,status}})
 return{item,center,lotNo,wo,operation,inspection,shipment}
}
async function createHold(f, token=qualityToken, reason='P54 synthetic quality hold reason') {
 return request('POST','/shipments/'+f.shipment.id+'/holds',token,{workOrderId:f.wo.id,inspectionId:f.inspection.id,reason})
}

before(async()=>{
 app=await NestFactory.create(AppModule,{logger:['error','warn']})
 app.setGlobalPrefix('api')
 app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true,transformOptions:{enableImplicitConversion:true}}))
 await app.listen(0,'127.0.0.1');base=await app.getUrl();prisma=app.get(PrismaService)
 adminToken=expectStatus(await request('POST','/auth/setup',undefined,{username:'p54-admin-'+suffix,name:'P54 admin',email:'p54-admin-'+suffix+'@example.invalid',password},{'x-setup-admin-secret':process.env.SETUP_ADMIN_SECRET}),201).token
 qualityToken=await createUser('QUALITY','quality')
 managerToken=await createUser('MANAGER','manager')
 viewerToken=await createUser('VIEWER','viewer')
})
after(async()=>{if(app)await app.close()})

test('HOLD requires auth, quality write permission, and a valid reason',async()=>{
 const f=await fixture('AUTH')
 assert.equal((await createHold(f,undefined)).status,401)
 assert.equal((await createHold(f,viewerToken)).status,403)
 assert.equal((await createHold(f,qualityToken,'bad')).status,400)
})

test('exact shipment item/LOT, WO, and OUTGOING inspection keys are enforced',async()=>{
 const f=await fixture('KEY')
 const otherItem=await prisma.item.create({data:{itemCode:'P54-OTHER-'+suffix,name:'P54 other',itemType:'PRODUCT',unit:'EA'}})
 const otherWo=await prisma.workOrder.create({data:{woNumber:'P54-WO-OTHER-'+suffix,itemId:f.item.id,status:'IN_PROGRESS',plannedQty:10,plannedStart:new Date(Date.now()-3600000),plannedEnd:new Date(Date.now()+3600000),lotNo:'P54-OTHER-LOT-'+suffix}})
 const center=f.center
 const otherOp=await prisma.operation.create({data:{workOrderId:otherWo.id,workCenterId:center.id,sequence:1,plannedQty:10,status:'IN_PROGRESS'}})
 const otherInspection=await prisma.inspection.create({data:{operationId:otherOp.id,inspectionType:'OUTGOING',inspectedQty:10,passQty:10,failQty:0,result:'PASS'}})
 assert.equal((await createHold({...f,wo:otherWo,inspection:otherInspection})).status,409,'different WO LOT is refused')
 assert.equal((await createHold({...f,inspection:otherInspection})).status,409,'inspection from another WO is refused')
 const wrongItemWo=await prisma.workOrder.create({data:{woNumber:'P54-WO-ITEM-'+suffix,itemId:otherItem.id,status:'IN_PROGRESS',plannedQty:10,plannedStart:new Date(Date.now()-3600000),plannedEnd:new Date(Date.now()+3600000),lotNo:f.lotNo}})
 const wrongOp=await prisma.operation.create({data:{workOrderId:wrongItemWo.id,workCenterId:center.id,sequence:2,plannedQty:10,status:'IN_PROGRESS'}})
 const wrongInspection=await prisma.inspection.create({data:{operationId:wrongOp.id,inspectionType:'OUTGOING',inspectedQty:10,passQty:10,failQty:0,result:'PASS'}})
 assert.equal((await createHold({...f,wo:wrongItemWo,inspection:wrongInspection})).status,409,'different item is refused')
})

test('active hold is unique under concurrent requests and does not alter shipment quantities/status',async()=>{
 const f=await fixture('RACE')
 const results=await Promise.all([createHold(f),createHold(f)])
 assert.deepEqual(results.map(r=>r.status).sort(),[201,409])
 const rows=expectStatus(await request('GET','/shipments/'+f.shipment.id+'/holds',qualityToken),200)
 assert.equal(rows.length,1);assert.equal(rows[0].status,'ACTIVE');assert.equal(rows[0].createdBySub,(await prisma.user.findFirst({where:{username:{startsWith:'p54-quality-'+suffix}}})).id)
 const unchanged=await prisma.shipment.findUnique({where:{id:f.shipment.id}})
 assert.equal(unchanged.status,'PARTIAL');assert.equal(Number(unchanged.shippedQty),2)
})

test('release is role-gated, non-self, atomic, and preserves history for a later HOLD cycle',async()=>{
 const f=await fixture('RELEASE')
 const created=expectStatus(await createHold(f),201)
 assert.equal((await request('PATCH','/shipments/'+f.shipment.id+'/holds/'+created.id+'/release',qualityToken,{reason:'quality review complete'})).status,403)
 assert.equal((await request('PATCH','/shipments/unknown/holds/'+created.id+'/release',managerToken,{reason:'out of scope attempt'})).status,404)
 const own=await fixture('SELF')
 const ownHold=expectStatus(await createHold(own,adminToken,'admin initiated synthetic hold reason'),201)
 assert.equal((await request('PATCH','/shipments/'+own.shipment.id+'/holds/'+ownHold.id+'/release',adminToken,{reason:'cannot self release'})).status,403)
 const releases=await Promise.all([1,2].map(()=>request('PATCH','/shipments/'+f.shipment.id+'/holds/'+created.id+'/release',managerToken,{reason:'independent quality review complete'})))
 assert.deepEqual(releases.map(r=>r.status).sort(),[200,409])
 const rows=expectStatus(await request('GET','/shipments/'+f.shipment.id+'/holds',managerToken),200)
 assert.equal(rows.length,1);assert.equal(rows[0].status,'RELEASED');assert.equal(rows[0].releaseReason,'independent quality review complete');assert.ok(rows[0].releasedAt)
 assert.equal((await createHold(f)).status,201,'a new HOLD cycle keeps the prior released record')
 assert.equal(expectStatus(await request('GET','/shipments/'+f.shipment.id+'/holds',managerToken),200).length,2)
})

test('completed or cancelled shipment cannot receive a new HOLD',async()=>{
 const completed=await fixture('COMPLETE','COMPLETED')
 const cancelled=await fixture('CANCEL','CANCELLED')
 assert.equal((await createHold(completed)).status,409)
 assert.equal((await createHold(cancelled)).status,409)
})
