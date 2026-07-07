// ─────────────────────────────────────────────
// MES Portal – Prisma Seed  v2.0  (고도화)
// 실제 KPI·WO·Operation 시나리오 완비
// 실행: npm run db:seed
// ─────────────────────────────────────────────
import {
  PrismaClient,
  ItemType,
  MachineStatusType,
  WorkOrderStatus,
  OperationStatus,
} from '@prisma/client'

const prisma = new PrismaClient()

// ── 날짜 헬퍼 (KPI 집계가 오늘 기준이므로 실제 오늘 날짜 사용) ─
const TODAY = new Date()
const YYYY = TODAY.getFullYear()
const MM   = String(TODAY.getMonth() + 1).padStart(2, '0')
const DD   = String(TODAY.getDate()).padStart(2, '0')
const BASE = `${YYYY}-${MM}-${DD}`

const d = (h: number, m = 0, s = 0) =>
  new Date(`${BASE}T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`)

const WO_DATE = `${YYYY}${MM}${DD}`

// ─────────────────────────────────────────────
async function main() {
  console.log(`🌱  Seeding MES Portal v2.0 … (기준일: ${BASE})`)

  // ════════════════════════════════════════════
  // 1. WorkCenter (작업장) × 4
  // ════════════════════════════════════════════
  const wc1 = await prisma.workCenter.upsert({
    where: { code: 'WC-SMT' },
    update: { name: 'SMT 라인', capacity: 2 },
    create: { code: 'WC-SMT', name: 'SMT 라인', capacity: 2 },
  })
  const wc2 = await prisma.workCenter.upsert({
    where: { code: 'WC-ASSY' },
    update: { name: '조립 라인', capacity: 4 },
    create: { code: 'WC-ASSY', name: '조립 라인', capacity: 4 },
  })
  const wc3 = await prisma.workCenter.upsert({
    where: { code: 'WC-TEST' },
    update: { name: '검사 라인', capacity: 2 },
    create: { code: 'WC-TEST', name: '검사 라인', capacity: 2 },
  })
  const wc4 = await prisma.workCenter.upsert({
    where: { code: 'WC-PACK' },
    update: { name: '포장 라인', capacity: 2 },
    create: { code: 'WC-PACK', name: '포장 라인', capacity: 2 },
  })
  console.log('  ✓ WorkCenter ×4')

  // ════════════════════════════════════════════
  // 2. Machine (설비) × 6
  // ════════════════════════════════════════════
  const m1 = await prisma.machine.upsert({
    where: { machineCode: 'M-SMT-01' },
    update: {},
    create: {
      machineCode: 'M-SMT-01', name: 'SMT 기계 #1',
      workCenterId: wc1.id, model: 'FUJI NXT-III',
      manufacturer: 'FUJI', installDate: new Date('2022-03-01'),
    },
  })
  const m2 = await prisma.machine.upsert({
    where: { machineCode: 'M-SMT-02' },
    update: {},
    create: {
      machineCode: 'M-SMT-02', name: 'SMT 기계 #2',
      workCenterId: wc1.id, model: 'FUJI NXT-III',
      manufacturer: 'FUJI', installDate: new Date('2022-03-01'),
    },
  })
  const m3 = await prisma.machine.upsert({
    where: { machineCode: 'M-ASSY-01' },
    update: {},
    create: {
      machineCode: 'M-ASSY-01', name: '조립 설비 #1',
      workCenterId: wc2.id, model: 'EPSON SCARA-G6',
      manufacturer: 'EPSON',
    },
  })
  const m4 = await prisma.machine.upsert({
    where: { machineCode: 'M-ASSY-02' },
    update: {},
    create: {
      machineCode: 'M-ASSY-02', name: '조립 설비 #2',
      workCenterId: wc2.id, model: 'EPSON SCARA-G6',
      manufacturer: 'EPSON',
    },
  })
  const m5 = await prisma.machine.upsert({
    where: { machineCode: 'M-TEST-01' },
    update: {},
    create: {
      machineCode: 'M-TEST-01', name: 'ICT 검사기 #1',
      workCenterId: wc3.id, model: 'Genrad-9100',
      manufacturer: 'Genrad',
    },
  })
  const m6 = await prisma.machine.upsert({
    where: { machineCode: 'M-PACK-01' },
    update: {},
    create: {
      machineCode: 'M-PACK-01', name: '포장기 #1',
      workCenterId: wc4.id, model: 'SATO-CL4NX',
      manufacturer: 'SATO',
    },
  })
  console.log('  ✓ Machine ×6')

  // ── MachineStatusLog: 현재 상태 (endedAt=null 이 KPI 기준) ─
  // 기존 open 로그 닫기
  await prisma.machineStatusLog.updateMany({
    where: { endedAt: null },
    data:  { endedAt: d(6, 59) },
  })
  // 오늘 이력
  //  M-SMT-01  RUNNING (정상 가동)
  //  M-SMT-02  DOWN    (07:30 고장 발생)
  //  M-ASSY-01 RUNNING (07:30 SETUP 후 가동)
  //  M-ASSY-02 RUNNING (정상)
  //  M-TEST-01 IDLE    (대기)
  //  M-PACK-01 PM      (예방보전)
  await prisma.machineStatusLog.createMany({
    data: [
      { machineId: m1.id, status: MachineStatusType.RUNNING, startedAt: d(7,  0) },
      { machineId: m2.id, status: MachineStatusType.RUNNING, startedAt: d(7,  0), endedAt: d(7, 30) },
      { machineId: m2.id, status: MachineStatusType.DOWN,    startedAt: d(7, 30) },
      { machineId: m3.id, status: MachineStatusType.SETUP,   startedAt: d(7,  0), endedAt: d(7, 30) },
      { machineId: m3.id, status: MachineStatusType.RUNNING, startedAt: d(7, 30) },
      { machineId: m4.id, status: MachineStatusType.RUNNING, startedAt: d(7,  0) },
      { machineId: m5.id, status: MachineStatusType.IDLE,    startedAt: d(7,  0) },
      { machineId: m6.id, status: MachineStatusType.PM,      startedAt: d(6,  0) },
    ],
    skipDuplicates: true,
  })
  console.log('  ✓ MachineStatusLog (이력 + 현재상태)')

  // ════════════════════════════════════════════
  // 3. Operator (작업자) × 5
  // ════════════════════════════════════════════
  const op1 = await prisma.operator.upsert({
    where: { employeeNo: 'EMP-001' },
    update: {},
    create: { employeeNo: 'EMP-001', name: '김현장', department: 'SMT팀',  skills: ['SMT', 'SOLDERING'] },
  })
  const op2 = await prisma.operator.upsert({
    where: { employeeNo: 'EMP-002' },
    update: {},
    create: { employeeNo: 'EMP-002', name: '이조립', department: '조립팀', skills: ['ASSY', 'INSPECTION'] },
  })
  const op3 = await prisma.operator.upsert({
    where: { employeeNo: 'EMP-003' },
    update: {},
    create: { employeeNo: 'EMP-003', name: '박품질', department: '품질팀', skills: ['INSPECTION', 'AOI'] },
  })
  const op4 = await prisma.operator.upsert({
    where: { employeeNo: 'EMP-004' },
    update: {},
    create: { employeeNo: 'EMP-004', name: '최설비', department: 'SMT팀',  skills: ['SMT', 'MAINTENANCE'] },
  })
  const op5 = await prisma.operator.upsert({
    where: { employeeNo: 'EMP-005' },
    update: {},
    create: { employeeNo: 'EMP-005', name: '정포장', department: '포장팀', skills: ['PACKING', 'LABELING'] },
  })
  console.log('  ✓ Operator ×5')

  // ════════════════════════════════════════════
  // 4. Item (품목) × 7
  // ════════════════════════════════════════════
  const fg1 = await prisma.item.upsert({
    where: { itemCode: 'FG-A001' },
    update: {},
    create: { itemCode: 'FG-A001', name: '전자모듈 A형', nameEn: 'Electronic Module Type-A', itemType: ItemType.PRODUCT,      unit: 'EA' },
  })
  const fg2 = await prisma.item.upsert({
    where: { itemCode: 'FG-A002' },
    update: {},
    create: { itemCode: 'FG-A002', name: '전자모듈 B형', nameEn: 'Electronic Module Type-B', itemType: ItemType.PRODUCT,      unit: 'EA' },
  })
  const semi1 = await prisma.item.upsert({
    where: { itemCode: 'SEMI-B001' },
    update: {},
    create: { itemCode: 'SEMI-B001', name: 'PCB 조립체 A', nameEn: 'PCB Assembly A', itemType: ItemType.SEMI_PRODUCT, unit: 'EA' },
  })
  const semi2 = await prisma.item.upsert({
    where: { itemCode: 'SEMI-B002' },
    update: {},
    create: { itemCode: 'SEMI-B002', name: 'PCB 조립체 B', nameEn: 'PCB Assembly B', itemType: ItemType.SEMI_PRODUCT, unit: 'EA' },
  })
  const mat1 = await prisma.item.upsert({
    where: { itemCode: 'RM-C001' },
    update: {},
    create: { itemCode: 'RM-C001', name: 'PCB 기판 (100×80)', nameEn: 'PCB Board 100x80', itemType: ItemType.RAW_MATERIAL, unit: 'EA' },
  })
  const mat2 = await prisma.item.upsert({
    where: { itemCode: 'RM-C002' },
    update: {},
    create: { itemCode: 'RM-C002', name: 'IC 칩 (MCU-32)',     nameEn: 'IC Chip MCU-32',   itemType: ItemType.COMPONENT,    unit: 'EA' },
  })
  const mat3 = await prisma.item.upsert({
    where: { itemCode: 'RM-C003' },
    update: {},
    create: { itemCode: 'RM-C003', name: '커넥터 5P',           nameEn: 'Connector 5P',      itemType: ItemType.COMPONENT,    unit: 'EA' },
  })
  console.log('  ✓ Item ×7')

  // ════════════════════════════════════════════
  // 5. BOM × 3
  // ════════════════════════════════════════════
  await prisma.bom.upsert({
    where: { parentItemId_version: { parentItemId: fg1.id, version: '1' } },
    update: {},
    create: {
      parentItemId: fg1.id, version: '1',
      lines: { create: [
        { sequence: 10, componentItemId: semi1.id, quantity: 1 },
        { sequence: 20, componentItemId: mat3.id,  quantity: 2 },
      ]},
    },
  })
  await prisma.bom.upsert({
    where: { parentItemId_version: { parentItemId: fg2.id, version: '1' } },
    update: {},
    create: {
      parentItemId: fg2.id, version: '1',
      lines: { create: [
        { sequence: 10, componentItemId: semi2.id, quantity: 1 },
        { sequence: 20, componentItemId: mat3.id,  quantity: 3 },
      ]},
    },
  })
  await prisma.bom.upsert({
    where: { parentItemId_version: { parentItemId: semi1.id, version: '1' } },
    update: {},
    create: {
      parentItemId: semi1.id, version: '1',
      lines: { create: [
        { sequence: 10, componentItemId: mat1.id, quantity: 1 },
        { sequence: 20, componentItemId: mat2.id, quantity: 4 },
      ]},
    },
  })
  console.log('  ✓ BOM ×3')

  // ════════════════════════════════════════════
  // 6. Routing × 2
  // ════════════════════════════════════════════
  // FG-A001 → 4단계: SMT → ASSY → ICT → PACK
  const routing1 = await prisma.routing.upsert({
    where: { itemId_version: { itemId: fg1.id, version: '1' } },
    update: {},
    create: {
      itemId: fg1.id, version: '1',
      steps: { create: [
        { sequence: 10, operationCode: 'SMT',  operationName: 'SMT 실장',     workCenterId: wc1.id, standardTimeMin: 3.5 },
        { sequence: 20, operationCode: 'ASSY', operationName: '조립',          workCenterId: wc2.id, standardTimeMin: 5.0 },
        { sequence: 30, operationCode: 'ICT',  operationName: 'ICT 기능검사', workCenterId: wc3.id, standardTimeMin: 2.0, isInspection: true },
        { sequence: 40, operationCode: 'PACK', operationName: '포장',          workCenterId: wc4.id, standardTimeMin: 1.0 },
      ]},
    },
  })
  // FG-A002 → 3단계: ASSY → ICT → PACK
  const routing2 = await prisma.routing.upsert({
    where: { itemId_version: { itemId: fg2.id, version: '1' } },
    update: {},
    create: {
      itemId: fg2.id, version: '1',
      steps: { create: [
        { sequence: 10, operationCode: 'ASSY', operationName: '조립',          workCenterId: wc2.id, standardTimeMin: 6.0 },
        { sequence: 20, operationCode: 'ICT',  operationName: 'ICT 기능검사', workCenterId: wc3.id, standardTimeMin: 2.5, isInspection: true },
        { sequence: 30, operationCode: 'PACK', operationName: '포장',          workCenterId: wc4.id, standardTimeMin: 1.0 },
      ]},
    },
  })
  console.log('  ✓ Routing ×2')

  // RoutingStep ID 조회
  const r1steps = await prisma.routingStep.findMany({
    where: { routingId: routing1.id }, orderBy: { sequence: 'asc' },
  })
  const r2steps = await prisma.routingStep.findMany({
    where: { routingId: routing2.id }, orderBy: { sequence: 'asc' },
  })
  // r1steps: [0]=SMT, [1]=ASSY, [2]=ICT, [3]=PACK
  // r2steps: [0]=ASSY, [1]=ICT, [2]=PACK

  // ════════════════════════════════════════════
  // 7. WorkOrder × 6 + Operation + 실적
  // ════════════════════════════════════════════
  console.log('  → WorkOrder 시나리오 시드 중…')

  // ──────────────────────────────────────────
  // WO-01: COMPLETED – 오전 완료 (100 EA)
  // ──────────────────────────────────────────
  const wo1 = await prisma.workOrder.upsert({
    where: { woNumber: `WO-${WO_DATE}-0001` },
    update: {},
    create: {
      woNumber:     `WO-${WO_DATE}-0001`,
      itemId:       fg1.id,
      routingId:    routing1.id,
      plannedQty:   100,
      completedQty: 97,
      defectQty:    3,
      plannedStart: d(7,  0),
      plannedEnd:   d(10, 0),
      actualStart:  d(7,  5),
      actualEnd:    d(9, 45),
      lotNo:        `LOT-${WO_DATE}-0001`,
      status:       WorkOrderStatus.COMPLETED,
    },
  })
  const wo1_smt  = await _upsertOp(wo1.id, r1steps[0].id,  10, wc1.id, m1.id,  OperationStatus.COMPLETED,   100, 99,  1,  d(7, 5), d(7, 55))
  const wo1_assy = await _upsertOp(wo1.id, r1steps[1].id,  20, wc2.id, m3.id,  OperationStatus.COMPLETED,   100, 98,  1,  d(8, 0), d(8, 55))
  const wo1_ict  = await _upsertOp(wo1.id, r1steps[2].id,  30, wc3.id, m5.id,  OperationStatus.COMPLETED,   100, 97,  1,  d(9, 0), d(9, 30))
  const wo1_pack = await _upsertOp(wo1.id, r1steps[3].id,  40, wc4.id, m6.id,  OperationStatus.COMPLETED,   100, 97,  0,  d(9,35), d(9, 45))

  await _safeResult(wo1_smt.id,  99,  1, 'DEF-SOLDER', op1.id, d(7, 55))
  await _safeResult(wo1_assy.id, 98,  1, 'DEF-ALIGN',  op2.id, d(8, 55))
  await _safeResult(wo1_ict.id,  97,  1, 'DEF-FUNC',   op3.id, d(9, 30))
  await _safeResult(wo1_pack.id, 97,  0, null,          op5.id, d(9, 45))

  await _safeLabor(wo1_smt.id,  op1.id, d(7, 5),  d(7, 55))
  await _safeLabor(wo1_assy.id, op2.id, d(8, 0),  d(8, 55))
  await _safeLabor(wo1_ict.id,  op3.id, d(9, 0),  d(9, 30))
  await _safeLabor(wo1_pack.id, op5.id, d(9, 35), d(9, 45))

  // ──────────────────────────────────────────
  // WO-02: IN_PROGRESS – SMT 완료, ASSY 진행 중 (200 EA)
  // ──────────────────────────────────────────
  const wo2 = await prisma.workOrder.upsert({
    where: { woNumber: `WO-${WO_DATE}-0002` },
    update: {},
    create: {
      woNumber:     `WO-${WO_DATE}-0002`,
      itemId:       fg1.id,
      routingId:    routing1.id,
      plannedQty:   200,
      completedQty: 0,
      defectQty:    0,
      plannedStart: d(8,  0),
      plannedEnd:   d(16, 0),
      actualStart:  d(8, 10),
      lotNo:        `LOT-${WO_DATE}-0002`,
      status:       WorkOrderStatus.IN_PROGRESS,
    },
  })
  const wo2_smt  = await _upsertOp(wo2.id, r1steps[0].id, 10, wc1.id, m1.id, OperationStatus.COMPLETED,   200, 196, 4, d(8,10), d(9,30))
  const wo2_assy = await _upsertOp(wo2.id, r1steps[1].id, 20, wc2.id, m3.id, OperationStatus.IN_PROGRESS, 200, 120, 2, d(9,35))
  await            _upsertOp(wo2.id, r1steps[2].id, 30, wc3.id, m5.id, OperationStatus.WAITING,     200)
  await            _upsertOp(wo2.id, r1steps[3].id, 40, wc4.id, m6.id, OperationStatus.WAITING,     200)

  await _safeResult(wo2_smt.id,  196, 4, 'DEF-SOLDER', op4.id, d(9, 30))
  await _safeResult(wo2_assy.id, 120, 2, 'DEF-ALIGN',  op2.id, d(11, 0))

  await _safeLabor(wo2_smt.id,  op4.id, d(8, 10), d(9, 30))
  await _safeLabor(wo2_assy.id, op2.id, d(9, 35), null)       // 진행 중 (open)

  // ──────────────────────────────────────────
  // WO-03: IN_PROGRESS (지연) – FG-A002, plannedEnd 이미 지남
  // ──────────────────────────────────────────
  const wo3 = await prisma.workOrder.upsert({
    where: { woNumber: `WO-${WO_DATE}-0003` },
    update: {},
    create: {
      woNumber:     `WO-${WO_DATE}-0003`,
      itemId:       fg2.id,
      routingId:    routing2.id,
      plannedQty:   150,
      completedQty: 0,
      defectQty:    0,
      plannedStart: d(7,  0),
      plannedEnd:   d(10, 0),    // ← 이미 지남 → 지연 WO
      actualStart:  d(7, 30),
      lotNo:        `LOT-${WO_DATE}-0003`,
      status:       WorkOrderStatus.IN_PROGRESS,
    },
  })
  const wo3_assy = await _upsertOp(wo3.id, r2steps[0].id, 10, wc2.id, m4.id, OperationStatus.IN_PROGRESS, 150, 80, 5, d(7,30))
  await            _upsertOp(wo3.id, r2steps[1].id, 20, wc3.id, m5.id, OperationStatus.WAITING,     150)
  await            _upsertOp(wo3.id, r2steps[2].id, 30, wc4.id, m6.id, OperationStatus.WAITING,     150)

  await _safeResult(wo3_assy.id, 80, 5, 'DEF-ALIGN', op2.id, d(10, 30))
  await _safeLabor(wo3_assy.id, op2.id, d(7, 30), null)       // 진행 중 (open)

  // ──────────────────────────────────────────
  // WO-04: RELEASED – 대기 중 (오후 예정)
  // ──────────────────────────────────────────
  const wo4 = await prisma.workOrder.upsert({
    where: { woNumber: `WO-${WO_DATE}-0004` },
    update: {},
    create: {
      woNumber:     `WO-${WO_DATE}-0004`,
      itemId:       fg1.id,
      routingId:    routing1.id,
      plannedQty:   300,
      plannedStart: d(13, 0),
      plannedEnd:   d(19, 0),
      lotNo:        `LOT-${WO_DATE}-0004`,
      status:       WorkOrderStatus.RELEASED,
    },
  })
  for (const step of r1steps) {
    await _upsertOp(wo4.id, step.id, step.sequence, step.workCenterId, null, OperationStatus.WAITING, 300)
  }

  // ──────────────────────────────────────────
  // WO-05: PLANNED – 저녁 예정
  // ──────────────────────────────────────────
  await prisma.workOrder.upsert({
    where: { woNumber: `WO-${WO_DATE}-0005` },
    update: {},
    create: {
      woNumber:     `WO-${WO_DATE}-0005`,
      itemId:       fg2.id,
      routingId:    routing2.id,
      plannedQty:   250,
      plannedStart: d(16, 0),
      plannedEnd:   d(23, 59),
      lotNo:        `LOT-${WO_DATE}-0005`,
      status:       WorkOrderStatus.PLANNED,
    },
  })

  // ──────────────────────────────────────────
  // WO-06: CANCELLED
  // ──────────────────────────────────────────
  await prisma.workOrder.upsert({
    where: { woNumber: `WO-${WO_DATE}-0006` },
    update: {},
    create: {
      woNumber:     `WO-${WO_DATE}-0006`,
      itemId:       fg2.id,
      routingId:    routing2.id,
      plannedQty:   100,
      plannedStart: d(9, 0),
      plannedEnd:   d(14, 0),
      lotNo:        `LOT-${WO_DATE}-0006`,
      status:       WorkOrderStatus.CANCELLED,
      note:         '고객사 오더 취소 요청',
    },
  })

  console.log('  ✓ WorkOrder ×6 (COMPLETED, IN_PROGRESS×2(지연1), RELEASED, PLANNED, CANCELLED)')
  console.log('  ✓ Operation, ProductionResult, LaborLog 연계 완료')

  // ════════════════════════════════════════════
  // 완료 요약
  // ════════════════════════════════════════════
  const [wcCnt, mCnt, opCnt, itemCnt, rtCnt, woCnt, operCnt, prCnt, lbCnt, msCnt] = await Promise.all([
    prisma.workCenter.count(),
    prisma.machine.count(),
    prisma.operator.count(),
    prisma.item.count(),
    prisma.routing.count(),
    prisma.workOrder.count(),
    prisma.operation.count(),
    prisma.productionResult.count(),
    prisma.laborLog.count(),
    prisma.machineStatusLog.count(),
  ])

  console.log('\n✅  Seed v2.0 완료!')
  console.log(`   WorkCenter: ${wcCnt} | Machine: ${mCnt} | Operator: ${opCnt}`)
  console.log(`   Item: ${itemCnt} | Routing: ${rtCnt}`)
  console.log(`   WorkOrder: ${woCnt} | Operation: ${operCnt}`)
  console.log(`   ProductionResult: ${prCnt} | LaborLog: ${lbCnt} | MachineStatusLog: ${msCnt}`)
  console.log('')
  console.log('  📊 예상 KPI (오늘 기준):')
  console.log('     생산 달성률: ~20%  (WO 5건 중 1건 완료)')
  console.log('     공정 불량률: ~4.4% (총 불량 14 / 총 생산 317)')
  console.log('     설비 가동률: ~50%  (6대 중 3대 RUNNING, 1 DOWN, 1 PM, 1 IDLE)')
  console.log('     지연 WO: 1건 (WO-03, plannedEnd 초과)')
}

// ─────────────────────────────────────────────
// 헬퍼: Operation upsert (compound unique 없으므로 findFirst+create)
// ─────────────────────────────────────────────
async function _upsertOp(
  workOrderId:   string,
  routingStepId: string,
  sequence:      number,
  workCenterId:  string,
  machineId:     string | null,
  status:        OperationStatus,
  plannedQty:    number,
  actualQty  =   0,
  defectQty  =   0,
  startedAt?:    Date,
  completedAt?:  Date,
) {
  const existing = await prisma.operation.findFirst({
    where: { workOrderId, sequence },
  })
  if (existing) return existing
  return prisma.operation.create({
    data: {
      workOrderId,
      routingStepId,
      sequence,
      workCenterId,
      machineId:   machineId ?? null,
      status,
      plannedQty,
      actualQty,
      defectQty,
      startedAt:   startedAt   ?? null,
      completedAt: completedAt ?? null,
    },
  })
}

// 헬퍼: ProductionResult 중복 방지 create
async function _safeResult(
  operationId: string,
  goodQty:     number,
  defectQty:   number,
  defectCode:  string | null,
  operatorId:  string,
  reportedAt:  Date,
) {
  const exists = await prisma.productionResult.findFirst({
    where: { operationId, reportedAt },
  })
  if (exists) return exists
  return prisma.productionResult.create({
    data: { operationId, goodQty, defectQty, defectCode, operatorId, reportedAt },
  })
}

// 헬퍼: LaborLog 중복 방지 create
async function _safeLabor(
  operationId: string,
  operatorId:  string,
  startedAt:   Date,
  endedAt:     Date | null,
) {
  const exists = await prisma.laborLog.findFirst({
    where: { operationId, operatorId, startedAt },
  })
  if (exists) return exists
  return prisma.laborLog.create({
    data: { operationId, operatorId, startedAt, endedAt },
  })
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
