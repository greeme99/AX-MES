/* P57 internal shipment reservation state transition E2E on isolated PostgreSQL only. */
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
process.env.SETUP_ADMIN_SECRET='p57-synthetic-setup-only'
process.env.EVENT_RELAY_MAP='{}'
process.env.OUTBOX_RELAY_MS='3600000'
require('reflect-metadata')
const { NestFactory } = require('@nestjs/core')
const { AppModule } = require('../dist/src/app.module')
const { PrismaService } = require('../dist/src/prisma/prisma.service')
const { ShipmentHoldService } = require('../dist/src/modules/shipment/shipment-hold.service')
const { ShipmentIssueReservationService } = require('../dist/src/modules/shipment/shipment-issue-reservation.service')
let app, prisma, holds, reservations
const serviceActor={type:'SERVICE',id:'p57-synthetic-erp'}
const suffix=randomUUID().slice(0,8).toUpperCase()

async function fixture(tag) {
 const item=await prisma.item.create({data:{itemCode:'P57-'+tag+'-'+suffix,mdmItemId:randomUUID(),name:'P57 '+tag,itemType:'PRODUCT',unit:'EA'}})
 const center=await prisma.workCenter.create({data:{code:'P57-'+tag+'-'+suffix,name:'P57 '+tag,capacity:1}})
 const lotNo='P57-LOT-'+tag+'-'+suffix
 const wo=await prisma.workOrder.create({data:{woNumber:'P57-WO-'+tag+'-'+suffix,itemId:item.id,status:'IN_PROGRESS',plannedQty:10,plannedStart:new Date(Date.now()-3600000),plannedEnd:new Date(Date.now()+3600000),lotNo}})
 const operation=await prisma.operation.create({data:{workOrderId:wo.id,workCenterId:center.id,sequence:1,plannedQty:10,status:'IN_PROGRESS'}})
 const inspection=await prisma.inspection.create({data:{operationId:operation.id,inspectionType:'OUTGOING',inspectedQty:10,passQty:10,failQty:0,result:'PASS'}})
 const shipment=await prisma.shipment.create({data:{shipmentId:'P57-SHP-'+tag+'-'+suffix,shipDate:new Date(),customer:'Synthetic customer',itemId:item.id,lotId:lotNo,plannedQty:10,shippedQty:0,status:'PLANNED'}})
 return{item,center,lotNo,wo,operation,inspection,shipment}
}
async function allocation(f, opts={}) {
 const allocatedQty=opts.allocatedQty||'10'
 return prisma.shipmentLineAllocation.create({data:{
  erpShipmentLineId:opts.erpShipmentLineId||randomUUID(),
  erpReservationId:opts.erpReservationId||randomUUID(),
  erpLotAllocationId:opts.erpLotAllocationId||randomUUID(),
  erpLotId:opts.erpLotId||randomUUID(),
  erpItemId:opts.erpItemId??f.item.mdmItemId,
  erpWarehouseCode:opts.erpWarehouseCode||'P57-WH-'+suffix,
  erpLotReservedQty:opts.erpLotReservedQty??allocatedQty,
  shipmentId:opts.shipmentId||f.shipment.id,
  itemId:opts.itemId||f.item.id,
  lotNo:opts.lotNo||f.lotNo,
  uom:opts.uom||f.item.unit,
  allocatedQty,
 }})
}
function reserveInput(a, f, opts={}) {
 return {
  requestId:opts.requestId||randomUUID(),
  allocationId:a.id,
  erpShipmentLineId:a.erpShipmentLineId,
  itemId:f.item.id,
  lotNo:a.lotNo,
  quantity:opts.quantity||'2',
  uom:a.uom,
 }
}
async function expectConflict(promise) {
 await assert.rejects(promise,e=>typeof e.getStatus==='function'&&e.getStatus()===409)
}
const quality={id:'p57-quality-user',name:'P57 quality',role:'QUALITY'}

before(async()=>{
 app=await NestFactory.create(AppModule,{logger:['error','warn']})
 await app.listen(0,'127.0.0.1')
 prisma=app.get(PrismaService)
 holds=app.get(ShipmentHoldService)
 reservations=app.get(ShipmentIssueReservationService)
})
after(async()=>{if(app)await app.close()})

test('one ERP line may map to distinct validated LOT allocations; mismatched item/UOM/LOT is rejected',async()=>{
 const f=await fixture('MAP')
 const second=await prisma.shipment.create({data:{shipmentId:'P57-SHP2-'+suffix,shipDate:new Date(),customer:'Synthetic customer',itemId:f.item.id,lotId:'P57-LOT-SECOND-'+suffix,plannedQty:10,shippedQty:0,status:'PLANNED'}})
 const erpLine=randomUUID()
 const erpReservationId=randomUUID()
 const a1=await allocation(f,{erpShipmentLineId:erpLine,erpReservationId,allocatedQty:'4'})
 const a2=await allocation(f,{erpShipmentLineId:erpLine,erpReservationId,shipmentId:second.id,lotNo:second.lotId,allocatedQty:'6'})
 assert.equal(a1.erpReservationId,a2.erpReservationId)
 assert.notEqual(a1.erpLotAllocationId,a2.erpLotAllocationId)
 const r1=await reservations.reserve(reserveInput(a1,f,{quantity:'4'}),serviceActor)
 const r2=await reservations.reserve(reserveInput(a2,f,{quantity:'6'}),serviceActor)
 assert.equal(r1.status,'RESERVED');assert.equal(r2.status,'RESERVED')
 await expectConflict(reservations.reserve({...reserveInput(a1,f),lotNo:second.lotId},serviceActor))
 await expectConflict(reservations.reserve({...reserveInput(a1,f),uom:'KG'},serviceActor))
 await expectConflict(reservations.reserve({...reserveInput(a1,f),erpShipmentLineId:randomUUID()},serviceActor))
})

test('ERP evidence must match canonical MDM ID and exact LOT quantity; missing or changed evidence fails closed',async()=>{
 const f=await fixture('EVIDENCE')
 const a=await allocation(f,{allocatedQty:'5'})
 const input=reserveInput(a,f,{quantity:'2'})
 await prisma.shipmentLineAllocation.update({where:{id:a.id},data:{erpItemId:randomUUID()}})
 await expectConflict(reservations.reserve(input,serviceActor))
 await prisma.shipmentLineAllocation.update({where:{id:a.id},data:{erpItemId:f.item.mdmItemId,erpLotReservedQty:'4'}})
 await expectConflict(reservations.reserve(input,serviceActor))
 await prisma.shipmentLineAllocation.update({where:{id:a.id},data:{erpLotReservedQty:'5'}})
 const reserved=await reservations.reserve(input,serviceActor)
 assert.equal(reserved.status,'RESERVED')
})

test('legacy allocation without imported ERP evidence is preserved but cannot be reserved',async()=>{
 const f=await fixture('LEGACY-EVIDENCE')
 const a=await prisma.shipmentLineAllocation.create({data:{
  erpShipmentLineId:randomUUID(),shipmentId:f.shipment.id,itemId:f.item.id,
  lotNo:f.lotNo,uom:f.item.unit,allocatedQty:'10',
 }})
 await expectConflict(reservations.reserve(reserveInput(a,f),serviceActor))
})
test('same request ID and payload is idempotent under concurrency; changed payload conflicts',async()=>{
 const f=await fixture('IDEMP')
 const a=await allocation(f,{allocatedQty:'5'})
 const input=reserveInput(a,f,{quantity:'2'})
 const [one,two]=await Promise.all([reservations.reserve(input,serviceActor),reservations.reserve(input,serviceActor)])
 assert.equal(one.id,two.id);assert.equal(one.reservationToken,two.reservationToken)
 await expectConflict(reservations.reserve({...input,quantity:'3'},serviceActor))
 await prisma.shipmentLineAllocation.update({where:{id:a.id},data:{erpLotAllocationId:randomUUID()}})
 await expectConflict(reservations.reserve(input,serviceActor))
 const count=await prisma.shipmentIssueReservation.count({where:{requestId:input.requestId}})
 assert.equal(count,1)
})

test('per-allocation concurrent reservations serialize and committed partial quantities respect allocation limit',async()=>{
 const f=await fixture('QTY')
 const a=await allocation(f,{allocatedQty:'5'})
 const concurrent=await Promise.allSettled([
  reservations.reserve(reserveInput(a,f,{quantity:'3'}),serviceActor),
  reservations.reserve(reserveInput(a,f,{quantity:'3'}),serviceActor),
 ])
 assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1)
 assert.equal(concurrent.filter(x=>x.status==='rejected').length,1)
 const first=concurrent.find(x=>x.status==='fulfilled').value
 await reservations.beginDispatch(first.requestId,first.reservationToken,serviceActor)
 await reservations.confirm(first.requestId,first.reservationToken,'P57-ERP-ISSUE-'+suffix,serviceActor)
 const second=await reservations.reserve(reserveInput(a,f,{quantity:'2'}),serviceActor)
 await reservations.cancel(second.requestId,second.reservationToken,'P57-WMS-NO-MOVE-'+suffix,{type:'SYSTEM',id:'synthetic-reconciler'})
 await expectConflict(reservations.reserve(reserveInput(a,f,{quantity:'3'}),serviceActor))
})

test('a quality HOLD wins before dispatch-start, preserves reason, cancels reservation, and blocks later start',async()=>{
 const f=await fixture('HOLD-WINS')
 const a=await allocation(f)
 const r=await reservations.reserve(reserveInput(a,f),serviceActor)
 const hold=await holds.create(f.shipment.id,{workOrderId:f.wo.id,inspectionId:f.inspection.id,reason:'P57 quality concern is confirmed'},quality)
 assert.equal(hold.status,'ACTIVE')
 assert.equal(hold.reason,'P57 quality concern is confirmed')
 const stored=await prisma.shipmentIssueReservation.findUnique({where:{id:r.id}})
 assert.equal(stored.status,'CANCELLED')
 assert.equal(stored.cancellationReason,'QUALITY_HOLD_BEFORE_DISPATCH')
 await expectConflict(reservations.beginDispatch(r.requestId,r.reservationToken,serviceActor))
 const history=await prisma.shipmentIssueReservationHistory.findMany({where:{reservationId:r.id},orderBy:{createdAt:'asc'}})
 assert.ok(history.some(x=>x.action==='CANCELLED_BY_QUALITY_HOLD'))
 await expectConflict(reservations.reserve(reserveInput(a,f),serviceActor))
})

test('dispatch-start and new HOLD race is serialized; HOLD reason persists and blocks later reservations',async()=>{
 const f=await fixture('HOLD-RACE')
 const a=await allocation(f)
 const r=await reservations.reserve(reserveInput(a,f),serviceActor)
 const results=await Promise.allSettled([
  reservations.beginDispatch(r.requestId,r.reservationToken,serviceActor),
  holds.create(f.shipment.id,{workOrderId:f.wo.id,inspectionId:f.inspection.id,reason:'P57 concurrent quality hold reason'},quality),
 ])
 const holdResult=results.find(x=>x.status==='fulfilled'&&x.value?.status==='ACTIVE')
 assert.ok(holdResult,'the quality HOLD is always stored')
 assert.equal(holdResult.value.reason,'P57 concurrent quality hold reason')
 const stored=await prisma.shipmentIssueReservation.findUnique({where:{id:r.id}})
 assert.ok(['CANCELLED','RECONCILIATION_REQUIRED'].includes(stored.status))
 if(stored.status==='RECONCILIATION_REQUIRED') {
  const committed=await reservations.confirm(r.requestId,r.reservationToken,'P57-INFLIGHT-ERP-'+suffix,serviceActor)
  assert.equal(committed.status,'COMMITTED')
 }
 await expectConflict(reservations.reserve(reserveInput(a,f),serviceActor))
})

test('expired lease becomes reconciliation-blocked; timeout alone cannot release it',async()=>{
 const f=await fixture('EXPIRE')
 const a=await allocation(f)
 const r=await reservations.reserve(reserveInput(a,f),serviceActor)
 await prisma.shipmentIssueReservation.update({where:{id:r.id},data:{leaseExpiresAt:new Date(Date.now()-1000)}})
 await expectConflict(reservations.beginDispatch(r.requestId,r.reservationToken,serviceActor))
 let stored=await prisma.shipmentIssueReservation.findUnique({where:{id:r.id}})
 assert.equal(stored.status,'RECONCILIATION_REQUIRED')
 await expectConflict(reservations.reserve(reserveInput(a,f),serviceActor))
 await reservations.cancel(r.requestId,r.reservationToken,'P57-POSITIVE-NO-ISSUE-'+suffix,{type:'SYSTEM',id:'synthetic-reconciler'})
 stored=await prisma.shipmentIssueReservation.findUnique({where:{id:r.id}})
 assert.equal(stored.status,'EXPIRED')
})
