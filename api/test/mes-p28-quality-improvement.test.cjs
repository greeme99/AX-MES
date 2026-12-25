const {before,after,test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
assert.ok(['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').hostname));assert.equal(process.env.MES_E2E,'1');process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';process.env.JWT_SECRET=crypto.randomUUID()+crypto.randomUUID();process.env.OUTBOX_RELAY_MS='3600000';process.env.EVENT_RELAY_MAP='{}';require('reflect-metadata')
const {NestFactory}=require('@nestjs/core'),{ValidationPipe}=require('@nestjs/common'),{AppModule}=require('../dist/src/app.module'),{PrismaService}=require('../dist/src/prisma/prisma.service')
let app,prisma,base,admin,viewer,wc,owner
const sign=(sub,username,roleCode)=>{const payload=JSON.stringify({sub,username,roleCode,iat:Date.now()});return Buffer.from(payload).toString('base64url')+'.'+crypto.createHmac('sha256',process.env.JWT_SECRET).update(payload).digest('hex')}
async function req(method,path,body,token=admin){const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=null};return{status:r.status,data}}
before(async()=>{app=await NestFactory.create(AppModule,{logger:['error','warn']});app.setGlobalPrefix('api');app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));await app.listen(0,'127.0.0.1');base=await app.getUrl();prisma=app.get(PrismaService);const setup=await req('POST','/auth/setup',{username:'p28-admin',password:crypto.randomUUID(),name:'P28 Admin',email:'p28-admin@example.invalid'},null);assert.equal(setup.status,201);admin=setup.data.token
 const role=await prisma.role.create({data:{code:'P28_QUALITY',name:'P28 Quality',permissions:['quality:*']}});owner=await prisma.user.create({data:{username:'p28-owner',email:'p28-owner@example.invalid',passwordHash:'unused',name:'P28 Owner',roleId:role.id}});const vr=await prisma.role.create({data:{code:'P28_VIEWER',name:'P28 Viewer',permissions:['*:read']}}),vu=await prisma.user.create({data:{username:'p28-viewer',email:'p28-viewer@example.invalid',passwordHash:'unused',name:'P28 Viewer',roleId:vr.id}});viewer=sign(vu.id,vu.username,vr.code)
 wc=await prisma.workCenter.create({data:{code:'P28-WC-'+crypto.randomUUID().slice(0,7),name:'P28 Synthetic Cell'}})
})

test('P39 line audit observations remain policy-neutral drafts with authenticated history, revision control and no delete/status transition',async()=>{
 const suffix=crypto.randomUUID().slice(0,8),doc=await prisma.document.create({data:{docNumber:'P39-DOC-'+suffix,title:'Synthetic observation evidence',type:'FORM'}})
 const body={observationCode:'P39-OBS-'+suffix,question:'Is the fixture position recorded?',observation:'Operator noted a loose locator; no pass/fail judgment was made.',workCenterId:wc.id,ownerId:owner.id,evidenceDocumentId:doc.id}
 assert.equal((await req('POST','/quality-improvements/line-audit-observations',body,viewer)).status,403,'read-only user cannot create a line observation')
 assert.equal((await req('POST','/quality-improvements/line-audit-observations',{...body,ownerId:'missing-user'})).status,400,'missing owner is rejected')
 assert.equal((await req('POST','/quality-improvements/line-audit-observations',{...body,checklistResult:'PASS'})).status,400,'official checklist result is outside this contract')
 const created=await req('POST','/quality-improvements/line-audit-observations',body);assert.equal(created.status,201);assert.equal(created.data.status,'DRAFT');assert.equal(created.data.createdById,(await prisma.user.findUniqueOrThrow({where:{username:'p28-admin'}})).id)
 assert.equal((await req('POST','/quality-improvements/line-audit-observations',body)).status,409,'observation code is unique')
 const list=await req('GET','/quality-improvements/line-audit-observations?workCenterId='+wc.id,undefined,viewer);assert.equal(list.status,200);assert.ok(list.data.some(x=>x.id===created.data.id));assert.equal(list.data.find(x=>x.id===created.data.id).evidenceDocument.docNumber,doc.docNumber)
 const [first,stale]=await Promise.all([
  req('PATCH','/quality-improvements/line-audit-observations/'+created.data.id,{revision:1,observation:'Updated synthetic note only.'}),
  req('PATCH','/quality-improvements/line-audit-observations/'+created.data.id,{revision:1,question:'Changed question concurrently.'}),
 ]);assert.deepEqual([first.status,stale.status].sort(),[200,409],'one revision wins and stale edit conflicts')
 assert.equal((await req('PATCH','/quality-improvements/line-audit-observations/'+created.data.id,{revision:2,status:'APPROVED'})).status,400,'draft cannot be approved or status changed')
 assert.equal((await req('DELETE','/quality-improvements/line-audit-observations/'+created.data.id)).status,404,'no destructive delete endpoint exists')
 const history=await req('GET','/quality-improvements/line-audit-observations/'+created.data.id+'/history',undefined,viewer);assert.equal(history.status,200);assert.equal(history.data.length,2);assert.equal(history.data[0].action,'CREATE_DRAFT');assert.equal(history.data[1].action,'UPDATE_DRAFT');assert.equal(history.data[0].actorId,created.data.createdById)
 const stored=await prisma.lineAuditObservationDraft.findUniqueOrThrow({where:{id:created.data.id}});assert.equal(stored.status,'DRAFT');assert.equal(stored.revision,2)
})
after(async()=>{await app?.close()})
test('P28 internal improvement records enforce scope, duplicate/revision conflicts, role access and append-only history without NCR or approval side effects',async()=>{
 const options=await req('GET','/quality-improvements/options',undefined,viewer);assert.equal(options.status,200);assert.ok(options.data.workCenters.some(x=>x.id===wc.id))
 const body={caseCode:'P28-QI-'+crypto.randomUUID().slice(0,6),title:'Synthetic line improvement',workCenterId:wc.id,ownerId:owner.id,dueAt:'2027-01-15T00:00:00.000Z'}
 assert.equal((await req('POST','/quality-improvements',body,viewer)).status,403)
 assert.equal((await req('POST','/quality-improvements',{...body,ownerId:'missing-user'})).status,400)
 assert.equal((await req('POST','/quality-improvements',{...body,approved:true})).status,400,'approval fields are not part of this internal tracking contract')
 const created=await req('POST','/quality-improvements',body);assert.equal(created.status,201);const row=created.data
 assert.equal((await req('POST','/quality-improvements',body)).status,409)
 const act={activityCode:'ACT-01',title:'Confirm containment follow-up',ownerId:owner.id}
 assert.equal((await req('POST','/quality-improvements/'+row.id+'/activities',act,viewer)).status,403)
 const added=await req('POST','/quality-improvements/'+row.id+'/activities',act);assert.equal(added.status,201)
 assert.equal((await req('POST','/quality-improvements/'+row.id+'/activities',act)).status,409)
 const [first,stale]=await Promise.all([req('PATCH','/quality-improvements/'+row.id,{revision:1,status:'IN_PROGRESS'}),req('PATCH','/quality-improvements/'+row.id,{revision:1,status:'BLOCKED'})])
 assert.deepEqual([first.status,stale.status].sort(),[200,409])
 const updatedActivity=await req('PATCH','/quality-improvements/activities/'+added.data.id,{revision:1,status:'DONE'});assert.equal(updatedActivity.status,200)
 const list=await req('GET','/quality-improvements',undefined,viewer);assert.equal(list.status,200);assert.equal(list.data[0].ownerName,'P28 Owner')
 const history=await req('GET','/quality-improvements/'+row.id+'/history',undefined,viewer);assert.equal(history.status,200);assert.equal(history.data.length,2)
 const ah=await req('GET','/quality-improvements/'+row.id+'/activities',undefined,viewer);assert.equal(ah.data[0].status,'DONE')
 assert.equal((await req('POST','/quality-improvements/'+row.id+'/approve',{})).status,404,'no corrective-action approval route exists')
})

test('P35 my issues are server-scoped to JWT subject and summary aggregates cases/activities independently with UTC overdue rules',async()=>{
 const second=await prisma.user.create({data:{username:'p35-other-'+crypto.randomUUID().slice(0,6),email:'p35-other-'+crypto.randomUUID().slice(0,6)+'@example.invalid',passwordHash:'unused',name:'P35 Other',roleId:owner.roleId}})
 const ownerToken=sign(owner.id,owner.username,'P28_QUALITY')
 const due= new Date(Date.now()-60_000).toISOString()
 const own=await req('POST','/quality-improvements',{caseCode:'P35-OWN-'+crypto.randomUUID().slice(0,6),title:'Assigned owner case',workCenterId:wc.id,ownerId:owner.id,dueAt:due},admin);assert.equal(own.status,201)
 const other=await req('POST','/quality-improvements',{caseCode:'P35-OTHER-'+crypto.randomUUID().slice(0,6),title:'Other owner case',workCenterId:wc.id,ownerId:second.id,dueAt:due},admin);assert.equal(other.status,201)
 const mineActivity=await req('POST','/quality-improvements/'+own.data.id+'/activities',{activityCode:'P35-ACT-'+crypto.randomUUID().slice(0,5),title:'Owner action',ownerId:owner.id,dueAt:due},admin);assert.equal(mineActivity.status,201)
 const otherActivity=await req('POST','/quality-improvements/'+own.data.id+'/activities',{activityCode:'P35-OTHER-ACT-'+crypto.randomUUID().slice(0,5),title:'Other action',ownerId:second.id,dueAt:due},admin);assert.equal(otherActivity.status,201)
 assert.equal((await req('GET','/quality-improvements/mine',undefined,null)).status,401)
 const mine=await req('GET','/quality-improvements/mine?ownerId='+second.id,undefined,ownerToken);assert.equal(mine.status,200)
 assert.equal(mine.data.cases.filter(x=>x.id===own.data.id).length,1);assert.ok(mine.data.cases.every(x=>x.ownerId===owner.id));assert.equal(mine.data.cases.some(x=>x.id===other.data.id),false);assert.equal(mine.data.activities.filter(x=>x.id===mineActivity.data.id).length,1);assert.ok(mine.data.activities.every(x=>x.ownerId===owner.id));assert.equal(mine.data.activities.some(x=>x.id===otherActivity.data.id),false);assert.ok(mine.data.activities.every(x=>x.improvementCase.ownerId===owner.id))
 const summary=await req('GET','/quality-improvements/summary',undefined,viewer);assert.equal(summary.status,200);assert.equal(summary.data.scope,'INTERNAL_TRACKING_ONLY');assert.ok(summary.data.cases.total>=2);assert.ok(summary.data.activities.total>=2);assert.ok(summary.data.cases.overdue>=2);assert.ok(summary.data.activities.overdue>=2)
 const ownHistory=await req('GET','/quality-improvements/'+own.data.id+'/history',undefined,admin);assert.equal(ownHistory.status,200);assert.equal(ownHistory.data.length,1)
})
