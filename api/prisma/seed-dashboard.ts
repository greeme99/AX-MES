/**
 * seed-dashboard.ts — 포털 메인(SCR-000) 대시보드용 표준 테스트 데이터 적재
 * 실행: cd api && npm run db:seed-dashboard
 *
 * 기준 (docs/orchestrator/MASTER_DATA_STANDARD.md)
 * - 품목·BOM(MDM), 작업자(HRP), 불량코드(QMS)는 소비 Projection이므로 읽기만 한다. 생성·삭제하지 않는다.
 * - 공정(작업장)·설비는 MES가 SSOT다. 코드는 Golden Master(e2e-sample-master.json)의 WC-xx·MC-xx 코드를 따른다.
 * - WO/LOT 번호는 work-order.service와 같은 규칙(WO-YYYYMMDD-NNNN, LOT-YYYYMMDD-NNNN, 로컬 영업일)으로 채번한다.
 * - 트랜잭션 데이터는 오늘(new Date()) 기준으로 만든다. 재실행하면 이전 시드분만 지우고 다시 만든다(멱등).
 *
 * seed-sample.ts는 Item/Operator까지 지우고 CSV 품목으로 재생성하므로 MDM SSOT와 맞지 않는다. 대시보드는 이 스크립트를 쓴다.
 */
import { PrismaClient, WorkOrderStatus, OperationStatus, MachineStatusType, Prisma } from '@prisma/client'
import * as fs from 'fs'
import * as path from 'path'

const prisma = new PrismaClient()

const SEED_TAG = 'SEED:DASHBOARD'
const LOG_TAG  = '[seed-dashboard]'

const GOLDEN_MASTER_FILE =
  process.env.GOLDEN_MASTER_FILE ??
  path.resolve(__dirname, '../../../AX-Platform/platform/infra/seeds/e2e-golden-master/e2e-sample-master.json')

interface GmWorkCenter { code: string; name: string; machineCode: string }

// Golden Master v2.0 workCenters. 파일이 없을 때만 쓰는 동일 값.
const FALLBACK_WORK_CENTERS: GmWorkCenter[] = [
  { code: 'WC-SMT-01',  name: 'SMT 1라인',           machineCode: 'MC-SMT-01' },
  { code: 'WC-ASSY-01', name: '조립 1라인',          machineCode: 'MC-ASSY-01' },
  { code: 'WC-TEST-01', name: '기능검사·에이징 라인', machineCode: 'MC-TEST-01' },
  { code: 'WC-PACK-01', name: '최종포장 라인',        machineCode: 'MC-PACK-01' },
]

// 라우팅 공정: 작업장 코드 → 공정 정의 (표준공수 분/EA)
const STEP_DEFS: Record<string, { operationCode: string; operationName: string; stdMin: number; setupMin: number; isInspection: boolean }> = {
  'WC-SMT-01':  { operationCode: 'SMT',  operationName: 'SMT 실장',       stdMin: 0.8, setupMin: 30, isInspection: false },
  'WC-ASSY-01': { operationCode: 'ASSY', operationName: '조립',           stdMin: 1.5, setupMin: 15, isInspection: false },
  'WC-TEST-01': { operationCode: 'TEST', operationName: '기능검사·에이징', stdMin: 1.0, setupMin: 10, isInspection: true },
  'WC-PACK-01': { operationCode: 'PACK', operationName: '최종포장',       stdMin: 0.4, setupMin: 5,  isInspection: false },
}

const PRODUCT_CODES = ['PRD-E2E-001', 'PRD-E2E-002', 'PRD-E2E-003', 'PRD-E2E-004']

// ── 시간 헬퍼 (로컬 영업일 기준, 미래 시각은 now로 클램프) ──────────
const now = new Date()
const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0)
const at = (hour: number, dayOffset = 0): Date => {
  const d = new Date(todayStart.getTime() + dayOffset * 86_400_000 + hour * 3_600_000)
  return dayOffset === 0 && d > now ? new Date(now.getTime() - 60_000) : d
}
const plan = (hour: number, dayOffset = 0): Date =>
  new Date(todayStart.getTime() + dayOffset * 86_400_000 + hour * 3_600_000)

function ymd(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
}

function loadWorkCenters(): GmWorkCenter[] {
  if (!fs.existsSync(GOLDEN_MASTER_FILE)) {
    console.warn(`⚠  Golden Master 파일 없음, 내장 표준값 사용: ${GOLDEN_MASTER_FILE}`)
    return FALLBACK_WORK_CENTERS
  }
  const gm = JSON.parse(fs.readFileSync(GOLDEN_MASTER_FILE, 'utf-8'))
  if (gm.companyCode !== 'AX') throw new Error(`Golden Master companyCode가 AX가 아님: ${gm.companyCode}`)
  return (gm.workCenters as GmWorkCenter[]).filter(wc => STEP_DEFS[wc.code])
}

// ── WO 시나리오 ────────────────────────────────────────────────
// opsDone: 완료된 공정 수, opRunning: 진행 중 공정 여부 (다음 순번)
interface WoScenario {
  product: string; qty: number; status: WorkOrderStatus
  planStart: Date; planEnd: Date; actStart?: Date; actEnd?: Date
  opsDone: number; opRunning: boolean; defectPct: number; priority: number
}

function scenarios(): WoScenario[] {
  const done = (product: string, qty: number, s: number, e: number, defectPct: number, status: WorkOrderStatus = WorkOrderStatus.COMPLETED): WoScenario =>
    ({ product, qty, status, planStart: plan(s), planEnd: plan(e), actStart: at(s + 0.1), actEnd: at(e - 0.2), opsDone: 4, opRunning: false, defectPct, priority: 5 })
  return [
    done('PRD-E2E-001', 200, 8, 11, 0.010, WorkOrderStatus.CLOSED),
    done('PRD-E2E-002', 120, 8, 12, 0.017),
    done('PRD-E2E-003', 150, 9, 13, 0.020),
    done('PRD-E2E-004', 300, 10, 14, 0.008),
    done('PRD-E2E-001', 180, 13, 16, 0.011),
    done('PRD-E2E-003', 100, 14, 17, 0.030),
    done('PRD-E2E-004', 240, 15, 19, 0.013),
    // 진행 중: 조립 공정 진행
    { product: 'PRD-E2E-002', qty: 160, status: WorkOrderStatus.IN_PROGRESS, planStart: plan(17), planEnd: plan(23.5), actStart: at(17.2), opsDone: 1, opRunning: true, defectPct: 0.012, priority: 3 },
    // 진행 중 + 지연: 계획 종료 경과, 기능검사 진행 (검사 진행 중 KPI)
    { product: 'PRD-E2E-001', qty: 220, status: WorkOrderStatus.IN_PROGRESS, planStart: plan(16), planEnd: plan(21), actStart: at(16.3), opsDone: 2, opRunning: true, defectPct: 0.018, priority: 2 },
    // 현장 전달 대기
    { product: 'PRD-E2E-003', qty: 120, status: WorkOrderStatus.RELEASED, planStart: plan(23), planEnd: plan(30), opsDone: 0, opRunning: false, defectPct: 0, priority: 5 },
    // 익일 계획
    { product: 'PRD-E2E-004', qty: 280, status: WorkOrderStatus.PLANNED, planStart: plan(8, 1), planEnd: plan(13, 1), opsDone: 0, opRunning: false, defectPct: 0, priority: 5 },
    { product: 'PRD-E2E-002', qty: 150, status: WorkOrderStatus.PLANNED, planStart: plan(9, 1), planEnd: plan(15, 1), opsDone: 0, opRunning: false, defectPct: 0, priority: 6 },
  ]
}

async function cleanup(): Promise<void> {
  const wos = await prisma.workOrder.findMany({ where: { note: { startsWith: SEED_TAG } }, select: { id: true } })
  const woIds = wos.map(w => w.id)
  if (woIds.length > 0) {
    const opFilter = { operation: { workOrderId: { in: woIds } } }
    await prisma.inspection.deleteMany({ where: opFilter })
    await prisma.laborLog.deleteMany({ where: opFilter })
    await prisma.productionResult.deleteMany({ where: opFilter })
    await prisma.operation.deleteMany({ where: { workOrderId: { in: woIds } } })
    await prisma.workOrder.deleteMany({ where: { id: { in: woIds } } })
  }
  await prisma.machineStatusLog.deleteMany({ where: { reason: { startsWith: LOG_TAG } } })
  console.log(`✓  이전 시드 정리: WO ${woIds.length}건`)
}

async function main(): Promise<void> {
  // 1) 표준 품목 확인 (MDM Projection — 생성하지 않음)
  const items = await prisma.item.findMany({ where: { itemCode: { in: PRODUCT_CODES }, isActive: true } })
  const itemByCode = new Map(items.map(i => [i.itemCode, i]))
  const missing = PRODUCT_CODES.filter(c => !itemByCode.has(c))
  if (missing.length > 0) {
    throw new Error(`MDM 표준 품목 미수신: ${missing.join(', ')} — seed-golden-master.sh로 MDM 적재·배달 후 재실행`)
  }

  // 2) 작업자 (HRP Projection — 생산·품질 부서만 사용)
  const operators = await prisma.operator.findMany({
    where: { isActive: true, department: { in: ['PROD-01', 'QA-01'] } },
    orderBy: { employeeNo: 'asc' },
  })
  if (operators.length === 0) console.warn('⚠  HRP 생산·품질 작업자 미수신 — 작업자 없이 적재')

  // 3) 불량코드 (QMS Projection)
  const defectRows = await prisma.$queryRaw<{ defect_code: string }[]>`
    SELECT defect_code FROM mes_defect_code_refs WHERE status = 'ACTIVE' AND company_code = 'AX' ORDER BY defect_code`
    .catch(() => [] as { defect_code: string }[])
  const defectCodes = defectRows.map(r => r.defect_code)

  await cleanup()

  // 4) 작업장·설비 (MES SSOT, Golden Master 코드)
  const wcByCode = new Map<string, { id: string; machineId: string }>()
  for (const gm of loadWorkCenters()) {
    const wc = await prisma.workCenter.upsert({
      where: { code: gm.code },
      update: { name: gm.name, isActive: true },
      create: { code: gm.code, name: gm.name, capacity: 1 },
    })
    const mc = await prisma.machine.upsert({
      where: { machineCode: gm.machineCode },
      update: { workCenterId: wc.id, isActive: true },
      create: { machineCode: gm.machineCode, name: `${gm.name} 설비`, workCenterId: wc.id },
    })
    wcByCode.set(gm.code, { id: wc.id, machineId: mc.id })
  }
  const lineOrder = Object.keys(STEP_DEFS).filter(c => wcByCode.has(c))
  console.log(`✓  작업장·설비 ${lineOrder.length}개 (${lineOrder.join(', ')})`)

  // 5) 라우팅 v1 (없을 때만 생성 — 기존 라우팅은 보존)
  const routingByItem = new Map<string, { id: string; stepIds: string[] }>()
  for (const code of PRODUCT_CODES) {
    const item = itemByCode.get(code)!
    let routing = await prisma.routing.findUnique({
      where: { itemId_version: { itemId: item.id, version: '1' } },
      include: { steps: { orderBy: { sequence: 'asc' } } },
    })
    if (!routing) {
      routing = await prisma.routing.create({
        data: {
          itemId: item.id, version: '1', note: SEED_TAG,
          steps: {
            create: lineOrder.map((wcCode, i) => ({
              sequence: (i + 1) * 10,
              operationCode: STEP_DEFS[wcCode].operationCode,
              operationName: STEP_DEFS[wcCode].operationName,
              workCenterId: wcByCode.get(wcCode)!.id,
              standardTimeMin: STEP_DEFS[wcCode].stdMin,
              setupTimeMin: STEP_DEFS[wcCode].setupMin,
              isInspection: STEP_DEFS[wcCode].isInspection,
            })),
          },
        },
        include: { steps: { orderBy: { sequence: 'asc' } } },
      })
    }
    routingByItem.set(code, { id: routing.id, stepIds: routing.steps.map(s => s.id) })
  }
  const routingSteps = await prisma.routingStep.findMany({ where: { routingId: { in: [...routingByItem.values()].map(r => r.id) } } })
  const stepById = new Map(routingSteps.map(s => [s.id, s]))
  const machineByWcId = new Map([...wcByCode.values()].map(v => [v.id, v.machineId]))
  console.log(`✓  라우팅 ${routingByItem.size}건`)

  // 6) 작업지시·공정·실적·검사·공수 (오늘 기준)
  const prefix = ymd(now)
  const maxWo = await prisma.workOrder.findFirst({
    where: { woNumber: { startsWith: `WO-${prefix}-` } },
    orderBy: { woNumber: 'desc' }, select: { woNumber: true },
  })
  let seq = maxWo ? Number.parseInt(maxWo.woNumber.slice(-4), 10) + 1 : 1
  let resultCount = 0

  for (const [idx, sc] of scenarios().entries()) {
    const item = itemByCode.get(sc.product)!
    const routing = routingByItem.get(sc.product)!
    const woNumber = `WO-${prefix}-${String(seq++).padStart(4, '0')}`
    const steps = routing.stepIds.map(id => stepById.get(id)!).sort((a, b) => a.sequence - b.sequence)

    // 완료 수량 = 최종 공정 양품
    const defect = Math.round(sc.qty * sc.defectPct)
    const finished = sc.opsDone >= steps.length
    const wo = await prisma.workOrder.create({
      data: {
        woNumber, itemId: item.id, routingId: routing.id, status: sc.status,
        plannedQty: sc.qty, completedQty: finished ? sc.qty - defect : 0, defectQty: finished ? defect : 0,
        plannedStart: sc.planStart, plannedEnd: sc.planEnd,
        actualStart: sc.actStart ?? null, actualEnd: finished ? sc.actEnd ?? null : null,
        lotNo: `LOT-${woNumber.slice(3)}`, priority: sc.priority,
        note: `${SEED_TAG} 포털 메인 대시보드 표준 테스트 데이터`,
      },
    })

    const startMs = sc.actStart?.getTime() ?? 0
    const endMs   = finished ? sc.actEnd!.getTime() : now.getTime()
    const span    = Math.max(endMs - startMs, 60_000) / Math.max(steps.length, 1)

    for (const [i, step] of steps.entries()) {
      const isDone    = i < sc.opsDone
      const isRunning = sc.opRunning && i === sc.opsDone
      const status = isDone ? OperationStatus.COMPLETED : isRunning ? OperationStatus.IN_PROGRESS : OperationStatus.WAITING
      const opStart = sc.actStart ? new Date(startMs + span * i) : null
      const opEnd   = isDone && opStart ? new Date(startMs + span * (i + 1)) : null
      // 진행 중 공정은 계획의 절반 정도 수행
      const doneQty = isDone ? sc.qty : isRunning ? Math.floor(sc.qty / 2) : 0
      const opDefect = doneQty > 0 && i === 0 ? Math.round(doneQty * sc.defectPct) : 0
      const machineId = machineByWcId.get(step.workCenterId) ?? null

      const op = await prisma.operation.create({
        data: {
          workOrderId: wo.id, routingStepId: step.id, workCenterId: step.workCenterId, machineId,
          sequence: step.sequence, status, plannedQty: sc.qty,
          actualQty: doneQty, defectQty: opDefect,
          startedAt: status === OperationStatus.WAITING ? null : opStart,
          completedAt: opEnd,
        },
      })
      if (status === OperationStatus.WAITING || !opStart) continue

      const operator = operators.length > 0 ? operators[(idx + i) % operators.length] : null
      const reportedAt = opEnd ?? new Date(Math.min(opStart.getTime() + span / 2, now.getTime() - 60_000))
      await prisma.productionResult.create({
        data: {
          operationId: op.id, reportedAt,
          goodQty: new Prisma.Decimal(doneQty - opDefect), defectQty: opDefect,
          defectCode: opDefect > 0 && defectCodes.length > 0 ? defectCodes[idx % defectCodes.length] : null,
          operatorId: operator?.id ?? null, note: SEED_TAG,
        },
      })
      resultCount++
      if (operator) {
        await prisma.laborLog.create({
          data: { operationId: op.id, operatorId: operator.id, startedAt: opStart, endedAt: opEnd, note: SEED_TAG },
        })
      }
      if (step.isInspection && isDone) {
        await prisma.inspection.create({
          data: {
            operationId: op.id, inspectionType: 'FINAL', inspectedAt: opEnd!,
            inspectedQty: doneQty, passQty: doneQty - opDefect, failQty: opDefect,
            result: 'PASS', inspectorId: operator?.id ?? null, note: SEED_TAG,
          },
        })
      }
    }
  }
  console.log(`✓  작업지시 ${seq - 1 - (maxWo ? Number.parseInt(maxWo.woNumber.slice(-4), 10) : 0)}건, 실적 ${resultCount}건`)

  // 7) 설비 상태: 오전 가동 이력 + 현재 상태 (열린 비시드 로그는 now로 종료)
  const currentStatus: Record<string, { status: MachineStatusType; reason: string }> = {
    'WC-SMT-01':  { status: MachineStatusType.RUNNING, reason: '생산 가동' },
    'WC-ASSY-01': { status: MachineStatusType.RUNNING, reason: '생산 가동' },
    'WC-TEST-01': { status: MachineStatusType.RUNNING, reason: '기능검사·에이징' },
    'WC-PACK-01': { status: MachineStatusType.PM,      reason: '정기 예방보전(주간)' },
  }
  for (const wcCode of lineOrder) {
    const { machineId } = wcByCode.get(wcCode)!
    await prisma.machineStatusLog.updateMany({ where: { machineId, endedAt: null }, data: { endedAt: now } })
    const cur = currentStatus[wcCode]
    const switchAt = at(21)
    await prisma.machineStatusLog.create({
      data: { machineId, status: MachineStatusType.RUNNING, startedAt: at(8), endedAt: switchAt, reason: `${LOG_TAG} 생산 가동` },
    })
    await prisma.machineStatusLog.create({
      data: { machineId, status: cur.status, startedAt: switchAt, endedAt: null, reason: `${LOG_TAG} ${cur.reason}` },
    })
  }
  console.log('✓  설비 상태 이력')
  console.log('🎉 대시보드 시드 완료')
}

main()
  .catch(e => { console.error('❌', e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
