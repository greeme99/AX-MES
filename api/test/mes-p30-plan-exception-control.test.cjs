const {before,after,test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
assert.ok(['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').hostname));assert.equal(process.env.MES_E2E,'1');process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';process.env.JWT_SECRET=crypto.randomUUID()+crypto.randomUUID();process.env.OUTBOX_RELAY_MS='3600000';process.env.EVENT_RELAY_MAP='{}';require('reflect-metadata')
const {NestFactory}=require('@nestjs/core'),{AppModule}=require('../dist/src/app.module'),{PrismaService}=require('../dist/src/prisma/prisma.service')
let app,db,base,admin,viewer,owner,alert
const sign=(sub,username,roleCode)=>{const payload=JSON.stringify({sub,username,roleCode,iat:Date.now()});return Buffer.from(payload).toString('base64url')+'.'+crypto.createHmac('sha256',process.env.JWT_SECRET).update(payload).digest('hex')}
async function req(method,p,body,token=admin){const r=await fetch(base+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=null};return{status:r.status,data}}
before(async()=>{app=await NestFactory.create(AppModule,{logger:['error','warn']});app.setGlobalPrefix('api');await app.listen(0,'127.0.0.1');base=await app.getUrl();db=app.get(PrismaService);const s=await req('POST','/auth/setup',{username:'p30-admin',password:crypto.randomUUID(),name:'P30 Admin',email:'p30-admin@example.invalid'},null);assert.equal(s.status,201);admin=s.data.token
 const role=await db.role.create({data:{code:'P30_PLAN',name:'P30 Planning',permissions:['planning:*']}});owner=await db.user.create({data:{username:'p30-owner',email:'p30-owner@example.invalid',passwordHash:'unused',name:'P30 Owner',roleId:role.id}});const vr=await db.role.create({data:{code:'P30_VIEWER',name:'P30 Viewer',permissions:['*:read']}}),v=await db.user.create({data:{username:'p30-viewer',email:'p30-viewer@example.invalid',passwordHash:'unused',name:'P30 Viewer',roleId:vr.id}});viewer=sign(v.id,v.username,vr.code);alert=await db.alert.create({data:{alertType:'SCHEDULE',severity:'WARNING',sourceType:'SYNTHETIC',sourceId:'P30',message:'P30 synthetic alert'}})
})
after(async()=>{await app?.close()})
test('P30 exception evidence and plan drafts are isolated, permissioned, revision-safe and non-applying',async()=>{
 const source={alertId:alert.id},baseBody={code:'PEX-'+crypto.randomUUID().slice(0,8).toUpperCase(),title:'Synthetic late operation',causeEvidence:'Synthetic observed schedule warning',actionText:'Review sequence only',ownerId:owner.id,...source}
 assert.equal((await req('POST','/plan-exceptions',baseBody,viewer)).status,403)
 assert.equal((await req('POST','/plan-exceptions',{...baseBody,productionOrderId:'missing'})).status,400)
 assert.equal((await req('POST','/plan-exceptions',{...baseBody,productionOrderId:'also',alertId:undefined})).status,400)
 const made=await req('POST','/plan-exceptions',baseBody);assert.equal(made.status,201);assert.equal(made.data.status,'OPEN')
 assert.equal((await req('POST','/plan-exceptions',baseBody)).status,409)
 const draftBody={draftCode:'PCD-'+crypto.randomUUID().slice(0,8).toUpperCase(),title:'Proposed sequence window',justification:'Evidence-based review only',proposedStart:'2027-02-02T08:00:00.000Z',proposedEnd:'2027-02-02T10:00:00.000Z'}
 assert.equal((await req('POST','/plan-exceptions/'+made.data.id+'/drafts',{...draftBody,proposedEnd:'2027-02-02T07:00:00.000Z'})).status,400)
 const d=await req('POST','/plan-exceptions/'+made.data.id+'/drafts',draftBody);assert.equal(d.status,201);assert.equal(d.data.status,'DRAFT')
 assert.equal((await req('PATCH','/plan-exceptions/drafts/'+d.data.id,{revision:1,title:'viewer edit'},viewer)).status,403)
 const update={revision:1,title:'Updated evidence title'}
 const race=await Promise.all([req('PATCH','/plan-exceptions/'+made.data.id,update),req('PATCH','/plan-exceptions/'+made.data.id,update)])
 assert.deepEqual(race.map(x=>x.status).sort(),[200,409])
 const hist=await req('GET','/plan-exceptions/EXCEPTION/'+made.data.id+'/history');assert.ok(hist.data.length>=2)
 assert.equal((await db.alert.findUnique({where:{id:alert.id}})).status,'OPEN')
 assert.equal((await db.planControlDraft.findUnique({where:{id:d.data.id}})).status,'DRAFT')
 assert.equal((await req('POST','/plan-exceptions/'+made.data.id+'/apply',{})).status,404)
})
