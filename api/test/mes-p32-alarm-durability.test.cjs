const {before,after,test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
assert.ok(['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').hostname));assert.equal(process.env.MES_E2E,'1');process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';process.env.JWT_SECRET=crypto.randomUUID()+crypto.randomUUID();process.env.OUTBOX_RELAY_MS='3600000';process.env.EVENT_RELAY_MAP='{}';require('reflect-metadata')
const {NestFactory}=require('@nestjs/core'),{AppModule}=require('../dist/src/app.module'),{PrismaService}=require('../dist/src/prisma/prisma.service'),{AlarmService}=require('../dist/src/modules/alarm/alarm.service')
let app,db,base,admin,viewer,secondAdmin
const sign=(sub,username,roleCode)=>{const payload=JSON.stringify({sub,username,roleCode,iat:Date.now()});return Buffer.from(payload).toString('base64url')+'.'+crypto.createHmac('sha256',process.env.JWT_SECRET).update(payload).digest('hex')}
async function boot(){app=await NestFactory.create(AppModule,{logger:['error','warn']});app.setGlobalPrefix('api');await app.listen(0,'127.0.0.1');base=await app.getUrl();db=app.get(PrismaService)}
async function req(method,p,body,token=admin){const r=await fetch(base+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=null};return{status:r.status,data:data?.statusCode&&data?.data?data.data:data}}
before(async()=>{await boot();const s=await req('POST','/auth/setup',{username:'p32-admin',password:crypto.randomUUID(),name:'P32 Admin',email:'p32-admin@example.invalid'},null);assert.equal(s.status,201);admin=s.data.token
 const vr=await db.role.create({data:{code:'P32_VIEWER',name:'P32 Viewer',permissions:['*:read']}}),v=await db.user.create({data:{username:'p32-viewer',email:'p32-viewer@example.invalid',passwordHash:'unused',name:'P32 Viewer',roleId:vr.id}});viewer=sign(v.id,v.username,vr.code)
 const ar=await db.role.create({data:{code:'P32_ACK',name:'P32 Ack Admin',permissions:['alarm:ack']}}),a=await db.user.create({data:{username:'p32-ack2',email:'p32-ack2@example.invalid',passwordHash:'unused',name:'P32 Ack 2',roleId:ar.id}});secondAdmin=sign(a.id,a.username,ar.code)
})
after(async()=>{await app?.close()})
test('P32 alarms persist before return, survive restart, dedupe and ACK atomically with authenticated actor',async()=>{
 const service=app.get(AlarmService),sourceId='P32-'+crypto.randomUUID()
 const failing=new AlarmService({$transaction:async()=>{throw new Error('synthetic Alert DB failure')}});await assert.rejects(()=>failing.create({severity:'WARNING',category:'MACHINE',code:'P32_FAIL',title:'failure',message:'must not report saved'}),/synthetic Alert DB failure/)
 const alarm=await service.create({severity:'WARNING',category:'MACHINE',code:'P32_SYNTHETIC_DOWN',title:'P32 synthetic alarm',message:'synthetic reason',sourceId,sourceRef:'P32-MACHINE'})
 assert.ok(alarm.id);assert.equal(alarm.dbId,alarm.id)
 const duplicate=await service.create({severity:'WARNING',category:'MACHINE',code:'P32_SYNTHETIC_DOWN',title:'P32 synthetic alarm',message:'synthetic reason',sourceId,sourceRef:'P32-MACHINE'});assert.equal(duplicate.id,alarm.id)
 const concurrent=await Promise.all([service.create({severity:'WARNING',category:'MACHINE',code:'P32_CONCURRENT',title:'P32 concurrent',message:'synthetic reason',sourceId,sourceRef:'P32-MACHINE'}),service.create({severity:'WARNING',category:'MACHINE',code:'P32_CONCURRENT',title:'P32 concurrent',message:'synthetic reason',sourceId,sourceRef:'P32-MACHINE'})]);assert.equal(concurrent[0].id,concurrent[1].id)
 const listed=await req('GET','/alarms?unackOnly=true&limit=200');assert.equal(listed.status,200);assert.equal(listed.data.data.filter(x=>x.id===alarm.id).length,1);assert.equal(listed.data.unackCount,await db.alert.count({where:{status:'OPEN'}}))
 assert.equal((await req('PATCH',`/alarms/${alarm.id}/acknowledge`,{},viewer)).status,403)
 const race=await Promise.all([req('PATCH',`/alarms/${alarm.id}/acknowledge`,{},admin),req('PATCH',`/alarms/${alarm.id}/acknowledge`,{},secondAdmin)]);assert.deepEqual(race.map(x=>x.status),[200,200]);assert.ok(['p32-admin','p32-ack2'].includes(race[0].data.acknowledgedBy));assert.equal(race[0].data.acknowledgedBy,race[1].data.acknowledgedBy)
 assert.equal(await db.alert.count({where:{id:alarm.id,status:'ACK'}}),1)
 await app.close();await boot();const afterRestart=await req('GET','/alarms?limit=200');assert.equal(afterRestart.status,200);const persisted=afterRestart.data.data.find(x=>x.id===alarm.id);assert.ok(persisted);assert.equal(persisted.acknowledgedBy,race[0].data.acknowledgedBy);assert.equal((await req('GET','/alarms/count')).data.unackCount,await db.alert.count({where:{status:'OPEN'}}))
})
