import { Injectable, ConflictException, BadRequestException, UnauthorizedException, Optional, Logger } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { PagedResult } from '@/common/response/paged-result'
import { PaginationDto } from '@/common/dto/pagination.dto'
import { CreateMachineDto } from './dto/create-machine.dto'
import { UpdateMachineDto } from './dto/update-machine.dto'
import { ChangeMachineStatusDto } from './dto/change-status.dto'
import { EquipmentItemReferenceKind, MachineStatusType, type Machine, type Prisma } from '@prisma/client'
import { AlarmService } from '../alarm/alarm.service'
import { KpiGateway }   from '../kpi/kpi.gateway'

// ── 허용 상태 전이 맵 ───────────────────────────
const ALLOWED_TRANSITIONS: Record<MachineStatusType, MachineStatusType[]> = {
  [MachineStatusType.RUNNING]: [MachineStatusType.IDLE, MachineStatusType.DOWN, MachineStatusType.PM, MachineStatusType.SETUP],
  [MachineStatusType.IDLE]:    [MachineStatusType.RUNNING, MachineStatusType.DOWN, MachineStatusType.PM, MachineStatusType.SETUP],
  [MachineStatusType.SETUP]:   [MachineStatusType.RUNNING, MachineStatusType.IDLE, MachineStatusType.DOWN],
  [MachineStatusType.PM]:      [MachineStatusType.IDLE, MachineStatusType.RUNNING],
  [MachineStatusType.DOWN]:    [MachineStatusType.IDLE, MachineStatusType.PM],
}

@Injectable()
export class MachineService {
  private readonly logger = new Logger(MachineService.name)

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly alarmService?: AlarmService,
    @Optional() private readonly kpiGateway?:   KpiGateway,
  ) {}

  async findAll(query: PaginationDto & { workCenterId?: string; activeOnly?: boolean }): Promise<PagedResult<Machine>> {
    const { page, limit, skip, search, workCenterId, activeOnly } = query
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('page는 양의 정수, limit은 1~100이어야 합니다.')
    }

    const where: Prisma.MachineWhereInput = {
      ...(workCenterId && { workCenterId }),
      ...(activeOnly && { isActive: true }),
      ...(search && {
        OR: [
          { machineCode: { contains: search, mode: 'insensitive' } },
          { name:        { contains: search, mode: 'insensitive' } },
        ],
      }),
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.machine.findMany({
        where,
        skip,
        take: limit,
        orderBy: { machineCode: 'asc' },
        include: {
          workCenter: { select: { id: true, code: true, name: true } },
          statusHistory: {
            orderBy: { startedAt: 'desc' },
            take: 1,   // 최신 상태만
          },
        },
      }),
      this.prisma.machine.count({ where }),
    ])

    // 화면은 currentStatus를 읽는다. 없으면 모든 설비가 '대기'로 보인다.
    return new PagedResult(data.map(m => ({ ...m, currentStatus: m.statusHistory[0] ?? null })), total, page, limit)
  }

  async findOne(id: string) {
    const machine = await this.prisma.machine.findUnique({
      where: { id },
      include: {
        workCenter: true,
        statusHistory: {
          orderBy: { startedAt: 'desc' },
          take: 10,
        },
      },
    })
    if (!machine) throw new MesNotFoundException('Machine', id)
    return { ...machine, currentStatus: machine.statusHistory[0] ?? null }
  }

  async create(dto: CreateMachineDto): Promise<Machine> {
    const exists = await this.prisma.machine.findUnique({ where: { machineCode: dto.machineCode } })
    if (exists) throw new ConflictException(`설비 코드 [${dto.machineCode}] 가 이미 존재합니다.`)

    // WorkCenter 존재 확인
    const wc = await this.prisma.workCenter.findUnique({ where: { id: dto.workCenterId } })
    if (!wc) throw new MesNotFoundException('WorkCenter', dto.workCenterId)
    if (!wc.isActive) throw new BadRequestException('비활성 작업장에는 설비를 등록할 수 없습니다.')

    try {
      return await this.prisma.$transaction(async (tx) => {
        const machine = await tx.machine.create({
          data: {
            ...dto,
            installDate: dto.installDate ? new Date(dto.installDate) : undefined,
          },
        })
        // 초기 상태: IDLE
        await tx.machineStatusLog.create({
          data: { machineId: machine.id, status: MachineStatusType.IDLE },
        })
        return machine
      })
    } catch (error) {
      // A concurrent registration can pass the read-before-create check; keep
      // the unique constraint as the arbiter and return the same domain conflict.
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException(`설비 코드 [${dto.machineCode}] 가 이미 존재합니다.`)
      }
      throw error
    }
  }

  async update(id: string, dto: UpdateMachineDto): Promise<Machine> {
    const current = await this.findOne(id)
    const nextWorkCenterId = dto.workCenterId ?? current.workCenterId
    if (dto.workCenterId || dto.isActive === true) {
      const wc = await this.prisma.workCenter.findUnique({ where: { id: nextWorkCenterId } })
      if (!wc) throw new MesNotFoundException('WorkCenter', nextWorkCenterId)
      if (!wc.isActive) throw new BadRequestException('비활성 작업장으로 설비를 이동할 수 없습니다.')
    }
    return this.prisma.machine.update({
      where: { id },
      data: {
        ...dto,
        installDate: dto.installDate ? new Date(dto.installDate) : undefined,
      },
    })
  }

  async remove(id: string): Promise<Machine> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Machine" WHERE "id" = ${id} FOR UPDATE`
      if (!locked.length) throw new MesNotFoundException('Machine', id)
      const machine = await tx.machine.findUnique({ where: { id } })
      if (!machine) throw new MesNotFoundException('Machine', id)
      const latest = await tx.machineStatusLog.findFirst({ where: { machineId: id }, orderBy: [{ startedAt: 'desc' }, { id: 'desc' }] })
      if (latest?.status === MachineStatusType.RUNNING || latest?.status === MachineStatusType.SETUP) {
        throw new ConflictException('가동 또는 준비 중인 설비는 비활성화할 수 없습니다.')
      }
      const activeOps = await tx.operation.count({ where: { machineId: id, status: 'IN_PROGRESS' } })
      if (activeOps > 0) throw new ConflictException('진행 중인 공정이 있어 비활성화할 수 없습니다.')
      return tx.machine.update({ where: { id }, data: { isActive: false } })
    })
  }

  // ── 상태 변경 (상태머신) ───────────────────────
  async changeStatus(id: string, dto: ChangeMachineStatusDto) {
    let alarmInput: Omit<import('../alarm/alarm.service').Alarm, 'id' | 'createdAt'> | undefined
    const result = await this.prisma.$transaction(async (tx) => {
      // Serialize state transitions per equipment and read the current state
      // only after acquiring the lock, so concurrent requests cannot both use
      // the same stale status as their transition source.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Machine" WHERE "id" = ${id} FOR UPDATE`
      if (!locked.length) throw new MesNotFoundException('Machine', id)
      const machine = await tx.machine.findUnique({ where: { id }, select: { machineCode: true, name: true, isActive: true } })
      if (!machine) throw new MesNotFoundException('Machine', id)
      if (!machine.isActive) throw new BadRequestException('비활성 설비는 상태를 변경할 수 없습니다.')

      const latest = await tx.machineStatusLog.findFirst({
        where: { machineId: id },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      })
      const currentStatus = latest?.status ?? MachineStatusType.IDLE
      const allowed = ALLOWED_TRANSITIONS[currentStatus]
      if (!allowed.includes(dto.status)) {
        throw new BadRequestException(
          `[${currentStatus}] → [${dto.status}] 전이는 허용되지 않습니다. 허용: ${allowed.join(', ')}`,
        )
      }

      // 이전 로그 종료 처리
      if (latest && !latest.endedAt) {
        await tx.machineStatusLog.update({
          where: { id: latest.id },
          data: { endedAt: new Date() },
        })
      }

      // 새 상태 로그 생성
      const newLog = await tx.machineStatusLog.create({
        data: {
          machineId:  id,
          status:     dto.status,
          reason:     dto.reason,
          operatorId: dto.operatorId,
        },
      })

      const result = {
        machineId:      id,
        previousStatus: currentStatus,
        currentStatus:  dto.status,
        logId:          newLog.id,
        changedAt:      newLog.startedAt,
      }

      // DOWN 전이 → 즉시 알람
      if (dto.status === MachineStatusType.DOWN && this.alarmService) {
        alarmInput = {
          severity:   'CRITICAL',
          category:   'MACHINE',
          code:       'MACHINE_DOWN',
          title:      '설비 다운',
          message:    `설비 [${machine?.machineCode ?? id}] ${machine?.name ?? ''} DOWN 발생${dto.reason ? ` — ${dto.reason}` : ''}`,
          sourceId:   id,
          sourceRef:  machine?.machineCode,
        }
      }

      return result
    })
    // Persist and broadcast only after the equipment transition commits.
    if (alarmInput && this.alarmService) {
      const alarm = await this.alarmService.create(alarmInput)
      this.kpiGateway?.emitAlarm(alarm)
      this.kpiGateway?.emitAlarmCount(await this.alarmService.getUnackCount())
    }
    return result
  }

  // ── 설비 관측 상태시간 (업무일 기준, 계획/OEE가 아님) ──
  async getOee(id: string) {
    await this.findOne(id)
    const timeZone = process.env.MES_BUSINESS_TIME_ZONE || 'Asia/Seoul'
    const now = new Date()
    const day = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
    const [year, month, date] = day.split('-').map(Number)
    const wallMidnight = (y: number, m: number, d: number) => {
      const target = Date.UTC(y, m - 1, d, 0, 0, 0)
      let instant = target
      const fmt = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      for (let i = 0; i < 4; i++) {
        const p = Object.fromEntries(fmt.formatToParts(new Date(instant)).map(x => [x.type, x.value]))
        const observed = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second))
        const delta = target - observed
        if (!delta) break
        instant += delta
      }
      return new Date(instant)
    }
    const start = wallMidnight(year, month, date)
    const end = wallMidnight(year, month, date + 1)
    const cap = new Date(Math.min(now.getTime(), end.getTime()))
    const statusLogs = await this.prisma.machineStatusLog.findMany({
      where: { machineId: id, startedAt: { lt: end }, OR: [{ endedAt: null }, { endedAt: { gt: start } }] },
      orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
    })
    const minutes: Record<string, number> = { RUNNING: 0, IDLE: 0, DOWN: 0, PM: 0, SETUP: 0 }
    let observedMs = 0
    for (let i = 0; i < statusLogs.length; i++) {
      const log = statusLogs[i]
      const from = Math.max(start.getTime(), log.startedAt.getTime())
      const nextStart = statusLogs[i + 1]?.startedAt.getTime() ?? Infinity
      const recordedEnd = log.endedAt?.getTime() ?? cap.getTime()
      const to = Math.min(cap.getTime(), nextStart, recordedEnd)
      if (to <= from) continue
      const elapsed = to - from
      const key = String(log.status)
      if (key in minutes) minutes[key] += elapsed / 60000
      observedMs += elapsed
    }
    const totalMin = Math.max(0, (cap.getTime() - start.getTime()) / 60000)
    const round = (n: number) => Math.round(n)
    const runningMin = minutes.RUNNING
    const observedRunningPct = totalMin > 0 ? Math.round(runningMin / totalMin * 1000) / 10 : null
    return {
      machineId: id, date: day, timeZone,
      metricDefinition: '상태 로그로 관측한 업무일 경과시간. 계획시간 분모가 없어 OEE/계획 대비 가동률이 아닙니다.',
      totalMin: round(totalMin), observedMin: round(observedMs / 60000),
      unobservedMin: round(Math.max(0, totalMin - observedMs / 60000)),
      statusMinutes: Object.fromEntries(Object.entries(minutes).map(([k, v]) => [k, round(v)])),
      runningMin: round(runningMin), observedRunningPct,
      availability: observedRunningPct, statusLogs,
    }
  }

  // ── 설비 이벤트 수신 (Phase B — SCADA/PLC 스텁) ─────────────
  // machineCode 미존재여도 수집 유실 방지를 위해 예외 대신 accepted:false 반환
  async ingestEvent(dto: {
    machineCode: string
    eventType: 'STATUS' | 'ALARM' | 'SENSOR'
    eventCode?: string
    eventValue?: string
    severity?: 'INFO' | 'WARN' | 'CRITICAL'
    occurredAt?: string
  }) {
    const machine = await this.prisma.machine.findUnique({ where: { machineCode: dto.machineCode } })
    if (!machine) {
      this.logger.warn(`이벤트 unmatched: 설비 ${dto.machineCode} 미존재`)
      return { accepted: false, reason: `설비 미존재: ${dto.machineCode}` }
    }

    const event = await this.prisma.machineEvent.create({
      data: {
        machineId:  machine.id,
        eventType:  dto.eventType,
        eventCode:  dto.eventCode,
        eventValue: dto.eventValue,
        severity:   dto.severity,
        occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
        rawPayload: dto as object,
      },
    })

    // STATUS 이벤트 → 상태머신 적용 (전이 불가 시 이벤트만 보존)
    let statusApplied = false
    if (dto.eventType === 'STATUS' && dto.eventCode) {
      const map: Record<string, MachineStatusType> = {
        RUN: MachineStatusType.RUNNING, RUNNING: MachineStatusType.RUNNING,
        STOP: MachineStatusType.IDLE,   IDLE: MachineStatusType.IDLE,
        DOWN: MachineStatusType.DOWN,   PM: MachineStatusType.PM,
        SETUP: MachineStatusType.SETUP,
      }
      const status = map[dto.eventCode.toUpperCase()]
      if (status) {
        try {
          await this.changeStatus(machine.id, { status, reason: `설비 이벤트 (${dto.eventCode})` })
          statusApplied = true
        } catch {
          this.logger.warn(`이벤트 상태전이 불가 — 이벤트만 기록 (${dto.machineCode}: ${dto.eventCode})`)
        }
      }
    }

    // ALARM 이벤트 (WARN/CRITICAL) → 알람 생성
    if (dto.eventType === 'ALARM' && dto.severity !== 'INFO' && this.alarmService) {
      const alarm = await this.alarmService.create({
        severity:  dto.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING',
        category:  'MACHINE',
        code:      dto.eventCode ?? 'MACHINE_ALARM',
        title:     '설비 알람',
        message:   `설비 [${machine.machineCode}] ${machine.name} 알람: ${dto.eventCode ?? ''} ${dto.eventValue ?? ''}`.trim(),
        sourceId:  machine.id,
        sourceRef: machine.machineCode,
      })
      this.kpiGateway?.emitAlarm(alarm)
      this.kpiGateway?.emitAlarmCount(await this.alarmService.getUnackCount())
    }

    return { accepted: true, eventId: event.id, statusApplied }
  }

  // ── 설비 이벤트 이력 조회 ─────────────────────────────────
  async findEvents(opts?: { machineId?: string; eventType?: string; limit?: number }) {
    const events = await this.prisma.machineEvent.findMany({
      where: {
        machineId: opts?.machineId || undefined,
        eventType: opts?.eventType || undefined,
      },
      include: { machine: { select: { machineCode: true, name: true } } },
      orderBy: { occurredAt: 'desc' },
      take: opts?.limit ?? 100,
    })
    return events
  }
  async listEquipmentItemReferences(query?: { machineId?: string; kind?: EquipmentItemReferenceKind; activeOnly?: boolean; search?: string; page?: number; limit?: number }) {
    if (query?.kind && !Object.values(EquipmentItemReferenceKind).includes(query.kind)) throw new BadRequestException('지원하지 않는 기준 연결 유형입니다.')
    const paginated = query?.page !== undefined || query?.limit !== undefined
    if (paginated && (query?.page === undefined || query?.limit === undefined || !Number.isSafeInteger(query.page) || query.page < 1 || query.page > 1000000 || !Number.isInteger(query.limit) || query.limit < 1 || query.limit > 100)) {
      throw new BadRequestException('page와 limit을 함께 지정해야 하며 page는 양의 정수, limit은 1~100이어야 합니다.')
    }
    const search = query?.search?.trim()
    const where: Prisma.EquipmentItemReferenceWhereInput = {
      machineId: query?.machineId || undefined,
      kind: query?.kind,
      ...(query?.activeOnly ? { isActive: true } : {}),
      ...(search ? { item: { OR: [{ itemCode: { contains: search, mode: 'insensitive' } }, { name: { contains: search, mode: 'insensitive' } }] } } : {}),
    }
    const include = {
      machine: { select: { id: true, machineCode: true, name: true, isActive: true, workCenter: { select: { id: true, code: true, name: true, isActive: true } } } },
      item: { select: { id: true, itemCode: true, name: true, itemType: true, unit: true, isActive: true } },
      maintenanceRequest: { select: { id: true, pmNumber: true, title: true, status: true, machineId: true } },
    } as const
    const orderBy = [{ updatedAt: 'desc' as const }, { id: 'asc' as const }]
    if (paginated) {
      const page = query!.page!, limit = query!.limit!
      const [data, total] = await this.prisma.$transaction([
        this.prisma.equipmentItemReference.findMany({ where, include, orderBy, skip: (page - 1) * limit, take: limit }),
        this.prisma.equipmentItemReference.count({ where }),
      ])
      return new PagedResult(data, total, page, limit)
    }
    // Keep the original array response for existing P36 callers. New callers
    // opt into an exact count and bounded page by supplying page + limit.
    return this.prisma.equipmentItemReference.findMany({ where, include, orderBy, take: 500 })
  }

  async getEquipmentItemReferenceHistory(id: string) {
    const row = await this.prisma.equipmentItemReference.findUnique({ where: { id }, select: { id: true } })
    if (!row) throw new MesNotFoundException('EquipmentItemReference', id)
    return this.prisma.equipmentItemReferenceHistory.findMany({ where: { referenceId: id }, orderBy: [{ revision: 'asc' }, { createdAt: 'asc' }] })
  }

  async createEquipmentItemReference(dto: import('./dto/equipment-item-reference.dto').CreateEquipmentItemReferenceDto, actor: { id: string; name: string }) {
    if (!actor.id || actor.id === 'anonymous') throw new UnauthorizedException('인증 사용자가 필요합니다.')
    const [machine, item, maintenance] = await Promise.all([
      this.prisma.machine.findUnique({ where: { id: dto.machineId }, select: { id: true, isActive: true, workCenter: { select: { id: true, isActive: true } } } }),
      this.prisma.item.findUnique({ where: { id: dto.itemId }, select: { id: true, isActive: true } }),
      dto.maintenanceRequestId ? this.prisma.maintenanceRequest.findUnique({ where: { id: dto.maintenanceRequestId }, select: { id: true, machineId: true } }) : Promise.resolve(null),
    ])
    if (!machine) throw new MesNotFoundException('Machine', dto.machineId)
    if (!machine.isActive || !machine.workCenter.isActive) throw new BadRequestException('활성 설비와 활성 작업장만 연결할 수 있습니다.')
    if (!item) throw new MesNotFoundException('Item', dto.itemId)
    if (!item.isActive) throw new BadRequestException('비활성 품목은 연결할 수 없습니다.')
    if (dto.maintenanceRequestId && (!maintenance || maintenance.machineId !== machine.id)) throw new BadRequestException('정비 요청은 동일 설비의 실제 요청만 참고로 연결할 수 있습니다.')
    try {
      return await this.prisma.$transaction(async tx => {
        const row = await tx.equipmentItemReference.create({ data: {
          machineId: dto.machineId, itemId: dto.itemId, kind: dto.kind,
          maintenanceRequestId: dto.maintenanceRequestId || null, note: dto.note?.trim() || null,
          createdById: actor.id, createdByName: actor.name, updatedById: actor.id, updatedByName: actor.name,
        }, include: { machine: { include: { workCenter: true } }, item: true, maintenanceRequest: true } })
        await tx.equipmentItemReferenceHistory.create({ data: { referenceId: row.id, action: 'CREATE_REFERENCE', revision: row.revision, actorId: actor.id, actorName: actor.name, afterJson: row as unknown as Prisma.InputJsonValue } })
        return row
      })
    } catch (e) {
      if ((e as { code?: string })?.code === 'P2002') throw new ConflictException('같은 설비·품목·유형 연결이 이미 있습니다.')
      throw e
    }
  }

  async updateEquipmentItemReference(id: string, dto: import('./dto/equipment-item-reference.dto').UpdateEquipmentItemReferenceDto, actor: { id: string; name: string }) {
    if (!actor.id || actor.id === 'anonymous') throw new UnauthorizedException('인증 사용자가 필요합니다.')
    if (dto.note === undefined && dto.isActive === undefined) throw new BadRequestException('변경할 항목이 없습니다.')
    const before = await this.prisma.equipmentItemReference.findUnique({ where: { id }, include: { machine: { include: { workCenter: true } }, item: true, maintenanceRequest: true } })
    if (!before) throw new MesNotFoundException('EquipmentItemReference', id)
    if (dto.isActive === true && (!before.machine.isActive || !before.machine.workCenter.isActive || !before.item.isActive)) throw new BadRequestException('비활성 설비·작업장·품목 연결은 다시 활성화할 수 없습니다.')
    return this.prisma.$transaction(async tx => {
      const changed = await tx.equipmentItemReference.updateMany({ where: { id, revision: dto.revision }, data: { ...(dto.note !== undefined ? { note: dto.note?.trim() || null } : {}), ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}), revision: { increment: 1 }, updatedById: actor.id, updatedByName: actor.name } })
      if (!changed.count) throw new ConflictException('다른 사용자가 먼저 변경했습니다. 새로고침 후 다시 확인하세요.')
      const after = await tx.equipmentItemReference.findUniqueOrThrow({ where: { id }, include: { machine: { include: { workCenter: true } }, item: true, maintenanceRequest: true } })
      await tx.equipmentItemReferenceHistory.create({ data: { referenceId: id, action: 'UPDATE_REFERENCE', revision: after.revision, actorId: actor.id, actorName: actor.name, beforeJson: before as unknown as Prisma.InputJsonValue, afterJson: after as unknown as Prisma.InputJsonValue } })
      return after
    })
  }

}
