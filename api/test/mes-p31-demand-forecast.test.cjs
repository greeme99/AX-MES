const {before,after,test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
assert.ok(['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').hostname));assert.equal(process.env.MES_E2E,'1');process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';process.env.JWT_SECRET=crypto.randomUUID()+crypto.randomUUID();process.env.OUTBOX_RELAY_MS='3600000';process.env.EVENT_RELAY_MAP='{}';require('reflect-metadata')
const {NestFactory}=require('@nestjs/core'),{AppModule}=require('../dist/src/app.module'),{PrismaService}=require('../dist/src/prisma/prisma.service')
let app,db,base,admin,viewer,item
const sign=(sub,username,roleCode)=>{const payload=JSON.stringify({sub,username,roleCode,iat:Date.now()});return Buffer.from(payload).toString('base64url')+'.'+crypto.createHmac('sha256',process.env.JWT_SECRET).update(payload).digest('hex')}
async function req(method,p,body,token=admin){const r=await fetch(base+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=null};return{status:r.status,data:data?.statusCode&&data?.data?data.data:data}}
before(async()=>{app=await NestFactory.create(AppModule,{logger:['error','warn']});app.setGlobalPrefix('api');await app.listen(0,'127.0.0.1');base=await app.getUrl();db=app.get(PrismaService);const s=await req('POST','/auth/setup',{username:'p31-admin',password:crypto.randomUUID(),name:'P31 Admin',email:'p31-admin@example.invalid'},null);assert.equal(s.status,201);admin=s.data.token
 const role=await db.role.create({data:{code:'P31_PLAN',name:'P31 Planning',permissions:['planning:*']}});const owner=await db.user.create({data:{username:'p31-owner',email:'p31-owner@example.invalid',passwordHash:'unused',name:'P31 Owner',roleId:role.id}});const vr=await db.role.create({data:{code:'P31_VIEWER',name:'P31 Viewer',permissions:['*:read']}}),v=await db.user.create({data:{username:'p31-viewer',email:'p31-viewer@example.invalid',passwordHash:'unused',name:'P31 Viewer',roleId:vr.id}});viewer=sign(v.id,v.username,vr.code)
 item=await db.item.create({data:{itemCode:'P31-'+crypto.randomUUID().slice(0,7).toUpperCase(),name:'P31 Synthetic finished good',itemType:'PRODUCT',unit:'EA'}});globalThis.p31Owner=owner
})
after(async()=>{await app?.close()})
test('P31 ERP production-order periods and model snapshot drafts are source-labeled, unit-safe, permissioned and never score accuracy',async()=>{
 const due=new Date('2027-02-15T00:00:00Z'),po=await db.productionOrder.create({data:{erpOrderNo:'P31-ERP-'+crypto.randomUUID().slice(0,7).toUpperCase(),itemId:item.id,planQty:'12.500',dueDate:due}})
 const orders=await req('GET','/production-orders?dueFrom=2027-02-01&dueTo=2027-02-28&limit=100');assert.equal(orders.status,200);const found=orders.data.data.find(x=>x.id===po.id);assert.ok(found);assert.equal(found.planQty,12.5);assert.equal(found.itemCode,item.itemCode);assert.equal(found.unit,'EA');assert.equal(found.dueDate.slice(0,10),'2027-02-15')
 assert.equal((await req('POST','/forecast-model-drafts',{code:'P31-MODEL-1',name:'Synthetic draft model'},viewer)).status,403)
 const model=await req('POST','/forecast-model-drafts',{code:'P31-MODEL-'+crypto.randomUUID().slice(0,6).toUpperCase(),name:'Manual internal demand model',description:'Draft contract only'});assert.equal(model.status,201);assert.equal(model.data.status,'DRAFT')
 const baseBody={code:'P31-SNAP-'+crypto.randomUUID().slice(0,7).toUpperCase(),itemId:item.id,targetYear:2027,targetWeek:7,quantity:0,unit:'EA',asOfAt:'2027-01-10T12:00:00.000Z',sourceNote:'Synthetic source/version evidence'}
 assert.equal((await req('POST','/forecast-model-drafts/'+model.data.id+'/snapshots',{...baseBody,unit:'KG'})).status,400)
 assert.equal((await req('POST','/forecast-model-drafts/'+model.data.id+'/snapshots',{...baseBody,targetYear:2027,targetWeek:53})).status,400)
 assert.equal((await req('POST','/forecast-model-drafts/'+model.data.id+'/snapshots',{...baseBody,quantity:-1})).status,400)
 const snap=await req('POST','/forecast-model-drafts/'+model.data.id+'/snapshots',baseBody);assert.equal(snap.status,201);assert.equal(Number(snap.data.quantity),0);assert.equal(snap.data.status,'DRAFT')
 assert.equal((await req('POST','/forecast-model-drafts/'+model.data.id+'/snapshots',baseBody)).status,409)
 assert.equal((await req('POST','/forecast-model-drafts/snapshots/'+snap.data.id+'/withdraw',{revision:1},viewer)).status,403)
 const race=await Promise.all([req('POST','/forecast-model-drafts/snapshots/'+snap.data.id+'/withdraw',{revision:1}),req('POST','/forecast-model-drafts/snapshots/'+snap.data.id+'/withdraw',{revision:1})]);assert.deepEqual(race.map(x=>x.status).sort(),[201,409])
 const history=await req('GET','/forecast-model-drafts/SNAPSHOT/'+snap.data.id+'/history');assert.equal(history.status,200);assert.equal(history.data.length,2)
 assert.equal((await req('GET','/forecast-model-drafts/accuracy')).status,404)
})
