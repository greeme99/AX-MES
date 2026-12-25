/* Real warehouse movement HTTP tests, only against an empty synthetic PostgreSQL DB. */
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid');
assert.ok(['localhost','127.0.0.1'].includes(db.hostname)&&db.pathname==='/mes_e2e','Use a new LOCAL mes_e2e database only');
assert.equal(process.env.MES_E2E,'1');
process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';process.env.JWT_SECRET=randomUUID();
process.env.OUTBOX_RELAY_MS='3600000';process.env.EVENT_RELAY_MAP='{}';
require('reflect-metadata');
const {NestFactory}=require('@nestjs/core');
const {ValidationPipe}=require('@nestjs/common');
const {AppModule}=require('../dist/src/app.module');
const {PrismaService}=require('../dist/src/prisma/prisma.service');
let app,prisma,base,token;
async function req(method,path,body){
 const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw}return {status:r.status,data};
}
function good(r,status=201){assert.equal(r.status,status,JSON.stringify(r));return r.data}
function bad(r,statuses=[400,409]){assert.ok(statuses.includes(r.status),JSON.stringify(r));}
before(async()=>{
 app=await NestFactory.create(AppModule,{logger:['error','warn']});
 app.setGlobalPrefix('api');app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true,transformOptions:{enableImplicitConversion:true}}));
 await app.listen(0,'127.0.0.1');base=await app.getUrl();prisma=app.get(PrismaService);
 token=good(await req('POST','/auth/setup',{username:'inventory-e2e-admin',password:randomUUID(),name:'Synthetic admin',email:'inventory@example.invalid'})).token;
 // Widen the race window without changing application code; only this disposable DB.
 await prisma.$executeRawUnsafe('CREATE FUNCTION e2e_stock_delay() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_sleep(0.04); RETURN NEW; END; $$');
 await prisma.$executeRawUnsafe('CREATE TRIGGER e2e_stock_delay BEFORE INSERT OR UPDATE ON "InventoryStock" FOR EACH ROW EXECUTE FUNCTION e2e_stock_delay()');
});
after(async()=>{if(app)await app.close()});
async function item(label){
 return prisma.item.create({data:{itemCode:'E2E-'+label+'-'+randomUUID().slice(0,8),name:'Synthetic '+label,itemType:'PRODUCT'}});
}
const move=(i,movementType,qty,extra={})=>req('POST','/inventory/movements',{itemId:i.id,locationCode:'WH-A',movementType,qty,...extra});
async function stocks(i){return prisma.inventoryStock.findMany({where:{itemId:i.id},orderBy:{locationCode:'asc'}})}
async function ledger(i){return prisma.stockMovement.findMany({where:{stock:{itemId:i.id}}})}
function net(rows){return rows.reduce((n,m)=>n+(m.movementType==='ISSUE'||m.movementType==='TRANSFER'?-1:1)*Math.round(Number(m.qty)*1000),0)/1000}
async function coherent(i,total,count){
 const rows=await stocks(i),moves=await ledger(i);
 assert.equal(rows.reduce((n,x)=>n+Math.round(Number(x.qtyOnHand)*1000),0)/1000,total);
 assert.equal(net(moves),total);assert.equal(moves.length,count);
 for(const s of rows){assert.ok(Number(s.qtyOnHand)>=0);assert.equal(Number(s.qtyOnHand),net(moves.filter(m=>m.stockId===s.id)));}
 return rows;
}
test('INV-01 concurrent receipts against existing stock retain both quantities',async()=>{
 const i=await item('existing');good(await move(i,'RECEIPT',10));
 const rs=await Promise.all([move(i,'RECEIPT',15),move(i,'RECEIPT',20)]);rs.forEach(r=>good(r));
 await coherent(i,45,3);
});
test('INV-02 two issues cannot spend the same stock',async()=>{
 const i=await item('issue');good(await move(i,'RECEIPT',100));
 const rs=await Promise.all([move(i,'ISSUE',75),move(i,'ISSUE',75)]);
 assert.equal(rs.filter(r=>r.status===201).length,1,JSON.stringify(rs));bad(rs.find(r=>r.status!==201));
 await coherent(i,25,2);
});
test('INV-03 concurrent first receipt with null LOT creates exactly one balance',async()=>{
 const i=await item('null');
 const rs=await Promise.all([move(i,'RECEIPT',10),move(i,'RECEIPT',20)]);rs.forEach(r=>good(r));
 assert.equal((await coherent(i,30,2)).length,1);
});
test('INV-04 concurrent first receipt with named LOT succeeds and stays one row',async()=>{
 const i=await item('lot');
 const rs=await Promise.all([move(i,'RECEIPT',10,{lotNo:'LOT-01'}),move(i,'RECEIPT',20,{lotNo:'LOT-01'})]);rs.forEach(r=>good(r));
 assert.equal((await coherent(i,30,2)).length,1);
});
test('INV-05 transfer conserves same LOT and records two linked movements',async()=>{
 const i=await item('transfer');good(await move(i,'RECEIPT',100,{lotNo:'L-A'}));
 good(await move(i,'TRANSFER',35,{targetLocationCode:'WH-B',lotNo:'L-A',referenceNo:'MV-SYN-01'}));
 const rows=await coherent(i,100,3);
 assert.deepEqual(rows.map(x=>[x.locationCode,x.lotNo,Number(x.qtyOnHand)]),[['WH-A','L-A',65],['WH-B','L-A',35]]);
 assert.equal((await ledger(i)).filter(x=>x.referenceNo==='MV-SYN-01').length,2);
});
test('INV-06 same-location transfer is rejected without ledger noise',async()=>{
 const i=await item('same');good(await move(i,'RECEIPT',10));
 bad(await move(i,'TRANSFER',5,{targetLocationCode:'WH-A'}));await coherent(i,10,1);
});
test('INV-07 insufficient or invalid quantities leave no stock or ledger writes',async()=>{
 const i=await item('invalid');
 bad(await move(i,'ISSUE',1));bad(await move(i,'RECEIPT',0));bad(await move(i,'RECEIPT',-1));bad(await move(i,'TRANSFER',1));
 assert.equal((await stocks(i)).length,0);assert.equal((await ledger(i)).length,0);
});
test('INV-08 below database precision is rejected rather than silently rounded',async()=>{
 const i=await item('precision');good(await move(i,'RECEIPT',0.101));
 bad(await move(i,'RECEIPT',0.0001));bad(await move(i,'ISSUE',0.1001));
 await coherent(i,0.101,1);
});
test('INV-09 decimal issue of exact existing quantity reaches zero',async()=>{
 const i=await item('decimal');good(await move(i,'RECEIPT',0.3));good(await move(i,'ISSUE',0.1));good(await move(i,'ISSUE',0.2));
 await coherent(i,0,3);
});
test('INV-10 preexisting ambiguous null LOT balances cannot be mutated silently',async()=>{
 const i=await item('ambiguous');
 for(const qty of [5,8]) await prisma.inventoryStock.create({data:{itemId:i.id,locationCode:'WH-A',qtyOnHand:qty,unitCode:'EA'}});
 bad(await move(i,'ISSUE',1),[409]);
 assert.deepEqual((await stocks(i)).map(x=>Number(x.qtyOnHand)).sort(),[5,8]);assert.equal((await ledger(i)).length,0);
});
test('INV-11 concurrent transfer and issue cannot overspend source',async()=>{
 const i=await item('transfer-race');good(await move(i,'RECEIPT',100));
 const [a,b]=await Promise.all([move(i,'TRANSFER',80,{targetLocationCode:'WH-B'}),move(i,'ISSUE',80)]);
 assert.equal([a,b].filter(r=>r.status===201).length,1,JSON.stringify([a,b]));
 bad([a,b].find(r=>r.status!==201));
 await coherent(i,a.status===201?100:20,a.status===201?3:2);
});
test('INV-12 failed destination write rolls back source quantity and ledger',async()=>{
 const i=await item('rollback');good(await move(i,'RECEIPT',50));
 await prisma.$executeRawUnsafe('ALTER TABLE "InventoryStock" ADD CONSTRAINT e2e_reject_target CHECK ("locationCode" <> \'WH-FAIL\')');
 try {bad(await move(i,'TRANSFER',10,{targetLocationCode:'WH-FAIL'}),[400,409,500]);}
 finally{await prisma.$executeRawUnsafe('ALTER TABLE "InventoryStock" DROP CONSTRAINT e2e_reject_target');}
 assert.equal((await coherent(i,50,1)).length,1);
});

test('P44 keyed stock movement replay does not double-apply inventory or ledger',async()=>{
 const i=await item('p44-retry'),key='P44-'+randomUUID();
 const payload={itemId:i.id,locationCode:'WH-A',movementType:'RECEIPT',qty:10,idempotencyKey:key,referenceNo:'P44-SYNTH'};
 const first=good(await req('POST','/inventory/movements',payload));
 const replay=good(await req('POST','/inventory/movements',payload));
 assert.deepEqual(replay,first);
 await coherent(i,10,1);
 bad(await req('POST','/inventory/movements',{...payload,qty:11}),[409]);
 await coherent(i,10,1);
});
test('P44 concurrent same-key requests create one movement and one stock delta',async()=>{
 const i=await item('p44-race'),key='P44-RACE-'+randomUUID();
 const payload={itemId:i.id,locationCode:'WH-A',movementType:'RECEIPT',qty:17.125,idempotencyKey:key};
 const rs=await Promise.all([req('POST','/inventory/movements',payload),req('POST','/inventory/movements',payload)]);
 rs.forEach(r=>good(r));assert.deepEqual(rs[0].data,rs[1].data);
 await coherent(i,17.125,1);
});
test('P44 keyed transfer replay keeps both sides and both ledger rows exactly once',async()=>{
 const i=await item('p44-transfer'),key='P44-XFER-'+randomUUID();
 good(await move(i,'RECEIPT',50,{lotNo:'LOT-P44'}));
 const payload={itemId:i.id,locationCode:'WH-A',movementType:'TRANSFER',qty:12.5,targetLocationCode:'WH-B',lotNo:'LOT-P44',idempotencyKey:key,referenceNo:'P44-XFER-SYNTH'};
 const first=good(await req('POST','/inventory/movements',payload));
 const replay=good(await req('POST','/inventory/movements',payload));
 assert.deepEqual(replay,first);
 const rows=await coherent(i,50,3);
 assert.deepEqual(rows.map(x=>[x.locationCode,x.lotNo,Number(x.qtyOnHand)]),[['WH-A','LOT-P44',37.5],['WH-B','LOT-P44',12.5]]);
});
