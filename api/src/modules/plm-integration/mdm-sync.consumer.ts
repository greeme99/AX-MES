// MDM 기준정보(품목·BOM) 이벤트를 MES 로컬 기준정보 테이블로 멱등 동기화한다(ADR-025).
import { Injectable, Logger } from '@nestjs/common'
import type { ItemType } from '@prisma/client'
import { PrismaService } from '../../prisma/prisma.service'

const VALID_ITEM_TYPES = new Set<ItemType>([
  'PRODUCT',
  'SEMI_PRODUCT',
  'RAW_MATERIAL',
  'COMPONENT',
  'CONSUMABLE',
])

export interface MdmCloudEvent<T = Record<string, unknown>> {
  specversion?: string
  id?: string
  source?: string
  type?: string
  time?: string
  data?: T
}

export interface MdmItemData {
  id: string
  itemCode: string
  itemName: string
  itemNameEn?: string
  itemType?: string
  baseUom?: string
  spec?: string
  revision?: string
  drawingNo?: string
  status?: string
}

export interface HrpEmployeeData {
  empNo: string;
  name: string;
  deptCode?: string;
  status?: string;
  skills?: string[];
}

export interface QmsDefectCodeData {
  id: string;
  companyCode?: string;
  defectCode: string;
  defectName: string;
  category?: string;
  severity?: string;
  status?: string;
  version?: number;
}

export interface QmsCharacteristicCodeData {
  id: string;
  companyCode?: string;
  characteristicCode: string;
  characteristicName: string;
  unit?: string;
  dataType?: string;
  status?: string;
  version?: number;
}

export interface MdmBomData {
  id: string
  parentItemId: string
  parentItemCode?: string
  version?: string
  effectiveFrom?: string
  effectiveTo?: string
  lines?: Array<{
    sequence: number
    componentItemId: string
    componentItemCode?: string
    quantity: string | number
    scrapRate?: string | number
  }>
}

@Injectable()
export class MdmSyncConsumer {
  private readonly logger = new Logger(MdmSyncConsumer.name)

  constructor(private readonly prisma: PrismaService) {}

  async consumeItemUpserted(event: MdmCloudEvent<MdmItemData>) {
    const p = event.data
    if (!event.id || !event.type || !p?.itemCode || !p?.itemName) {
      return { status: 'INVALID', reason: 'item payload 필수 필드 누락' }
    }

    const itemType: ItemType =
      p.itemType && VALID_ITEM_TYPES.has(p.itemType as ItemType)
        ? (p.itemType as ItemType)
        : 'PRODUCT'

    return this.prisma.$transaction(async (tx) => {
      const seen = await tx.mesInboxEvent.findUnique({ where: { eventId: event.id! } })
      if (seen) return { status: 'DUPLICATE' as const }

      const saved = await tx.item.upsert({
        where: { itemCode: p.itemCode },
        create: {
          itemCode: p.itemCode,
          mdmItemId: p.id ?? null,
          name: p.itemName,
          nameEn: p.itemNameEn ?? null,
          itemType,
          unit: p.baseUom ?? 'EA',
          revision: p.revision ?? 'A',
          drawingNo: p.drawingNo ?? null,
          description: p.spec ?? null,
          isActive: (p.status ?? 'ACTIVE') === 'ACTIVE',
        },
        update: {
          mdmItemId: p.id ?? undefined,
          name: p.itemName,
          nameEn: p.itemNameEn ?? undefined,
          itemType,
          unit: p.baseUom ?? 'EA',
          revision: p.revision ?? 'A',
          drawingNo: p.drawingNo ?? undefined,
          description: p.spec ?? undefined,
          isActive: (p.status ?? 'ACTIVE') === 'ACTIVE',
        },
      })

      await tx.mesInboxEvent.create({ data: { eventId: event.id!, type: event.type! } })
      this.logger.log(`MDM item synced: ${saved.itemCode} (${saved.id})`)
      return { status: 'APPLIED' as const, itemId: saved.id, itemCode: saved.itemCode }
    })
  }

  async consumeItemDeactivated(event: MdmCloudEvent<Pick<MdmItemData, 'id' | 'itemCode' | 'status'>>) {
    const p = event.data
    if (!event.id || !event.type || !p?.itemCode) {
      return { status: 'INVALID', reason: 'item deactivated payload 필수 필드 누락' }
    }

    return this.prisma.$transaction(async (tx) => {
      const seen = await tx.mesInboxEvent.findUnique({ where: { eventId: event.id! } })
      if (seen) return { status: 'DUPLICATE' as const }

      await tx.item.updateMany({
        where: { itemCode: p.itemCode },
        data: { isActive: false },
      })

      await tx.mesInboxEvent.create({ data: { eventId: event.id!, type: event.type! } })
      return { status: 'APPLIED' as const, itemCode: p.itemCode, isActive: false }
    })
  }

  async consumeBomReleased(event: MdmCloudEvent<MdmBomData>) {
    const p = event.data
    if (!event.id || !event.type || !p?.parentItemCode) {
      return { status: 'UNMAPPED', reason: 'parentItemCode 누락' }
    }

    return this.prisma.$transaction(async (tx) => {
      const seen = await tx.mesInboxEvent.findUnique({ where: { eventId: event.id! } })
      if (seen) return { status: 'DUPLICATE' as const }

      const parent = await tx.item.findUnique({ where: { itemCode: p.parentItemCode! } })
      if (!parent) {
        return { status: 'UNMAPPED' as const, reason: 'PARENT_ITEM', key: p.parentItemCode }
      }

      const resolvedLines: Array<{ sequence: number; componentItemId: string; quantity: string; scrapRate: string }> = []
      for (const line of p.lines ?? []) {
        if (!line.componentItemCode) {
          return { status: 'UNMAPPED' as const, reason: 'COMPONENT_CODE_MISSING', sequence: line.sequence }
        }
        const comp = await tx.item.findUnique({ where: { itemCode: line.componentItemCode } })
        if (!comp) {
          return { status: 'UNMAPPED' as const, reason: 'COMPONENT_ITEM', key: line.componentItemCode }
        }
        resolvedLines.push({
          sequence: line.sequence,
          componentItemId: comp.id,
          quantity: String(line.quantity),
          scrapRate: String(line.scrapRate ?? '0'),
        })
      }

      const version = p.version ?? '1'
      const bom = await tx.bom.upsert({
        where: { parentItemId_version: { parentItemId: parent.id, version } },
        create: {
          parentItemId: parent.id,
          version,
          effectiveFrom: p.effectiveFrom ? new Date(p.effectiveFrom) : new Date(),
          effectiveTo: p.effectiveTo ? new Date(p.effectiveTo) : null,
          isActive: true,
          note: `MDM EBOM synced (${p.id})`,
        },
        update: {
          effectiveFrom: p.effectiveFrom ? new Date(p.effectiveFrom) : new Date(),
          effectiveTo: p.effectiveTo ? new Date(p.effectiveTo) : null,
          isActive: true,
          note: `MDM EBOM synced (${p.id})`,
        },
      })

      await tx.bomLine.deleteMany({ where: { bomId: bom.id } })
      if (resolvedLines.length > 0) {
        await tx.bomLine.createMany({
          data: resolvedLines.map((l) => ({
            bomId: bom.id,
            sequence: l.sequence,
            componentItemId: l.componentItemId,
            quantity: l.quantity,
            scrapRate: l.scrapRate,
          })),
        })
      }

      await tx.mesInboxEvent.create({ data: { eventId: event.id!, type: event.type! } })
      return { status: 'APPLIED' as const, bomId: bom.id, lineCount: resolvedLines.length }
    })
  }

  async consumeHrpEmployeeSynced(event: MdmCloudEvent<HrpEmployeeData>) {
    const p = event.data
    if (!event.id || !event.type || !p?.empNo || !p?.name) {
      return { status: 'INVALID', reason: 'hrp employee payload 필수 필드(empNo, name) 누락' }
    }

    return this.prisma.$transaction(async (tx) => {
      const seen = await tx.mesInboxEvent.findUnique({ where: { eventId: event.id! } })
      if (seen) return { status: 'DUPLICATE' as const }

      const saved = await tx.operator.upsert({
        where: { employeeNo: p.empNo },
        create: {
          employeeNo: p.empNo,
          name: p.name,
          department: p.deptCode ?? null,
          skills: p.skills ?? [],
          isActive: (p.status ?? 'ACTIVE') === 'ACTIVE',
        },
        update: {
          name: p.name,
          department: p.deptCode ?? undefined,
          skills: p.skills ?? undefined,
          isActive: (p.status ?? 'ACTIVE') === 'ACTIVE',
        },
      })

      await tx.mesInboxEvent.create({ data: { eventId: event.id!, type: event.type! } })
      this.logger.log(`HRP operator synced: ${saved.employeeNo} (${saved.name})`)
      return { status: 'APPLIED' as const, operatorId: saved.id, employeeNo: saved.employeeNo }
    })
  }

  async consumeQmsDefectCodeSynced(event: MdmCloudEvent<QmsDefectCodeData>) {
    const p = event.data
    if (!event.id || !event.type || !p?.id || !p?.defectCode || !p?.defectName) {
      return { status: 'INVALID', reason: 'qms defect code payload 필수 필드 누락' }
    }
    const ver = Number(p.version ?? 1)
    return this.prisma.$transaction(async (tx) => {
      const seen = await tx.mesInboxEvent.findUnique({ where: { eventId: event.id! } })
      if (seen) return { status: 'DUPLICATE' as const }

      const updated = await tx.$executeRaw`
        INSERT INTO mes_defect_code_refs
          (qms_defect_id, defect_code, defect_name, category, severity, company_code, status, source_version, updated_at)
        VALUES
          (${p.id}::uuid, ${p.defectCode}, ${p.defectName}, ${p.category ?? 'PROCESS'}, ${p.severity ?? 'MAJOR'}, ${p.companyCode ?? 'AX'}, ${p.status ?? 'ACTIVE'}, ${ver}, now())
        ON CONFLICT (defect_code) DO UPDATE SET
          qms_defect_id = EXCLUDED.qms_defect_id,
          defect_name = EXCLUDED.defect_name,
          category = EXCLUDED.category,
          severity = EXCLUDED.severity,
          company_code = EXCLUDED.company_code,
          status = EXCLUDED.status,
          source_version = EXCLUDED.source_version,
          updated_at = now()
        WHERE mes_defect_code_refs.source_version <= EXCLUDED.source_version
      `
      await tx.mesInboxEvent.create({ data: { eventId: event.id!, type: event.type! } })
      return { status: updated > 0 ? ('APPLIED' as const) : ('NOOP_STALE' as const), defectCode: p.defectCode }
    })
  }

  async consumeQmsCharacteristicCodeSynced(event: MdmCloudEvent<QmsCharacteristicCodeData>) {
    const p = event.data
    if (!event.id || !event.type || !p?.id || !p?.characteristicCode || !p?.characteristicName) {
      return { status: 'INVALID', reason: 'qms characteristic code payload 필수 필드 누락' }
    }
    const ver = Number(p.version ?? 1)
    return this.prisma.$transaction(async (tx) => {
      const seen = await tx.mesInboxEvent.findUnique({ where: { eventId: event.id! } })
      if (seen) return { status: 'DUPLICATE' as const }

      const updated = await tx.$executeRaw`
        INSERT INTO mes_characteristic_code_refs
          (qms_characteristic_id, characteristic_code, characteristic_name, unit, data_type, company_code, status, source_version, updated_at)
        VALUES
          (${p.id}::uuid, ${p.characteristicCode}, ${p.characteristicName}, ${p.unit ?? 'EA'}, ${p.dataType ?? 'NUMERIC'}, ${p.companyCode ?? 'AX'}, ${p.status ?? 'ACTIVE'}, ${ver}, now())
        ON CONFLICT (characteristic_code) DO UPDATE SET
          qms_characteristic_id = EXCLUDED.qms_characteristic_id,
          characteristic_name = EXCLUDED.characteristic_name,
          unit = EXCLUDED.unit,
          data_type = EXCLUDED.data_type,
          company_code = EXCLUDED.company_code,
          status = EXCLUDED.status,
          source_version = EXCLUDED.source_version,
          updated_at = now()
        WHERE mes_characteristic_code_refs.source_version <= EXCLUDED.source_version
      `
      await tx.mesInboxEvent.create({ data: { eventId: event.id!, type: event.type! } })
      return { status: updated > 0 ? ('APPLIED' as const) : ('NOOP_STALE' as const), characteristicCode: p.characteristicCode }
    })
  }
}
