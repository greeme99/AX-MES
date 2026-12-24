const {before,after,test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
assert.ok(['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').hostname));assert.equal(process.env.MES_E2E,'1');process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';process.env.JWT_SECRET=crypto.randomUUID()+crypto.randomUUID();process.env.OUTBOX_RELAY_MS='3600000';process.env.EVENT_RELAY_MAP='{}';require('reflect-metadata')
const {NestFactory}=require('@nestjs/core'),{ValidationPipe}=require('@nestjs/common'),{AppModule}=require('../dist/src/app.module'),{PrismaService}=require('../dist/src/prisma/prisma.service')
let app,prisma,base,admin,qa,viewer,qaUser,item,otherItem,step,otherStep
const sign=(sub,username,roleCode)=>{const payload=JSON.stringify({sub,username,roleCode,iat:Date.now()});return Buffer.from(payload).toString('base64url')+'.'+crypto.createHmac('sha256',process.env.JWT_SECRET).update(payload).digest('hex')}
async function req(method,path,body,token=admin){const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=null};return{status:r.status,data}}
before(async()=>{app=await NestFactory.create(AppModule,{logger:['error','warn']});app.setGlobalPrefix('api');app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true,transformOptions:{enableImplicitConversion:true}}));await app.listen(0,'127.0.0.1');base=await app.getUrl();prisma=app.get(PrismaService);const setup=await req('POST','/auth/setup',{username:'p27-admin',password:crypto.randomUUID(),name:'P27 Admin',email:'p27-admin@example.invalid'},null);assert.equal(setup.status,201);admin=setup.data.token
 const role=await prisma.role.create({data:{code:'P27_QUALITY',name:'P27 Quality',permissions:['quality:*']}}),u=await prisma.user.create({data:{username:'p27-quality',email:'p27-quality@example.invalid',passwordHash:'unused',name:'P27 Quality Reviewer',roleId:role.id}});qa=sign(u.id,u.username,role.code);qaUser=u
 const vRole=await prisma.role.create({data:{code:'P27_VIEWER',name:'P27 Viewer',permissions:['*:read']}}),v=await prisma.user.create({data:{username:'p27-viewer',email:'p27-viewer@example.invalid',passwordHash:'unused',name:'P27 Viewer',roleId:vRole.id}});viewer=sign(v.id,v.username,vRole.code)
 const wc=await prisma.workCenter.create({data:{code:'P27-WC-'+crypto.randomUUID().slice(0,6),name:'P27 Synthetic Cell'}});item=await prisma.item.create({data:{itemCode:'P27-ITEM-'+crypto.randomUUID().slice(0,6),name:'P27 Synthetic Board',itemType:'PRODUCT',unit:'EA'}});otherItem=await prisma.item.create({data:{itemCode:'P27-OTHER-'+crypto.randomUUID().slice(0,6),name:'P27 Other Board',itemType:'PRODUCT',unit:'EA'}})
 const routing=await prisma.routing.create({data:{itemId:item.id,version:'P27-A'}}),otherRouting=await prisma.routing.create({data:{itemId:otherItem.id,version:'P27-A'}});step=await prisma.routingStep.create({data:{routingId:routing.id,sequence:1,operationCode:'SMT',operationName:'SMT inspection',workCenterId:wc.id}});otherStep=await prisma.routingStep.create({data:{routingId:otherRouting.id,sequence:1,operationCode:'AOI',operationName:'AOI inspection',workCenterId:wc.id}})
})
after(async()=>{await app?.close()})
test('P27 mapping draft preserves Item/RoutingStep scope, validates version/unit/date, permissions, reviewer assignment and audit without disposition',async()=>{
 const body={itemId:item.id,routingStepId:step.id,inspectionType:'IN_PROCESS',inspectionItemCode:'VISUAL-A',inspectionItemName:'Visual check',unitCode:'MM',version:'1',effectiveFrom:'2026-01-01',effectiveTo:'2026-12-31'}
 assert.equal((await req('GET','/inspection-mappings/options?itemId='+item.id,undefined,viewer)).status,200)
 const options=await req('GET','/inspection-mappings/options?itemId='+item.id,undefined,viewer);assert.ok(options.data.steps.some(s=>s.id===step.id));assert.ok(!options.data.steps.some(s=>s.id===otherStep.id))
 assert.equal((await req('POST','/inspection-mappings',body,viewer)).status,403)
 assert.equal((await req('POST','/inspection-mappings',{...body,routingStepId:otherStep.id})).status,400)
 assert.equal((await req('POST','/inspection-mappings',{...body,effectiveFrom:'2026-12-31',effectiveTo:'2026-01-01'})).status,400)
 assert.equal((await req('POST','/inspection-mappings',{...body,unitCode:'mm'})).status,400)
 assert.equal((await req('POST','/inspection-mappings',{...body,lowerLimit:0,upperLimit:5})).status,400,'mapping DTO rejects unapproved specification limits')
 assert.equal((await req('POST','/inspection-mappings',{...body,sampleSize:5})).status,400,'mapping DTO rejects unapproved CTQ sample counts')
 const created=await req('POST','/inspection-mappings',body);assert.equal(created.status,201);const id=created.data.id
 assert.equal((await req('POST','/inspection-mappings',body)).status,409)
 assert.equal((await req('POST','/inspection-mappings',{...body,version:'2'})).status,201)
 assert.equal((await req('GET','/inspection-mappings/reviewers',undefined,viewer)).status,403)
 const reviewers=await req('GET','/inspection-mappings/reviewers',undefined,admin);assert.ok(reviewers.data.some(u=>u.id===qaUser.id))
 assert.equal((await req('PATCH','/inspection-mappings/'+id+'/reviewer',{revision:1,reviewerId:qaUser.id})).status,200)
 const assigned=(await req('GET','/inspection-mappings/'+id,undefined,viewer)).data;assert.equal(assigned.status,'REVIEW_ASSIGNED');assert.equal(assigned.reviewerName,'P27 Quality Reviewer')
 assert.equal((await req('PATCH','/inspection-mappings/'+id+'/reviewer',{revision:2,reviewerId:(await prisma.user.findUnique({where:{username:'p27-admin'}})).id})).status,400,'author cannot self-assign as reviewer')
 assert.equal((await req('PATCH','/inspection-mappings/'+id,{revision:2,inspectionItemName:'visual updated'})).status,200)
 assert.equal((await req('PATCH','/inspection-mappings/'+id,{revision:2,inspectionItemName:'stale'})).status,409)
 const history=await req('GET','/inspection-mappings/'+id+'/history',undefined,viewer);assert.deepEqual(history.data.map(x=>x.action),['CREATE_DRAFT','ASSIGN_REVIEWER','UPDATE_DRAFT'])
 await assert.rejects(prisma.item.delete({where:{id:item.id}}),e=>e.code==='P2003')
 assert.equal((await req('GET','/inspections',undefined,viewer)).status,200)
 assert.equal((await req('POST','/inspection-mappings/'+id+'/approve',{})).status,404,'no acceptance or automatic decision endpoint exists')
})
