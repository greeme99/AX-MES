/* Security regression against an empty, isolated synthetic PostgreSQL DB. */
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID,createHmac}=require('node:crypto');
const {createBadgeFixture}=require('./badge-fixture.cjs');
const db=new URL(process.env.DATABASE_URL||'postgresql://invalid.invalid/invalid');
assert.ok(['127.0.0.1','localhost'].includes(db.hostname)&&db.pathname==='/mes_e2e');
assert.equal(process.env.MES_E2E,'1');
process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';const jwtSecret=randomUUID();process.env.JWT_SECRET=jwtSecret;
process.env.INTERNAL_EVENT_SECRET=randomUUID();process.env.EVENT_RELAY_MAP='{}';process.env.OUTBOX_RELAY_MS='3600000';
require('reflect-metadata');
const {NestFactory}=require('@nestjs/core');
const {ValidationPipe}=require('@nestjs/common');
const {AppModule}=require('../dist/src/app.module');
const {PrismaService}=require('../dist/src/prisma/prisma.service');
let app,prisma,base,admin,viewer,operator,viewerId,operatorId,item,po,wc;
let badge;
async function req(method,path,body,token,headers={}){
 if(method==='POST' && badge && token && token!==viewer) body=await badge.prepare(path,body,token);
 const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw}return {status:r.status,data};
}
function is(r,status){assert.equal(r.status,status,JSON.stringify(r.data));return r.data}
before(async()=>{
 app=await NestFactory.create(AppModule,{logger:['error','warn']});app.setGlobalPrefix('api');app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true,transformOptions:{enableImplicitConversion:true}}));
 await app.listen(0,'127.0.0.1');base=await app.getUrl();prisma=app.get(PrismaService);
 badge=createBadgeFixture(()=>prisma,(body,actor)=>req('POST','/operators/badge-pin/verify',body,actor).then(r=>({status:r.status,data:r.data?.data??r.data})));
 const password=randomUUID();
 const pair=await Promise.all([req('POST','/auth/setup',{username:'auth-e2e-admin',password,name:'E2E Admin',email:'e2e-auth@example.invalid'}),req('POST','/auth/setup',{username:'auth-e2e-admin2',password,name:'E2E Admin 2',email:'e2e-auth2@example.invalid'})]);
 assert.equal(pair.filter(r=>r.status===201).length,1,JSON.stringify(pair));
 assert.ok([400,409].includes(pair.find(r=>r.status!==201).status));
 admin=pair.find(r=>r.status===201).data.token;assert.equal(await prisma.user.count(),1);
 for(const [code,name] of [['VIEWER','viewer'],['OPERATOR','operator']]){
  const role=await prisma.role.findUnique({where:{code}});
  const u=is(await req('POST','/users',{username:name,password,name,email:name+'@example.invalid',roleId:role.id},admin),201);
  const login=is(await req('POST','/auth/login',{username:name,password}),201).token;
  if(code==='VIEWER'){viewer=login;viewerId=u.id}else{operator=login;operatorId=u.id}
 }
 item=await prisma.item.create({data:{itemCode:'AUTH-E2E',name:'Synthetic part',itemType:'PRODUCT'}});
 wc=await prisma.workCenter.create({data:{code:'AUTH-E2E',name:'Synthetic center'}});
 po=await prisma.productionOrder.create({data:{erpOrderNo:'AUTH-E2E',itemId:item.id,planQty:100,dueDate:new Date(Date.now()+86400000),status:'RELEASED'}});
});
after(async()=>{if(app)await app.close()});
test('AUTH-01 anonymous mutation denied',async()=>{is(await req('POST','/production-orders/'+po.id+'/work-orders',{qty:1}),401);assert.equal(await prisma.workOrder.count({where:{productionOrderId:po.id}}),0)});
test('AUTH-02 viewer cannot create work order',async()=>{is(await req('POST','/production-orders/'+po.id+'/work-orders',{qty:1},viewer),403)});
test('AUTH-03 operator cannot administer users',async()=>{is(await req('PATCH','/users/'+viewerId+'/status',{status:'LOCKED'},operator),403)});
test('AUTH-04 authorized admin operation succeeds; viewer read allowed',async()=>{
 is(await req('GET','/production-orders/'+po.id,undefined,viewer),200);
 is(await req('POST','/production-orders/'+po.id+'/work-orders',{qty:10},admin),201);
});
test('AUTH-05 locked account rejects previously issued token',async()=>{
 await prisma.user.update({where:{id:viewerId},data:{status:'LOCKED'}});
 is(await req('GET','/production-orders/'+po.id,undefined,viewer),401);
});
test('AUTH-06 expired synthetic legacy token is rejected',async()=>{
 const payload=JSON.stringify({sub:operatorId,username:'operator',roleCode:'OPERATOR',iat:Date.now()-9*3600000});
 const expired=Buffer.from(payload).toString('base64url')+'.'+createHmac('sha256',jwtSecret).update(payload).digest('hex');
 is(await req('GET','/production-orders/'+po.id,undefined,expired),401);
});
test('AUTH-07 internal event missing and wrong secret are rejected; authorized invalid body is handled',async()=>{
 const p='/internal/events/plm-revision-released';
 is(await req('POST',p,{}),401);
 is(await req('POST',p,{},undefined,{'x-internal-event-secret':'wrong-test-secret'}),401);
 const r=is(await req('POST',p,{},undefined,{'x-internal-event-secret':process.env.INTERNAL_EVENT_SECRET}),200);
 assert.equal(r.status,'INVALID');
});
test('AUTH-08 health ping remains public',async()=>{is(await req('GET','/health/ping'),200)});
test('AUTH-09 production anonymous data access is denied; health stays public',async()=>{
 const old=process.env.NODE_ENV;process.env.NODE_ENV='production';
 try {is(await req('GET','/production-orders/'+po.id),401);is(await req('GET','/health/ping'),200)}
 finally{process.env.NODE_ENV=old}
});
test('AUTH-10 missing event secret configuration fails closed',async()=>{
 const old=process.env.INTERNAL_EVENT_SECRET;delete process.env.INTERNAL_EVENT_SECRET;
 try {is(await req('POST','/internal/events/plm-revision-released',{},undefined,{'x-internal-event-secret':old}),401)}
 finally{process.env.INTERNAL_EVENT_SECRET=old}
});
test('AUTH-11 operator can submit production result but cannot change operation state',async()=>{
 const direct=await prisma.workOrder.create({data:{woNumber:'AUTH-E2E-OP',itemId:item.id,plannedQty:10,plannedStart:new Date(),plannedEnd:new Date(Date.now()+86400000),status:'IN_PROGRESS'}});
 const op=await prisma.operation.create({data:{workOrderId:direct.id,workCenterId:wc.id,sequence:1,status:'IN_PROGRESS',plannedQty:10}});
 is(await req('PATCH','/operations/'+op.id+'/status',{status:'COMPLETED'},operator),403);
 const keyed={goodQty:5,defectQty:1,submissionKey:randomUUID()};const accepted=is(await req('POST','/operations/'+op.id+'/results',keyed,operator),201);
 assert.equal(is(await req('POST','/operations/'+op.id+'/results',keyed,operator),201).id,accepted.id);
 await prisma.user.update({where:{id:viewerId},data:{status:'ACTIVE'}});
 try { is(await req('POST','/operations/'+op.id+'/results',{goodQty:5,defectQty:1,submissionKey:randomUUID()},viewer),403) }
 finally { await prisma.user.update({where:{id:viewerId},data:{status:'LOCKED'}}) }
 const row=await prisma.operation.findUnique({where:{id:op.id}});assert.equal(Number(row.actualQty),5);
 assert.equal(await prisma.productionResult.count({where:{operationId:op.id}}),1);
});
test('AUTH-12 legacy token requires configured non-default secret',async()=>{
 const old=process.env.JWT_SECRET;delete process.env.JWT_SECRET;
 try{is(await req('GET','/production-orders/'+po.id,undefined,admin),503)}
 finally{process.env.JWT_SECRET=old}
});
test('AUTH-13 legacy password upgraded upon valid login; distinct salts for new users',async()=>{
 const {createHash}=require('node:crypto');
 const role=await prisma.role.findUnique({where:{code:'VIEWER'}});
 const password=randomUUID();
 const legacyHash=createHash('sha256').update(password+'MES_SALT_2025').digest('hex');
 const old=await prisma.user.create({data:{username:'legacy-e2e',email:'legacy@example.invalid',name:'Legacy test',roleId:role.id,passwordHash:legacyHash}});
 is(await req('POST','/auth/login',{username:'legacy-e2e',password:'incorrect-password-test'}),401);
 assert.equal((await prisma.user.findUnique({where:{id:old.id}})).passwordHash,legacyHash);
 is(await req('POST','/auth/login',{username:'legacy-e2e',password}),201);
 assert.match((await prisma.user.findUnique({where:{id:old.id}})).passwordHash,/^scrypt:v1:/);
 is(await req('POST','/auth/login',{username:'legacy-e2e',password}),201);
 const v=await prisma.user.findUnique({where:{id:viewerId}});const o=await prisma.user.findUnique({where:{id:operatorId}});
 assert.match(v.passwordHash,/^scrypt:v1:/);assert.match(o.passwordHash,/^scrypt:v1:/);assert.notEqual(v.passwordHash,o.passwordHash);
});
test('AUTH-14 production setup is protected even before account-count check',async()=>{
 const old=process.env.NODE_ENV;process.env.NODE_ENV='production';
 try{is(await req('POST','/auth/setup',{username:'unwanted',password:randomUUID(),name:'Synthetic',email:'unwanted@example.invalid'}),401)}
 finally{process.env.NODE_ENV=old}
});
