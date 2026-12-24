/* Actual isolated PostgreSQL + Nest for logistics query contracts. */
const {before,after,test}=require('node:test');const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid');assert.ok(['localhost','127.0.0.1'].includes(db.hostname)&&db.pathname==='/mes_e2e');assert.equal(process.env.MES_E2E,'1');
process.env.TZ='Asia/Seoul';process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';process.env.JWT_SECRET=randomUUID();process.env.EVENT_RELAY_MAP='{}';process.env.OUTBOX_RELAY_MS='3600000';
require('reflect-metadata');const {NestFactory}=require('@nestjs/core');const {ValidationPipe}=require('@nestjs/common');
const {AppModule}=require('../dist/src/app.module');const {PrismaService}=require('../dist/src/prisma/prisma.service');
let app,prisma,base,token,ea,kg;
async function req(method,p,body){const r=await fetch(base+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw}return {status:r.status,data}}
function good(r,status=200){assert.equal(r.status,status,JSON.stringify(r));return r.data}
before(async()=>{
 app=await NestFactory.create(AppModule,{logger:['error','warn']});app.setGlobalPrefix('api');app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true,transformOptions:{enableImplicitConversion:true}}));await app.listen(0,'127.0.0.1');base=await app.getUrl();prisma=app.get(PrismaService);
 token=good(await req('POST','/auth/setup',{username:'logistics-admin',password:randomUUID(),name:'Synthetic admin',email:'logistics@example.invalid'}),201).token;
 ea=await prisma.item.create({data:{itemCode:'FG-EA',name:'Synthetic finished good',itemType:'PRODUCT',unit:'EA'}});
 kg=await prisma.item.create({data:{itemCode:'FG-KG',name:'Synthetic weight item',itemType:'PRODUCT',unit:'KG'}});
});
after(async()=>{if(app)await app.close()});
const ship=(id,extra={})=>prisma.shipment.create({data:{shipmentId:id,itemId:ea.id,shipDate:new Date('2026-06-15T12:00:00+09:00'),customer:'Synthetic Customer',plannedQty:100,shippedQty:60,progressRate:60,status:'PARTIAL',...extra}});
const mov=(id,status,moveType,extra={})=>prisma.logisticsMove.create({data:{moveId:id,itemId:ea.id,moveDate:new Date('2026-06-15T12:00:00+09:00'),sourceLocation:'WH-A',targetLocation:'LINE01',qty:2.125,uom:'EA',status,moveType,automationFlag:false,...extra}});
test('LOG-01 actual sample CSV status and movement types normalize and filter without losing source',async()=>{
 for(const [i,state,type] of [[1,'Requested','완제품입고'],[2,'Assigned','자재불출'],[3,'InTransit','WIP이동'],[4,'Delayed','출하피킹'],[5,'Completed','완제품입고'],[6,'COMPLETED','INBOUND']])await mov('MV-'+i,state,type,{automationFlag:i%2===0});
 const all=good(await req('GET','/shipments/moves?limit=10'));
 assert.equal(all.total,6);const m=all.data.find(x=>x.moveId==='MV-3');
 assert.equal(m.status,'IN_TRANSIT');assert.equal(m.moveType,'WIP_TRANSFER');assert.equal(m.sourceStatus,'InTransit');assert.equal(m.qty,2.125);
 assert.equal(good(await req('GET','/shipments/moves?status=PENDING')).total,1);
 assert.equal(good(await req('GET','/shipments/moves?scope=processing')).total,4);
 assert.equal(good(await req('GET','/shipments/moves?scope=inout')).total,4);
 const s=good(await req('GET','/shipments/moves/summary'));assert.equal(s.completed,2);assert.equal(s.completionRate,33.3);assert.equal(s.autoRate,50);
});
test('LOG-02 shipment wire quantities are numeric and search/status/pallet scopes use complete database',async()=>{
 await ship('SHIP-A',{palletId:'PAL-A',lotId:'LOT-A',customer:'Alpha'});
 await ship('SHIP-B',{status:'COMPLETED',palletId:null,customer:'Beta'});
 const r=good(await req('GET','/shipments?q=PAL-A&scope=pallet'));
 assert.equal(r.total,1);assert.equal(r.data[0].shipmentId,'SHIP-A');assert.equal(r.data[0].progressRate,60);assert.equal(r.data[0].plannedQty,100);
 assert.equal(good(await req('GET','/shipments?scope=plan&q=alpha')).total,1);
 assert.equal(good(await req('GET','/shipments?scope=result&status=COMPLETED')).total,1);
});
test('LOG-03 malformed query parameters reject with 400 instead of DB or negative pagination errors',async()=>{
 for(const p of ['/shipments?status=BAD','/shipments?page=0','/shipments?limit=101','/shipments?limit=foo','/shipments?dateFrom=2026-02-30','/shipments?dateFrom=2026-06-16&dateTo=2026-06-15','/shipments/moves?page=-1','/shipments/moves?limit=1x','/shipments/moves?dateTo=invalid']){
  const r=await req('GET',p);assert.equal(r.status,400,p+' '+JSON.stringify(r));
 }
});
test('LOG-04 local business-day filter includes midnight and end milliseconds, excludes next day',async()=>{
 for(const [id,time] of [['EARLY','2026-06-16T00:00:00.000+09:00'],['LATE','2026-06-16T23:59:59.999+09:00'],['NEXT','2026-06-17T00:00:00.000+09:00']]){
  await ship('SHIP-'+id,{customer:'Boundary',shipDate:new Date(time)});await mov('MV-'+id,'Completed','완제품입고',{moveDate:new Date(time)});
 }
 const s=good(await req('GET','/shipments?dateFrom=2026-06-16&dateTo=2026-06-16&customer=Boundary'));
 assert.deepEqual(s.data.map(x=>x.shipmentId).sort(),['SHIP-EARLY','SHIP-LATE']);
 const m=good(await req('GET','/shipments/moves?dateFrom=2026-06-16&dateTo=2026-06-16'));
 assert.deepEqual(m.data.map(x=>x.moveId).sort(),['MV-EARLY','MV-LATE']);
});
test('LOG-05 whole-day totals honor precision, all rows and distinct units',async()=>{
 const today=new Date();today.setHours(12,0,0,0);
 await prisma.shipment.createMany({data:Array.from({length:103},(_,i)=>({shipmentId:'TODAY-EA-'+i,itemId:ea.id,shipDate:today,customer:'Synthetic',plannedQty:0.2,shippedQty:0.1,status:'PARTIAL'}))});
 await ship('TODAY-KG',{itemId:kg.id,shipDate:today,plannedQty:2,shippedQty:1.125});
 const s=good(await req('GET','/shipments/summary'));
 assert.equal(s.todayCount,104);assert.equal(s.todayShipped,11.425);assert.equal(s.todayPlanned,22.6);
 assert.deepEqual(s.todayByUnit.sort((a,b)=>a.unit.localeCompare(b.unit)),[{unit:'EA',plannedQty:20.6,shippedQty:10.3,planAchieveRate:50},{unit:'KG',plannedQty:2,shippedQty:1.125,planAchieveRate:56.3}]);
 assert.match(s.businessDate,/^\d{4}-\d{2}-\d{2}$/);
});
test('LOG-06 item aggregation preserves decimals and literal customer keys',async()=>{
 const item=await prisma.item.create({data:{itemCode:'DECIMAL',name:'Synthetic',itemType:'PRODUCT',unit:'KG'}});
 await ship('AGG-A',{itemId:item.id,plannedQty:0.1,shippedQty:0.1,customer:'constructor'});
 await ship('AGG-B',{itemId:item.id,plannedQty:0.2,shippedQty:0.2,customer:'__proto__'});
 const x=good(await req('GET','/shipments/by-item')).find(x=>x.itemCode==='DECIMAL');
 assert.equal(x.unit,'KG');assert.equal(x.plannedQty,0.3);assert.equal(x.shippedQty,0.3);assert.equal(x.byCustomer.constructor,0.1);assert.equal(x.byCustomer.__proto__,0.2);
});
test('LOG-07 shipment and logistic reads never mutate stock balance or ledger',async()=>{
 const receipt=good(await req('POST','/inventory/movements',{itemId:ea.id,locationCode:'WH-FG',lotNo:'LOT-A',movementType:'RECEIPT',qty:100}),201);
 good(await req('GET','/shipments'));good(await req('GET','/shipments/moves'));const stocks=good(await req('GET','/inventory/stocks?locationCode=WH-FG'));
 assert.ok(stocks.some(x=>x.itemCode==='FG-EA'&&x.lotNo==='LOT-A'&&x.qtyOnHand===100));
 assert.equal(await prisma.stockMovement.count({where:{stockId:receipt.id}}),1);
});
