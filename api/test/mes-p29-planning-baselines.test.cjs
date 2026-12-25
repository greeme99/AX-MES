const {before,after,test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
assert.ok(['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').hostname));assert.equal(process.env.MES_E2E,'1');process.env.NODE_ENV='test';process.env.AUTH_MODE='legacy';process.env.JWT_SECRET=crypto.randomUUID()+crypto.randomUUID();process.env.OUTBOX_RELAY_MS='3600000';process.env.EVENT_RELAY_MAP='{}';require('reflect-metadata')
const {NestFactory}=require('@nestjs/core'),{ValidationPipe}=require('@nestjs/common'),{AppModule}=require('../dist/src/app.module'),{PrismaService}=require('../dist/src/prisma/prisma.service')
let app,db,base,admin,viewer,wc
const sign=(sub,username,roleCode)=>{const payload=JSON.stringify({sub,username,roleCode,iat:Date.now()});return Buffer.from(payload).toString('base64url')+'.'+crypto.createHmac('sha256',process.env.JWT_SECRET).update(payload).digest('hex')}
async function req(method,p,body,token=admin){const r=await fetch(base+'/api'+p,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=null};return{status:r.status,data}}
before(async()=>{app=await NestFactory.create(AppModule,{logger:['error','warn']});app.setGlobalPrefix('api');app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));await app.listen(0,'127.0.0.1');base=await app.getUrl();db=app.get(PrismaService);const s=await req('POST','/auth/setup',{username:'p29-admin',password:crypto.randomUUID(),name:'P29 Admin',email:'p29-admin@example.invalid'},null);assert.equal(s.status,201);admin=s.data.token
 const role=await db.role.create({data:{code:'P29_PLAN',name:'P29 Planning',permissions:['planning:*']}}),u=await db.user.create({data:{username:'p29-owner',email:'p29-owner@example.invalid',passwordHash:'unused',name:'P29 Owner',roleId:role.id}});const vr=await db.role.create({data:{code:'P29_VIEWER',name:'P29 Viewer',permissions:['*:read']}}),v=await db.user.create({data:{username:'p29-viewer',email:'p29-viewer@example.invalid',passwordHash:'unused',name:'P29 Viewer',roleId:vr.id}});viewer=sign(v.id,v.username,vr.code);wc=await db.workCenter.create({data:{code:'P29-WC-'+crypto.randomUUID().slice(0,7),name:'P29 Synthetic Cell'}});globalThis.p29Owner=u
})
after(async()=>{await app?.close()})
test('P29 work calendar and resource baseline validate timezone, dates, holiday/night windows, unique references, permissions, revisions and history',async()=>{
 const calBody={code:'P29-CAL-'+crypto.randomUUID().slice(0,6).toUpperCase(),name:'P29 synthetic local calendar',timeZone:'Asia/Seoul',validFrom:'2027-01-01',validTo:'2027-12-31'}
 assert.equal((await req('POST','/planning-masters/calendars',calBody,viewer)).status,403)
 assert.equal((await req('POST','/planning-masters/calendars',{...calBody,timeZone:'Mars/Olympus'})).status,400)
 assert.equal((await req('POST','/planning-masters/calendars',{...calBody,validFrom:'2027-12-31',validTo:'2027-01-01'})).status,400)
 const cal=await req('POST','/planning-masters/calendars',calBody);assert.equal(cal.status,201);assert.equal((await req('POST','/planning-masters/calendars',calBody)).status,409)
 const day=await req('POST','/planning-masters/calendars/'+cal.data.id+'/days',{workDate:'2027-01-04',isWorkingDay:true});assert.equal(day.status,201)
 assert.equal((await req('POST','/planning-masters/calendars/'+cal.data.id+'/days',{workDate:'2027-01-04',isWorkingDay:true})).status,409)
 const night=await req('POST','/planning-masters/days/'+day.data.id+'/intervals',{sequence:1,startMinute:1320,endMinute:360,endsNextDay:true,label:'Synthetic night'});assert.equal(night.status,201)
 assert.equal((await req('POST','/planning-masters/days/'+day.data.id+'/intervals',{sequence:2,startMinute:1380,endMinute:120,endsNextDay:true})).status,409)
 const next=await req('POST','/planning-masters/calendars/'+cal.data.id+'/days',{workDate:'2027-01-05',isWorkingDay:true});assert.equal(next.status,201)
 assert.equal((await req('POST','/planning-masters/days/'+next.data.id+'/intervals',{sequence:1,startMinute:300,endMinute:480,endsNextDay:false})).status,409,'next-day shift overlaps previous overnight window')
 const holiday=await req('POST','/planning-masters/calendars/'+cal.data.id+'/days',{workDate:'2027-01-06',isWorkingDay:false,note:'synthetic holiday'});assert.equal(holiday.status,201)
 assert.equal((await req('POST','/planning-masters/days/'+holiday.data.id+'/intervals',{sequence:1,startMinute:480,endMinute:600,endsNextDay:false})).status,400)
 const [a,b]=await Promise.all([req('PATCH','/planning-masters/calendars/'+cal.data.id,{revision:1,name:'P29 updated calendar'}),req('PATCH','/planning-masters/calendars/'+cal.data.id,{revision:1,name:'stale calendar'})]);assert.deepEqual([a.status,b.status].sort(),[200,409])
 const resourceBody={code:'P29-RES-'+crypto.randomUUID().slice(0,6).toUpperCase(),name:'P29 referenced work center',resourceKind:'WORK_CENTER',workCenterId:wc.id,effectiveFrom:'2027-01-01',effectiveTo:'2027-06-30'}
 assert.equal((await req('POST','/planning-masters/resources',resourceBody,viewer)).status,403)
 assert.equal((await req('POST','/planning-masters/resources',{...resourceBody,machineId:'extra'})).status,400)
 const resource=await req('POST','/planning-masters/resources',resourceBody);assert.equal(resource.status,201)
 assert.equal((await req('POST','/planning-masters/resources',{...resourceBody,code:'P29-RES-DUP',effectiveFrom:'2027-06-30',effectiveTo:'2027-12-31'})).status,409,'inclusive effective dates may not overlap')
 const hist=await req('GET','/planning-masters/CALENDAR/'+cal.data.id+'/history',undefined,viewer);assert.equal(hist.status,200);assert.equal(hist.data.length,2)
 const list=await req('GET','/planning-masters/calendars',undefined,viewer);assert.ok(list.data.some(x=>x.id===cal.data.id))
})
