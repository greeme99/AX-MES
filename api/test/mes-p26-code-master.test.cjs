const { before, after, test } = require('node:test')
const assert = require('node:assert/strict'), crypto = require('node:crypto')
assert.ok(['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL || 'postgresql://invalid/invalid').hostname))
assert.equal(process.env.MES_E2E, '1'); process.env.NODE_ENV='test'; process.env.AUTH_MODE='legacy'; process.env.JWT_SECRET=crypto.randomUUID()+crypto.randomUUID(); process.env.OUTBOX_RELAY_MS='3600000'; process.env.EVENT_RELAY_MAP='{}'; require('reflect-metadata')
const { NestFactory }=require('@nestjs/core'), { ValidationPipe }=require('@nestjs/common'), { AppModule }=require('../dist/src/app.module'), { PrismaService }=require('../dist/src/prisma/prisma.service')
let app, prisma, base, admin, viewer
const sign=(sub,username,roleCode)=>{const payload=JSON.stringify({sub,username,roleCode,iat:Date.now()});return Buffer.from(payload).toString('base64url')+'.'+crypto.createHmac('sha256',process.env.JWT_SECRET).update(payload).digest('hex')}
async function req(method,path,body,token=admin){const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=null};return{status:r.status,data}}
before(async()=>{app=await NestFactory.create(AppModule,{logger:['error','warn']});app.setGlobalPrefix('api');app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true,transformOptions:{enableImplicitConversion:true}}));await app.listen(0,'127.0.0.1');base=await app.getUrl();prisma=app.get(PrismaService);const setup=await req('POST','/auth/setup',{username:'p26-admin',password:crypto.randomUUID(),name:'P26 Admin',email:'p26-admin@example.invalid'},null);assert.equal(setup.status,201);admin=setup.data.token;const role=await prisma.role.create({data:{code:'P26_VIEWER',name:'P26 Viewer',permissions:['*:read']}});const user=await prisma.user.create({data:{username:'p26-viewer',email:'p26-viewer@example.invalid',passwordHash:'unused',name:'P26 Viewer',roleId:role.id}});viewer=sign(user.id,user.username,role.code)})
after(async()=>{await app?.close()})
test('P26 code registry uniqueness, validation, permission, revision race, soft deactivation and audit',async()=>{
 const item=await prisma.item.create({data:{itemCode:'P26-KEEP-'+crypto.randomUUID().slice(0,8),name:'P26 preserved synthetic component',itemType:'COMPONENT',unit:'EA'}})
 assert.equal((await req('POST','/code-master',{domainKey:'PROD_CATEGORY',code:'CAT-A',name:'Category A'},viewer)).status,403)
 const created=await req('POST','/code-master',{domainKey:'PROD_CATEGORY',code:'CAT-A',name:'Category A'});assert.equal(created.status,201);const id=created.data.id
 assert.equal((await req('POST','/code-master',{domainKey:'PROD_CATEGORY',code:'CAT-A',name:'Duplicate'})).status,409)
 assert.equal((await req('POST','/code-master',{domainKey:'PROD_COMMON',code:'CAT-A',name:'Other Domain'})).status,201)
 for(const body of [{domainKey:'BAD',code:'X',name:'Bad'},{domainKey:'SYS_COMMON',code:'lower',name:'Bad'},{domainKey:'SYS_COMMON',code:'DATE',name:'Bad',effectiveFrom:'2026-02-02',effectiveTo:'2026-01-01'}]) assert.equal((await req('POST','/code-master',body)).status,400)
 const list=await req('GET','/code-master?domainKey=PROD_CATEGORY',undefined,viewer);assert.equal(list.status,200);assert.ok(list.data.some(r=>r.id===id))
 const raced=await Promise.all([req('PATCH','/code-master/'+id,{revision:1,name:'Category A1'}),req('PATCH','/code-master/'+id,{revision:1,name:'Category A2'})]);assert.equal(raced.filter(r=>r.status===200).length,1);assert.equal(raced.filter(r=>r.status===409).length,1)
 const current=(await req('GET','/code-master/'+id,undefined,viewer)).data;assert.equal((await req('PATCH','/code-master/'+id,{revision:1,name:'stale'})).status,409)
 assert.equal((await req('PATCH','/code-master/'+id+'/active',{revision:current.revision,isActive:false})).status,200)
 assert.equal((await req('GET','/code-master?domainKey=PROD_CATEGORY',undefined,viewer)).data.some(r=>r.id===id),false)
 assert.equal((await req('GET','/code-master?domainKey=PROD_CATEGORY&includeInactive=true',undefined,viewer)).data.find(r=>r.id===id).isActive,false)
 assert.equal((await req('DELETE','/code-master/'+id)).status,404)
 const history=await req('GET','/code-master/'+id+'/history',undefined,viewer);assert.equal(history.status,200);assert.deepEqual(history.data.map(h=>h.action),['CREATE','UPDATE','DEACTIVATE'])
 const preserved=await prisma.item.findUnique({where:{id:item.id}});assert.equal(preserved.itemType,'COMPONENT');assert.equal(preserved.itemCode,item.itemCode)
})
