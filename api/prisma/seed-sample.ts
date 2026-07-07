/**
 * seed-sample.ts — 샘플 데이터셋 적재 스크립트
 * 실행: cd api && npx ts-node prisma/seed-sample.ts
 *
 * CSV 경로: ../sample_dataset/ (api/ 기준 상위 폴더)
 */
import { PrismaClient } from '@prisma/client'
import * as fs from 'fs'
import * as path from 'path'

const prisma = new PrismaClient()

// ─────────────────────────────────────────────────────────────
// CSV 파서 (quoted field 포함)
// ─────────────────────────────────────────────────────────────
const CSV_DIR =
  process.env.SAMPLE_DATA_DIR ??
  path.resolve(__dirname, '../../sample_dataset')

function parseLine(line: string): string[] {
  const result: string[] = []
  let cur = '', inQ = false
  for (const ch of line) {
    if (ch === '"') { inQ = !inQ }
    else if (ch === ',' && !inQ) { result.push(cur.trim()); cur = '' }
    else { cur += ch }
  }
  result.push(cur.trim())
  return result
}

function readCsv(filename: string): Record<string, string>[] {
  const fp = path.join(CSV_DIR, filename)
  if (!fs.existsSync(fp)) { console.warn(`⚠  파일 없음: ${filename}`); return [] }
  const raw = fs.readFileSync(fp, 'utf-8').replace(/\r/g, '')
  const lines = raw.split('\n').filter(l => l.trim())
  // BOM(﻿) 제거
  const headerLine = lines[0].replace(/^﻿/, '')
  const headers = parseLine(headerLine)
  return lines.slice(1).map(l => {
    const vals = parseLine(l)
    const rec: Record<string, string> = {}
    headers.forEach((h, i) => { rec[h.trim()] = (vals[i] ?? '').trim() })
    return rec
  }).filter(r => Object.values(r).some(v => v))
}

// 타입 변환 헬퍼
function n(s: string): number  { return parseFloat(s) || 0 }
function ni(s: string): number { return parseInt(s)   || 0 }

// ── 날짜 시프트 ───────────────────────────────────────────────
// KPI 집계는 오늘 기준(gte today)인데 CSV는 2026-06월 스냅샷 →
// 데이터셋 기준일(ANCHOR)을 오늘로 매핑해 전체 날짜를 동일 오프셋 이동.
// 비활성화: SEED_DATE_SHIFT=0 환경변수
const CSV_ANCHOR = '2026-06-22' // 데이터셋 스냅샷 기준일 (52_Inventory snapshot_date)
const DATE_OFFSET_MS = (() => {
  if (process.env.SEED_DATE_SHIFT === '0') return 0
  const today  = new Date(); today.setHours(0, 0, 0, 0)
  const anchor = new Date(CSV_ANCHOR); anchor.setHours(0, 0, 0, 0)
  return today.getTime() - anchor.getTime()
})()
function shiftDate(date: Date): Date { return new Date(date.getTime() + DATE_OFFSET_MS) }

function dn(s: string): Date | null { return s && s.trim() ? shiftDate(new Date(s.trim())) : null }
function d(s: string):  Date        { return shiftDate(new Date(s.trim())) }

// ─────────────────────────────────────────────────────────────
// Enum 매핑 함수
// ─────────────────────────────────────────────────────────────
function mapItemType(t: string) {
  if (t === '완제품') return 'PRODUCT'        as const
  if (t === '반제품') return 'SEMI_PRODUCT'   as const
  if (t === '부품')   return 'COMPONENT'      as const
  if (t === '소모품') return 'CONSUMABLE'     as const
  return 'RAW_MATERIAL' as const
}

function mapWoStatus(s: string) {
  const m: Record<string, any> = {
    Released:        'RELEASED',
    InProgress:      'IN_PROGRESS',
    Closed:          'COMPLETED',
    Completed:       'COMPLETED',
    Hold:            'ON_HOLD',
    PartialComplete: 'IN_PROGRESS',
    Planned:         'PLANNED',
    Cancelled:       'CANCELLED',
  }
  return m[s] ?? 'PLANNED'
}

function mapMachineStatus(s: string) {
  const m: Record<string, any> = {
    RUNNING:     'RUNNING',
    IDLE:        'IDLE',
    MAINTENANCE: 'PM',
    STOPPED:     'DOWN',
    DOWN:        'DOWN',
    PM:          'PM',
    SETUP:       'SETUP',
  }
  return m[s] ?? 'IDLE'
}

function mapInspType(t: string) {
  if (t.includes('공정')) return 'IN_PROCESS' as const
  if (t.includes('도착') || t.includes('수입')) return 'INCOMING' as const
  if (t.includes('출하')) return 'OUTGOING'   as const
  if (t.includes('최종')) return 'FINAL'      as const
  return 'IN_PROCESS' as const
}

function mapNcrStatus(s: string) {
  const m: Record<string, any> = {
    'Rework Requested':   'OPEN',
    Investigating:        'OPEN',
    Closed:               'CLOSED',
    Scrapped:             'SCRAPPED',
    'Rework In Progress': 'REWORK_IN_PROGRESS',
  }
  return m[s] ?? 'OPEN'
}

function mapNcrDisposition(d: string) {
  const m: Record<string, any> = {
    Hold:       'REWORK',
    Rework:     'REWORK',
    Scrap:      'SCRAP',
    'Use As-Is':'USE_AS_IS',
    Return:     'RETURN_VENDOR',
    Reject:     'RETURN_VENDOR',
  }
  return m[d] ?? 'REWORK'
}

function mapMtStatus(s: string) {
  const m: Record<string, any> = {
    InProgress: 'IN_PROGRESS',
    Planned:    'REQUESTED',
    Completed:  'COMPLETED',
    Cancelled:  'CANCELLED',
    OnHold:     'ON_HOLD',
  }
  return m[s] ?? 'REQUESTED'
}

function mapMtType(t: string) {
  if (t === 'PM') return 'PREVENTIVE'  as const
  if (t === 'BM') return 'CORRECTIVE'  as const
  return 'INSPECTION' as const
}

function mapDefectType(code: string, name: string): string {
  const n = (name || '').toLowerCase()
  if (n.includes('자재') || n.includes('원자재') || n.includes('도금')) return 'MATERIAL'
  if (n.includes('설비') || n.includes('기계') || n.includes('장비')) return 'MACHINE'
  if (n.includes('작업자') || n.includes('operator'))                  return 'OPERATOR'
  // D001=치수, D002=외관, D003=전압, D004=이물, D005=납 등 → 공정 불량 분류
  return 'PROCESS'
}

function wcLabel(code: string): string {
  if (code.startsWith('WC-SMT'))  return `SMT 라인 ${code.split('-').pop()}`
  if (code.startsWith('WC-ASSY')) return `조립 라인 ${code.split('-').pop()}`
  if (code.startsWith('WC-QC'))   return `검사 라인 ${code.split('-').pop()}`
  if (code.startsWith('WC-PACK')) return `포장 라인 ${code.split('-').pop()}`
  return code
}

// ─────────────────────────────────────────────────────────────
// 메인
// ─────────────────────────────────────────────────────────────
async function main() {
  console.log('📦 샘플 데이터 적재 시작')
  console.log(`📁 CSV 경로: ${CSV_DIR}\n`)

  // ── 0. 기존 데이터 삭제 (FK 역순) ────────────────────────────
  console.log('🗑  기존 데이터 삭제 중...')
  await prisma.stockMovement.deleteMany()   // Phase A: 재고 이력
  await prisma.inventoryStock.deleteMany()  // Phase A: 재고
  await prisma.wip.deleteMany()             // Phase A: WIP (WO FK — WO보다 먼저)
  await prisma.machineEvent.deleteMany()    // Phase B: 설비 이벤트 (Machine FK)
  await prisma.document.deleteMany()
  await prisma.maintenanceRequest.deleteMany()
  await prisma.nonConformanceReport.deleteMany()
  await prisma.inspection.deleteMany()
  await prisma.laborLog.deleteMany()
  await prisma.productionResult.deleteMany()
  await prisma.materialInput.deleteMany()
  await prisma.operation.deleteMany()
  await prisma.workOrder.deleteMany()
  await prisma.productionOrder.deleteMany() // Phase B: 생산오더 (WO 삭제 후)
  await prisma.routingStep.deleteMany()
  await prisma.routing.deleteMany()
  await prisma.bomLine.deleteMany()
  await prisma.bom.deleteMany()
  await prisma.machineStatusLog.deleteMany()
  await prisma.machine.deleteMany()
  await prisma.operator.deleteMany()
  await prisma.item.deleteMany()
  await prisma.workCenter.deleteMany()
  console.log('   완료\n')

  // ── 1. WorkCenter (Machine CSV의 work_center_id 기준) ─────────
  const machineCsv = readCsv('13_Machine_Master.csv')
  const wcCodes = Array.from(new Set(
    machineCsv.map(r => r.work_center_id).filter(Boolean)
  )).sort()
  console.log(`🏭 WorkCenter 생성: ${wcCodes.length}개`)

  const wcMap = new Map<string, string>() // code → db id
  for (const code of wcCodes) {
    const wc = await prisma.workCenter.create({
      data: { code, name: wcLabel(code), capacity: 3, isActive: true },
    })
    wcMap.set(code, wc.id)
  }

  // ── 2. Item ──────────────────────────────────────────────────
  const itemCsv = readCsv('10_Item_Master.csv')
  console.log(`📦 Item 생성: ${itemCsv.length}개`)

  const itemMap = new Map<string, string>() // item_id → db id
  for (const r of itemCsv) {
    const item = await prisma.item.create({
      data: {
        itemCode:  r.item_id,
        name:      r.item_name,
        itemType:  mapItemType(r.item_type),
        unit:      r.uom || 'EA',
        revision:  'A',
        isActive:  r.active_flag !== 'N',
      },
    })
    itemMap.set(r.item_id, item.id)
  }

  // ── 3. BOM ───────────────────────────────────────────────────
  const bomCsv = readCsv('11_BOM_Master.csv')
  const bomGroups = new Map<string, typeof bomCsv>()
  for (const r of bomCsv) {
    if (!bomGroups.has(r.parent_item_id)) bomGroups.set(r.parent_item_id, [])
    bomGroups.get(r.parent_item_id)!.push(r)
  }
  console.log(`📋 BOM 생성: ${bomGroups.size}개 헤더`)

  for (const [parentCode, lines] of bomGroups) {
    const parentId = itemMap.get(parentCode)
    if (!parentId) continue
    const validLines = lines.filter(l => itemMap.has(l.component_item_id))
    await prisma.bom.create({
      data: {
        parentItemId: parentId,
        version:      '1',
        isActive:     true,
        lines: {
          create: validLines.map((l, idx) => ({
            sequence:        (idx + 1) * 10,
            componentItemId: itemMap.get(l.component_item_id)!,
            quantity:        n(l.qty_per),
            scrapRate:       n(l.scrap_rate_pct) / 100,
          })),
        },
      },
    })
  }

  // ── 4. Routing ───────────────────────────────────────────────
  const routCsv = readCsv('12_Routing_Master.csv')
  const routGroups = new Map<string, typeof routCsv>()
  for (const r of routCsv) {
    if (!routGroups.has(r.routing_id)) routGroups.set(r.routing_id, [])
    routGroups.get(r.routing_id)!.push(r)
  }
  console.log(`🔁 Routing 생성: ${routGroups.size}개`)

  const routingMap = new Map<string, string>() // routing_id → db id
  for (const [rtId, steps] of routGroups) {
    const first   = steps[0]
    const itemId  = itemMap.get(first.item_id)
    if (!itemId) continue

    // workCenterId가 없는 step은 wcMap에서 fallback
    const validSteps = steps.filter(s => wcMap.has(s.work_center_id))
    if (validSteps.length === 0) continue

    const routing = await prisma.routing.create({
      data: {
        itemId,
        version:  '1',
        isActive: true,
        steps: {
          create: validSteps.map(s => ({
            sequence:        ni(s.operation_seq),
            operationCode:   s.operation_id,
            operationName:   s.operation_name,
            workCenterId:    wcMap.get(s.work_center_id)!,
            standardTimeMin: n(s.std_cycle_time_sec) / 60,  // 초 → 분
            setupTimeMin:    n(s.setup_time_min),
            isInspection:    s.inspection_required === 'Y',
          })),
        },
      },
    })
    routingMap.set(rtId, routing.id)
  }

  // ── 5. Machine ───────────────────────────────────────────────
  console.log(`⚙  Machine 생성: ${machineCsv.length}개`)

  const machineMap = new Map<string, string>() // machine_id → db id
  for (const r of machineCsv) {
    const wcId = wcMap.get(r.work_center_id)
    if (!wcId) { console.warn(`  ⚠ Machine ${r.machine_id}: WC ${r.work_center_id} 없음`); continue }

    const mch = await prisma.machine.create({
      data: {
        machineCode:  r.machine_id,
        name:         r.machine_name,
        workCenterId: wcId,
        manufacturer: r.maker || null,
        installDate:  dn(r.install_date),
        isActive:     r.active_flag !== 'N',
      },
    })
    machineMap.set(r.machine_id, mch.id)

    // 현재 상태 로그
    const status = mapMachineStatus(r.status)
    await prisma.machineStatusLog.create({
      data: {
        machineId: mch.id,
        status,
        startedAt: new Date(),
        reason:    `초기 상태 (${r.status})`,
      },
    })
  }

  // ── 6. Operator ──────────────────────────────────────────────
  const oprCsv = readCsv('14_Operator_Master.csv')
  console.log(`👷 Operator 생성: ${oprCsv.length}개`)

  const oprMap = new Map<string, string>() // operator_id → db id
  for (const r of oprCsv) {
    // skill_codes는 "PM,AOI,SMT,ASSY" 형태 (인용부호 포함 가능)
    const rawSkills = r.skill_codes.replace(/^"|"$/g, '').trim()
    const skills = rawSkills ? rawSkills.split(',').map(s => s.trim()).filter(Boolean) : []

    const opr = await prisma.operator.create({
      data: {
        employeeNo: r.operator_id,
        name:       r.operator_name,
        department: r.team || null,
        skills,
        isActive:   r.active_flag !== 'N' && r.status !== 'Inactive',
      },
    })
    oprMap.set(r.operator_id, opr.id)
  }

  // ── 7. WorkOrder ─────────────────────────────────────────────
  const woCsv = readCsv('21_Work_Order.csv')
  console.log(`📋 WorkOrder 생성: ${woCsv.length}개`)

  const woMap    = new Map<string, string>() // work_order_id → db id
  const woRowMap = new Map<string, typeof woCsv[0]>() // work_order_id → csv row

  for (const r of woCsv) {
    const itemId = itemMap.get(r.item_id)
    if (!itemId) { console.warn(`  ⚠ WO ${r.work_order_id}: item ${r.item_id} 없음`); continue }

    const status       = mapWoStatus(r.wo_status)
    const plannedQty   = n(r.target_qty)
    const completedQty = n(r.actual_good_qty)
    const defectQty    = n(r.actual_defect_qty)

    const wo = await prisma.workOrder.create({
      data: {
        woNumber:     r.work_order_id,
        itemId,
        status,
        plannedQty,
        completedQty,
        defectQty,
        plannedStart: d(r.planned_start),
        plannedEnd:   d(r.planned_end),
        actualStart:  (status === 'IN_PROGRESS' || status === 'COMPLETED' || status === 'ON_HOLD')
                        ? d(r.planned_start) : null,
        actualEnd:    status === 'COMPLETED' ? dn(r.planned_end) : null,
        lotNo:        r.lot_id || null,
        priority:     r.priority === 'High' ? 2 : r.priority === 'Low' ? 8 : 5,
        note:         r.dispatch_status || null,
      },
    })
    woMap.set(r.work_order_id, wo.id)
    woRowMap.set(r.work_order_id, r)
  }

  // ── 8. Operation + ProductionResult + LaborLog ───────────────
  const prdCsv = readCsv('22_Production_Report.csv')
  console.log(`🔧 Operation + ProductionResult 생성: ${prdCsv.length}개`)

  const opMap = new Map<string, string>() // work_order_id → operation db id (첫 번째)
  let prOk = 0

  for (const r of prdCsv) {
    const woId   = woMap.get(r.work_order_id)
    if (!woId) continue

    const woRow  = woRowMap.get(r.work_order_id)
    const wcId   = woRow ? wcMap.get(woRow.work_center_id) : undefined
    const mchId  = machineMap.get(r.machine_id) ?? null

    if (!wcId) continue

    // Operation — WO당 1개만 생성 (첫 번째 report row 기준)
    let opId = opMap.get(r.work_order_id)
    if (!opId) {
      const opStatus = r.status === 'Posted' ? 'COMPLETED' : 'IN_PROGRESS'
      const op = await prisma.operation.create({
        data: {
          workOrderId:  woId,
          workCenterId: wcId,
          machineId:    mchId,
          sequence:     ni(woRow?.operation_seq || '10'),
          status:       opStatus,
          plannedQty:   n(woRow?.target_qty || '0'),
          actualQty:    n(r.good_qty) + n(r.defect_qty),
          defectQty:    n(r.defect_qty),
          startedAt:    dn(r.start_time),
          completedAt:  r.status === 'Posted' ? dn(r.end_time) : null,
          note:         r.operation_id || null,
        },
      })
      opId = op.id
      opMap.set(r.work_order_id, opId)
    }

    // ProductionResult
    await prisma.productionResult.create({
      data: {
        operationId: opId,
        goodQty:     n(r.good_qty),
        defectQty:   n(r.defect_qty),
        reportedAt:  dn(r.end_time) ?? new Date(),
        note:        `tact=${r.actual_tact_sec}s 달성률=${r.achievement_rate_pct}%`,
      },
    })
    prOk++

    // LaborLog
    const oprId = oprMap.get(r.operator_id)
    if (oprId) {
      // 동일 operation+operator 중복 방지
      const existing = await prisma.laborLog.findFirst({
        where: { operationId: opId, operatorId: oprId },
      })
      if (!existing) {
        await prisma.laborLog.create({
          data: {
            operationId: opId,
            operatorId:  oprId,
            startedAt:   dn(r.start_time) ?? new Date(),
            endedAt:     dn(r.end_time),
          },
        })
      }
    }
  }
  console.log(`   → Operation ${opMap.size}개, ProductionResult ${prOk}건`)

  // ── 9. Inspection ────────────────────────────────────────────
  const inspCsv = readCsv('30_Inspection_Result.csv')
  console.log(`🔍 Inspection 생성: ${inspCsv.length}개`)

  let inspOk = 0
  for (const r of inspCsv) {
    const opId = opMap.get(r.work_order_id)
    if (!opId) continue

    const sampleQty = n(r.sample_qty)
    const failQty   = n(r.defect_qty)
    const passQty   = Math.max(0, sampleQty - failQty)

    await prisma.inspection.create({
      data: {
        operationId:   opId,
        inspectionType: mapInspType(r.inspection_type),
        inspectedAt:   dn(r.inspection_time) ?? new Date(),
        inspectedQty:  sampleQty,
        passQty,
        failQty,
        result:        r.result === 'PASS' ? 'PASS' : 'FAIL',
        inspectorId:   r.inspector_id || null,
        note:          `[${r.ctq_name}] 측정=${r.measured_value}${r.unit} 규격=[${r.spec_lsl}~${r.spec_usl}]`,
      },
    })
    inspOk++
  }
  console.log(`   → ${inspOk}건`)

  // ── 10. NCR ──────────────────────────────────────────────────
  const ncrCsv = readCsv('31_NCR_Rework.csv')
  console.log(`⚠  NCR 생성: ${ncrCsv.length}개`)

  let ncrOk = 0
  for (const r of ncrCsv) {
    const woId = woMap.get(r.work_order_id)
    if (!woId) continue
    const opId = opMap.get(r.work_order_id) ?? null

    try {
      await prisma.nonConformanceReport.create({
        data: {
          ncrNumber:   r.ncr_id,
          workOrderId: woId,
          operationId: opId,
          defectType:  mapDefectType(r.defect_code, r.defect_name) as any,
          defectQty:   1,
          description: r.defect_name || '부적합',
          disposition: mapNcrDisposition(r.disposition),
          status:      mapNcrStatus(r.status),
          reportedBy:  r.owner || null,
          closedAt:    dn(r.closed_date),
        },
      })
      ncrOk++
    } catch (e: any) {
      console.warn(`  ⚠ NCR ${r.ncr_id} 스킵: ${e.message}`)
    }
  }
  console.log(`   → ${ncrOk}건`)

  // ── 11. MaintenanceRequest ───────────────────────────────────
  const pmCsv = readCsv('41_PM_BM_Maintenance.csv')
  console.log(`🔩 MaintenanceRequest 생성: ${pmCsv.length}개`)

  let pmOk = 0
  for (const r of pmCsv) {
    const mchId = machineMap.get(r.machine_id)
    if (!mchId) { console.warn(`  ⚠ MTN ${r.maintenance_id}: machine ${r.machine_id} 없음`); continue }

    try {
      await prisma.maintenanceRequest.create({
        data: {
          pmNumber:        r.maintenance_id,
          machineId:       mchId,
          maintenanceType: mapMtType(r.maintenance_type),
          priority:        'MEDIUM',
          status:          mapMtStatus(r.status),
          title:           r.issue_desc || `${r.maintenance_type} 정비`,
          description:     r.action_desc || null,
          symptom:         r.issue_desc || null,
          scheduledAt:     dn(r.planned_time),
          startedAt:       dn(r.start_time),
          completedAt:     dn(r.end_time),
          assignedTo:      r.owner || null,
          partsUsed:       r.spare_part_id || null,
          workContent:     r.action_desc || null,
        },
      })
      pmOk++
    } catch (e: any) {
      console.warn(`  ⚠ MTN ${r.maintenance_id} 스킵: ${e.message}`)
    }
  }
  console.log(`   → ${pmOk}건`)

  // ── 12. MaterialInput ────────────────────────────────────────
  const matCsv = readCsv('23_Material_Issue_WIP.csv')
  console.log(`📦 MaterialInput 생성: ${matCsv.length}개`)

  let matOk = 0
  for (const r of matCsv) {
    const woId  = woMap.get(r.work_order_id)
    if (!woId) { continue }
    const matId = itemMap.get(r.component_item_id)
    if (!matId) { console.warn(`  ⚠ MAT ${r.issue_id}: item ${r.component_item_id} 없음`); continue }

    try {
      await prisma.materialInput.create({
        data: {
          workOrderId: woId,
          materialId:  matId,
          lotNo:       r.material_lot || null,
          plannedQty:  n(r.required_qty),
          actualQty:   n(r.issued_qty),
          inputAt:     dn(r.issue_time),
        },
      })
      matOk++
    } catch (e: any) {
      console.warn(`  ⚠ MAT ${r.issue_id} 스킵: ${e.message}`)
    }
  }
  console.log(`   → ${matOk}건`)

  // ── 13. Shipment (출하실적) ───────────────────────────────────
  const shpCsv = readCsv('51_Shipment_Result.csv')
  console.log(`🚚 Shipment 생성: ${shpCsv.length}건`)
  let shpOk = 0
  const SHP_STATUS: Record<string, any> = {
    'Completed':  'COMPLETED',
    'InProgress': 'IN_PROGRESS',
    'Partial':    'PARTIAL',
    'Planned':    'PLANNED',
    'Cancelled':  'CANCELLED',
  }
  for (const r of shpCsv) {
    const itemId = itemMap.get(r.item_id)
    if (!itemId) { console.warn(`  ⚠ SHP ${r.shipment_id}: item ${r.item_id} 없음`); continue }
    try {
      await prisma.shipment.upsert({
        where:  { shipmentId: r.shipment_id },
        update: {},
        create: {
          shipmentId:   r.shipment_id,
          shipDate:     d(r.ship_date),
          customer:     r.customer || 'Unknown',
          orderId:      r.order_id || null,
          itemId,
          lotId:        r.lot_id || null,
          plannedQty:   parseFloat(r.planned_qty) || 0,
          shippedQty:   parseFloat(r.shipped_qty) || 0,
          progressRate: r.plan_progress_rate_pct ? parseFloat(r.plan_progress_rate_pct) : null,
          carrier:      r.carrier || null,
          palletId:     r.pallet_id || null,
          status:       SHP_STATUS[r.status] ?? 'PLANNED',
          delayReason:  r.delay_reason || null,
        },
      })
      shpOk++
    } catch (e: any) {
      console.warn(`  ⚠ SHP ${r.shipment_id} 스킵: ${e.message}`)
    }
  }
  console.log(`   → ${shpOk}건`)

  // ── 14. LogisticsMove (이동지시) ─────────────────────────────
  const moveCsv = readCsv('50_Logistics_Move.csv')
  console.log(`🏭 LogisticsMove 생성: ${moveCsv.length}건`)
  let moveOk = 0
  for (const r of moveCsv) {
    const itemId = itemMap.get(r.item_id)
    if (!itemId) { console.warn(`  ⚠ MOVE ${r.move_id}: item ${r.item_id} 없음`); continue }
    try {
      await prisma.logisticsMove.upsert({
        where:  { moveId: r.move_id },
        update: {},
        create: {
          moveId:         r.move_id,
          moveDate:       d(r.move_date),
          sourceLocation: r.source_location || '',
          targetLocation: r.target_location || '',
          itemId,
          lotId:          r.lot_id || null,
          qty:            parseFloat(r.qty) || 0,
          uom:            r.uom || 'EA',
          moveType:       r.move_type || '',
          deviceId:       r.device_id || null,
          automationFlag: r.automation_flag === 'Y',
          status:         r.status || 'Planned',
          requestedBy:    r.requested_by || null,
          completedTime:  dn(r.completed_time),
        },
      })
      moveOk++
    } catch (e: any) {
      console.warn(`  ⚠ MOVE ${r.move_id} 스킵: ${e.message}`)
    }
  }
  console.log(`   → ${moveOk}건`)

  // ── 15. InventoryStock + Wip (재고/WIP — Phase A) ─────────────
  const invCsv = readCsv('52_Inventory_WIP.csv')
  console.log(`📦 InventoryStock/Wip 생성: ${invCsv.length}건`)
  let invOk = 0, wipOk = 0
  for (const r of invCsv) {
    const itemId = itemMap.get(r.item_id)
    if (!itemId) { console.warn(`  ⚠ INV: item ${r.item_id} 없음`); continue }
    const locationCode = r.warehouse || r.location || 'WH-01'
    try {
      // 컴파운드 유니크에 nullable lotNo 포함 → findFirst + create/update 패턴 사용
      const existing = await prisma.inventoryStock.findFirst({
        where: { itemId, locationCode, lotNo: r.lot_id || null },
      })
      if (existing) {
        await prisma.inventoryStock.update({
          where: { id: existing.id },
          data:  { qtyOnHand: n(r.onhand_qty), qtyAllocated: n(r.allocated_qty) },
        })
      } else {
        await prisma.inventoryStock.create({
          data: {
            itemId,
            locationCode,
            lotNo:        r.lot_id || null,
            qtyOnHand:    n(r.onhand_qty),
            qtyAllocated: n(r.allocated_qty),
            safetyStock:  r.safety_stock ? n(r.safety_stock) : null,
            unitCode:     'EA',
          },
        })
      }
      invOk++
    } catch (e: any) {
      console.warn(`  ⚠ INV ${r.item_id}@${locationCode} 스킵: ${e.message}`)
    }

    // WIP: wip_qty > 0 인 행 → 해당 품목의 WO에 연결
    const wipQty = n(r.wip_qty)
    if (wipQty > 0) {
      const wo = await prisma.workOrder.findFirst({ where: { itemId } })
      if (wo) {
        try {
          await prisma.wip.create({
            data: {
              workOrderId: wo.id,
              processCode: 'OP-10',
              qtyWip:      wipQty,
              lineCode:    r.location || null,
            },
          })
          wipOk++
        } catch (e: any) {
          console.warn(`  ⚠ WIP ${r.item_id} 스킵: ${e.message}`)
        }
      }
    }
  }
  console.log(`   → 재고 ${invOk}건 / WIP ${wipOk}건`)

  // ── 16. ProductionOrder (Phase B — 20_Production_Plan.csv) ────
  const planCsv = readCsv('20_Production_Plan.csv')
  console.log(`📋 ProductionOrder 생성: ${planCsv.length}건`)
  const mapPoStatus = (s: string) => {
    const t = s.toLowerCase().replace(/[\s_-]/g, '')
    if (t === 'completed') return 'COMPLETED' as const
    if (t === 'planned')   return 'PLANNED'   as const
    if (t === 'released')  return 'RELEASED'  as const
    if (t === 'inprogress') return 'IN_PROGRESS' as const
    if (t === 'cancelled' || t === 'canceled') return 'CANCELLED' as const
    return 'RECEIVED' as const
  }
  const mapPriority = (p: string) => {
    const t = p.toLowerCase()
    if (t === 'high') return 'HIGH'
    if (t === 'low')  return 'LOW'
    return 'NORMAL'
  }
  let poOk = 0
  for (const r of planCsv) {
    const itemId = itemMap.get(r.item_id)
    if (!itemId) { console.warn(`  ⚠ PO ${r.plan_id}: item ${r.item_id} 없음`); continue }
    try {
      await prisma.productionOrder.upsert({
        where:  { erpOrderNo: r.plan_id },
        update: {},
        create: {
          erpOrderNo:   r.plan_id,
          itemId,
          planQty:      n(r.plan_qty),
          dueDate:      d(r.due_date),
          priorityCode: mapPriority(r.priority || ''),
          status:       mapPoStatus(r.status || ''),
          customer:     r.customer || null,
          sourceSystem: r.source === 'ERP' ? 'ERP' : 'Manual',
          syncedAt:     r.created_at ? d(r.created_at) : new Date(),
        },
      })
      poOk++
    } catch (e: any) {
      console.warn(`  ⚠ PO ${r.plan_id} 스킵: ${e.message}`)
    }
  }
  console.log(`   → ${poOk}건`)

  // ── 최종 집계 ────────────────────────────────────────────────
  const [wcCnt, itemCnt, mchCnt, oprCnt, woCnt, opCnt, inspCnt, ncrCnt, pmCnt, matCnt, shpCnt, mvCnt] =
    await Promise.all([
      prisma.workCenter.count(),
      prisma.item.count(),
      prisma.machine.count(),
      prisma.operator.count(),
      prisma.workOrder.count(),
      prisma.operation.count(),
      prisma.inspection.count(),
      prisma.nonConformanceReport.count(),
      prisma.maintenanceRequest.count(),
      prisma.materialInput.count(),
      prisma.shipment.count(),
      prisma.logisticsMove.count(),
    ])

  console.log(`
✅ 샘플 데이터 적재 완료!

  WorkCenter          : ${wcCnt}
  Item                : ${itemCnt}
  Machine             : ${mchCnt}
  Operator            : ${oprCnt}
  WorkOrder           : ${woCnt}
  Operation           : ${opCnt}
  Inspection          : ${inspCnt}
  NCR                 : ${ncrCnt}
  MaintenanceRequest  : ${pmCnt}
  MaterialInput       : ${matCnt}
  Shipment            : ${shpCnt}
  LogisticsMove       : ${mvCnt}
  `)
}

main()
  .catch(e => { console.error('❌ 오류:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
