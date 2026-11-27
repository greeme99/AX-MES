// Outbox 미발행 Event를 주기적으로 HTTP 전달하는 개발용 릴레이 (06 ADR-005, ERP·WMS와 동일 패턴).
// 운영은 실 브로커로 대체한다. at-least-once이므로 소비자는 Event id로 멱등 처리해야 한다.
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { ArchiveRelay } from './archive-relay'

interface CloudEvent {
  specversion: '1.0'
  id: string
  source: string
  type: string
  time: string
  datacontenttype: 'application/json'
  data: unknown
}

@Injectable()
export class OutboxRelayService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxRelayService.name)
  private timer?: NodeJS.Timeout
  private running = false
  private readonly archiveRelay = new ArchiveRelay('mes')

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    const intervalMs = Number(process.env.OUTBOX_RELAY_MS ?? 2000)
    this.timer = setInterval(() => void this.drain(), intervalMs)
    this.logger.log(`Outbox 릴레이 시작 주기=${intervalMs}ms`)
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer)
  }

  /** 미발행 Event를 순서대로 전달한다. 실패 건은 attempts만 올리고 다음 주기에 재시도한다. */
  async drain(): Promise<number> {
    if (this.running) return 0
    this.running = true
    let delivered = 0
    try {
      const pending = await this.prisma.mesOutbox.findMany({
        where: { publishedAt: null },
        orderBy: { createdAt: 'asc' },
        take: 50,
      })

      for (const row of pending) {
        const event: CloudEvent = {
          specversion: '1.0',
          id: row.id,
          source: row.source,
          type: row.type,
          time: row.time.toISOString(),
          datacontenttype: 'application/json',
          data: row.payload,
        }

        const targets = this.resolveTargets(row.type)
        if (targets.length === 0) {
          // 전달 대상이 설정되지 않으면 로그 모드로 동작한다. 개발 초기 기본값이다.
          this.logger.log(`Event 발행(로그) ${row.type} id=${row.id}`)
          await this.markPublished(row.id)
          delivered += 1
          continue
        }

        try {
          for (const target of targets) {
            const response = await fetch(target, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(event),
            })
            if (!response.ok) throw new Error(`HTTP ${response.status} (${target})`)
          }
          await this.markPublished(row.id)
          delivered += 1
        } catch (error) {
          await this.prisma.mesOutbox.update({
            where: { id: row.id },
            data: { attempts: { increment: 1 } },
          })
          this.logger.warn(
            `Event 전달 실패 ${row.type} id=${row.id} :: ${(error as Error).message}`,
          )
        }
      }

      // 아카이브는 업무 전달과 독립이다(ADR-024 P-B9). 전달 결과와 무관하게 항상 수행하고
      // 실패해도 delivered 집계·업무 상태에 영향을 주지 않는다.
      await this.archiveBatch()
    } finally {
      this.running = false
    }
    return delivered
  }

  /** 미보관 Event를 Event Archive로 보낸다. publishedAt 조건이 없다 — 전달 여부와 무관하게 원문을 남긴다. */
  private async archiveBatch(): Promise<void> {
    if (!this.archiveRelay.enabled) return
    const pending = await this.prisma.mesOutbox.findMany({
      where: { archivedAt: null },
      orderBy: { createdAt: 'asc' },
      take: 50,
    })
    for (const row of pending) {
      // MES는 봉투를 릴레이 시점에 조립한다(payload는 data뿐). 아카이브에도 같은 봉투를 보낸다.
      const envelope: CloudEvent = {
        specversion: '1.0',
        id: row.id,
        source: row.source,
        type: row.type,
        time: row.time.toISOString(),
        datacontenttype: 'application/json',
        data: row.payload,
      }
      const ok = await this.archiveRelay.archive({ id: row.id, payload: envelope })
      if (ok) {
        await this.prisma.mesOutbox.updateMany({
          where: { id: row.id, archivedAt: null },
          data: { archivedAt: new Date() },
        })
      }
    }
  }

  private async markPublished(id: string) {
    await this.prisma.mesOutbox.update({
      where: { id },
      data: { publishedAt: new Date() },
    })
  }

  /** EVENT_RELAY_MAP은 {"<eventType>":"<url>" | ["<url1>","<url2>"]} 형태의 JSON이다. */
  private resolveTargets(type: string): string[] {
    const raw = process.env.EVENT_RELAY_MAP
    if (!raw) return []
    try {
      const map = JSON.parse(raw) as Record<string, string | string[]>
      const entry = map[type]
      if (!entry) return []
      return Array.isArray(entry) ? entry.filter(Boolean) : [entry]
    } catch {
      this.logger.warn('EVENT_RELAY_MAP 파싱 실패. 로그 모드로 동작한다.')
      return []
    }
  }
}
