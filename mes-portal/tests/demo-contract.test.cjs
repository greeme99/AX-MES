const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
process.env.NEXT_PUBLIC_DEMO_MODE='true';
process.env.NEXT_PUBLIC_API_URL='https://invalid.test';
let network=0;
global.fetch=async()=>{network++;throw Error('demo must not call backend')};
const a=require('../src/lib/api-client.ts');
test('ERP order -> WO -> routing and quality failure',async()=>{
 const {data}=await a.productionOrderApi.list();
 const wo=await a.workOrderApi.get(data[0].workOrders[0].id);
 const ops=await a.operationApi.listByWorkOrder(wo.id);
 assert.equal(ops.length,4);
 assert.ok(ops.every(op=>op.routingStep.operationName&&op.workCenter.name));
 assert.ok(ops.every(op=>Number.isFinite(Number(op.actualQty))));
 const qc=await a.inspectionApi.list({workOrderId:wo.id,result:'FAIL'});
 assert.equal(qc.total,1);
 assert.equal(qc.data[0].failQty,8);
 assert.ok(ops.some(op=>op.id===qc.data[0].operationId));
});
test('Batch1 demo scanner resolves only exact local WO without contacting an API',async()=>{
 const {data}=await a.workOrderApi.list({limit:1});
 const found=await a.workOrderApi.findByNumber(data[0].woNumber);
 assert.equal(found.id,data[0].id);
 await assert.rejects(a.workOrderApi.findByNumber('WO-NOT-FOUND'));
 assert.equal(network,0);
});
test('Batch7 quality WO scanner keeps demo lookup exact and inspection writes blocked',async()=>{
 const {data}=await a.workOrderApi.list({limit:1});
 assert.equal((await a.workOrderApi.findByNumber(data[0].woNumber)).id,data[0].id);
 await assert.rejects(a.workOrderApi.findByNumber('QC-NO-SUCH-WO'));
 await assert.rejects(a.inspectionApi.create({operationId:'demo-op'}),e=>e.status===403);
 assert.equal(network,0);
});
test('Batch3 demo exposes actual routing codes without connecting or reporting',async()=>{
 const ops=await a.operationApi.listByWorkOrder('wo-001');
 assert.ok(ops.length>1);
 assert.ok(ops.every(op=>op.routingStep?.operationCode));
 assert.equal(new Set(ops.map(op=>`${op.routingStep.operationCode}:${op.sequence}`)).size,ops.length);
 await assert.rejects(a.operationApi.reportResult(ops[0].id,{goodQty:1,defectQty:0,submissionKey:'batch3-demo-key'}),e=>e.status===403);
 assert.equal(network,0);
});
test('Batch4 demo traces exact material and LOT only from local current input records',async()=>{
 const inputs=await a.materialInputApi.list('wo-001');
 const row=inputs.find(x=>x.lotNo&&x.actualQty>0);
 assert.ok(row);
 const trace=await a.materialInputApi.traceLot(row.material.id,row.lotNo,1,50);
 assert.ok(trace.total>0);
 assert.ok(trace.data.every(x=>x.material.id===row.material.id&&x.lotNo===row.lotNo&&x.actualQty>0));
 assert.equal((await a.materialInputApi.traceLot('wrong-item',row.lotNo)).total,0);
 assert.equal(network,0);
});
test('Batch5 demo compares a current BOM reference only and never contacts the backend',async()=>{
 const ref=await a.materialInputApi.bomReference('wo-001');
 assert.equal(ref.status,'COMPARABLE');
 assert.equal(ref.basis,'CURRENT_EFFECTIVE_BOM_REFERENCE');
 assert.ok(ref.reference?.version);
 assert.ok(ref.notInReference.length>0);
 assert.ok(ref.notRecorded.length>0);
 const noRef=await a.materialInputApi.bomReference('wo-003');
 assert.equal(noRef.status,'NO_REFERENCE');
 assert.equal(network,0);
});
test('LOT trace follows same inspection',async()=>{
 const results=await a.lotApi.search('WO-2026-001');
 assert.equal(results.length,1);
 const trace=await a.lotApi.trace(results[0].lotNo);
 assert.equal(trace.woNumber,'WO-2026-001');
 assert.equal(trace.operations.length,4);
 assert.ok(trace.operations.every(op=>op.actualQty===op.productionResults.reduce((n,r)=>n+Number(r.goodQty),0)));
 assert.ok(trace.operations.some(op=>op.inspections.some(q=>q.failQty===8)));
});
test('inventory shortage and kitting are consistent',async()=>{
 const stocks=await a.inventoryApi.stocks({shortageOnly:true});
 assert.ok(stocks.length>0);
 assert.ok(stocks.every(s=>s.isShortage));
 assert.equal((await a.inventoryApi.summary()).shortageCount,stocks.length);
 const status=await a.materialInputApi.kittingStatus('wo-001');
 assert.equal(status.total,2);
 assert.equal(status.kitted,1);
 assert.equal(status.rate,50);
});
test('maintenance and alarm refer to failed machine',async()=>{
 const machines=await a.machineApi.list();
 const down=machines.data.find(m=>m.currentStatus?.status==='DOWN');
 assert.equal(down.machineCode,'MCH-C01');
 const pm=await a.maintenanceApi.list({machineId:down.id});
 assert.equal(pm.length,1);
 const alarms=await a.alarmApi.list({severity:'CRITICAL'});
 assert.ok(alarms.data.some(x=>x.title.includes(down.machineCode)));
});
test('P38 maintenance paging and active machine filtering remain synthetic and read-only in demo',async()=>{
 const page=await a.maintenanceApi.listPage({page:1,limit:1});
 assert.equal(page.page,1);assert.equal(page.limit,1);assert.equal(page.data.length,1);assert.ok(page.total>=page.data.length);
 const matched=await a.maintenanceApi.listPage({search:page.data[0].pmNumber,page:1,limit:50});
 assert.equal(matched.total,1);assert.equal(matched.data[0].id,page.data[0].id);
 const machines=await a.machineApi.list({activeOnly:true,page:1,limit:100});
 assert.ok(machines.data.every(machine=>machine.isActive));
 await assert.rejects(a.maintenanceApi.create({machineId:machines.data[0].id,title:'demo blocked'}),e=>e.status===403);
 assert.equal(network,0);
});
test('P39 line audit observations are drafts only and demo screen exposes no write action',()=>{
 const fs=require('node:fs'),screen=fs.readFileSync('src/components/screens/LineAuditObservationScreen.tsx','utf8'),router=fs.readFileSync('src/components/ScreenRouter.tsx','utf8');
 assert.ok(router.includes("'mfgq-020': LineAuditObservationScreen"));
 assert.ok(screen.includes('데모 보기 전용'));
 assert.ok(screen.includes('if (DESIGN_DEMO_MODE) return'));
 assert.ok(screen.includes('const write = !DESIGN_DEMO_MODE && can(\'quality:*\')'));
 assert.ok(screen.includes('if (!write || busy) return'));
 assert.ok(screen.includes('초안 수정 저장'));
 assert.ok(!screen.includes('name="result"')&&!screen.includes('판정 선택'),'screen has no official result control');
});
test('P40 resource operations demo route is explicitly read-only and does not imply approved capacity',()=>{
 const screen=fs.readFileSync('src/components/screens/ResourceOperationsScreen.tsx','utf8'),router=fs.readFileSync('src/components/ScreenRouter.tsx','utf8');
 assert.ok(router.includes("'mrm-042': ResourceOperationsScreen"));
 assert.ok(screen.includes('데모 읽기 전용 화면'));
 assert.ok(screen.includes('승인된 제약, 용량, 실제 배정 또는 계획 변경을 뜻하지 않습니다.'));
 assert.ok(screen.includes("if (!DESIGN_DEMO_MODE) void refresh()"));
 assert.ok(!screen.includes('planExceptionApi.addDraft')&&!screen.includes('planningMasterApi.createResource'));
});
test('demo mutation must reject before network',async()=>{
 await assert.rejects(a.operationApi.reportResult('op-demo',{goodQty:1,defectQty:0,submissionKey:'c2a5db8b-4765-4b14-8da0-5880b40e4873'}),e=>e.status===403);
 await assert.rejects(a.inspectionApi.create({}),e=>e.status===403);
 await assert.rejects(a.inventoryApi.createMovement({}),e=>e.status===403);
 await assert.rejects(a.documentApi.uploadFile('demo',new File(['x'],'x.txt')),e=>e.status===403);
 assert.equal(network,0);
});
test('P42 production result demo modal keeps writes disabled and persists pending retry identity in live UI',()=>{
 const screen=fs.readFileSync('src/components/screens/OperationScreen.tsx','utf8');
 assert.ok(screen.includes('disabled={busy || DESIGN_DEMO_MODE}'));
 assert.ok(screen.includes('ax-mes:pending-production-result:'));
 assert.ok(screen.includes('window.crypto.randomUUID()'));
 assert.ok(screen.includes('submissionKey: intent.submissionKey'));
});
test('partial shipment and KPI count match sample list',async()=>{
 const r=await a.shipmentApi.list();
 const s=await a.shipmentApi.summary();
 assert.equal(r.total,s.total);
 const partial=r.data.find(x=>x.shipmentId==='SH-003');
 assert.equal(partial.plannedQty-partial.shippedQty,40);
 assert.equal((await a.shipmentApi.byItem()).find(x=>x.itemCode==='PA-3000').achieveRate,60);
});
test('guide IDs and all linked screens are registered',()=>{
 const {PLAYBOOKS,guideMenu}=require('../src/lib/guides/playbooks.ts');
 const router=fs.readFileSync('src/components/ScreenRouter.tsx','utf8');
 assert.equal(PLAYBOOKS.length,10);
 assert.equal(new Set(PLAYBOOKS.map(p=>p.id)).size,10);
 for(const p of PLAYBOOKS){
  for(const key of ['role','preconditions','exception','decision','completion','evidence','demoNote','limits'])assert.ok(p[key]?.trim(),p.id+': '+key);
  assert.ok(p.steps.length>=2,p.id+' needs a workflow');
  for(const s of p.steps){assert.ok(guideMenu(s.screen),s.screen);assert.ok(router.includes("'"+s.screen+"':"),s.screen)}
 }
});
test('live mode uses the original API path and never sample fallback',async()=>{
 delete require.cache[require.resolve('../src/lib/api-client.ts')];
 process.env.NEXT_PUBLIC_DEMO_MODE='false';
 const live=require('../src/lib/api-client.ts');
 const calls=[];global.fetch=async(url,init)=>{calls.push([url,init.method]);return new Response(JSON.stringify({data:[],total:0,page:1,limit:20}),{status:200})};
 await assert.rejects(live.inspectionApi.list({result:'FAIL'}),e=>e.status===401);
 assert.equal(calls.length,0);
 live.setAuthToken('synthetic-contract-token');
 await live.inspectionApi.list({result:'FAIL'});
 await live.inventoryApi.createMovement({qty:1});
 assert.deepEqual(calls,[['https://invalid.test/api/inspections?result=FAIL','GET'],['https://invalid.test/api/inventory/movements','POST']]);
});
test('live 401 invalidates bearer and never retries a write or upload',async()=>{
 const live=require('../src/lib/api-client.ts');
 let calls=0;global.fetch=async()=>{calls++;return new Response(JSON.stringify({message:'expired'}),{status:401})};
 live.setAuthToken('synthetic-expired-token');
 await assert.rejects(live.inventoryApi.createMovement({qty:1}),e=>e.status===401);
 assert.equal(live.getAuthToken(),null);
 assert.equal(calls,1);
 await assert.rejects(live.inventoryApi.createMovement({qty:1}),e=>e.status===401);
 assert.equal(calls,1);
 live.setAuthToken('synthetic-upload-token');
 await assert.rejects(live.documentApi.uploadFile('synthetic-doc',new File(['x'],'x.txt')),e=>e.status===401);
 assert.equal(live.getAuthToken(),null);assert.equal(calls,2);
});
test('demo item master uses the same manufacturing enums as the Prisma API',async()=>{
 const semi=await a.itemApi.list({itemType:'SEMI_PRODUCT'});
 const raw=await a.itemApi.list({itemType:'RAW_MATERIAL'});
 const part=await a.itemApi.list({itemType:'COMPONENT'});
 assert.deepEqual(semi.data.map(i=>i.itemCode),['PA-4000']);
 assert.deepEqual(raw.data.map(i=>i.itemCode),['MT-1001']);
 assert.deepEqual(part.data.map(i=>i.itemCode),['MT-2001']);
 const componentPlan=await a.workOrderApi.list({planScope:'components'});
 assert.ok(componentPlan.data.length>0);
 assert.ok(componentPlan.data.every(i=>['COMPONENT','SEMI_PRODUCT'].includes(i.item.itemType)));
 assert.equal(network,0);
});
