// Outbox 미발행 Event를 주기적으로 HTTP 전달하는 개발용 릴레이 (06 ADR-005, ERP·WMS와 동일 패턴).
// 운영은 실 브로커로 대체한다. at-least-once이므로 소비자는 Event id로 멱등 처리해야 한다.
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { ArchiveRelay } from './archive-relay'
import { ERP_COMPLETION_EVENT } from './erp-completion-contract'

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
    this.timer = setInterval(() => void this.drain().catch(() => this.logger.error('Outbox 배치 실패; 다음 주기 재시도')), intervalMs)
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
        orderBy: [{ attempts: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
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

        try {
          if (row.type === ERP_COMPLETION_EVENT) {
            // ERP receipt is a dedicated route; never send its key to generic relay targets.
            const url = this.validTarget(process.env.ERP_COMPLETION_URL)
            const parsed = new URL(url)
            if (parsed.protocol !== 'https:' && !['127.0.0.1','localhost','[::1]'].includes(parsed.hostname)) {
              throw new Error('ERP receipt requires TLS outside loopback')
            }
            const key = process.env.ERP_EVENT_API_KEY?.trim()
            if (!key || key.length < 32) throw new Error('ERP receipt key is not configured or too short')
            const response = await fetch(url, {
              method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
              headers: { 'content-type': 'application/json', 'x-api-key': key },
              body: JSON.stringify(event),
            })
            if (!response.ok) throw new Error(`ERP receipt HTTP ${response.status}`)
            const ack = await response.json() as { status?: string; eventId?: string }
            if (ack.eventId !== event.id || !['RECEIVED','DUPLICATE'].includes(ack.status ?? '')) {
              throw new Error('ERP durable receipt was not acknowledged')
            }
          } else {
            const targets = this.resolveTargets(row.type)
            if (targets.length === 0) {
              if (process.env.NODE_ENV === 'production') throw new Error('Relay target is not configured')
              // Existing explicit development log mode only.
              this.logger.log(`Event 발행(개발 로그) ${row.type} id=${row.id}`)
            }
            for (const target of targets) {
              const response = await fetch(target, {
                method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(event),
              })
              if (!response.ok) throw new Error(`HTTP ${response.status}`)
            }
          }
          await this.markPublished(row.id)
          delivered += 1
        } catch {
          await this.prisma.mesOutbox.update({
            where: { id: row.id },
            data: { attempts: { increment: 1 } },
          })
          this.logger.warn(`Event 전달 미확인 ${row.type} id=${row.id}; 다음 배치 재시도`)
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

  private validTarget(value: unknown): string {
    if (typeof value !== 'string' || !value.trim()) throw new Error('Relay target is missing or invalid')
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash) {
      throw new Error('Invalid HTTP relay URL')
    }
    return url.toString()
  }

  /** EVENT_RELAY_MAP is a map of event names to one or more HTTP URLs. Invalid config is not a success. */
  private resolveTargets(type: string): string[] {
    const raw = process.env.EVENT_RELAY_MAP
    if (!raw) return []
    const map: unknown = JSON.parse(raw)
    if (!map || typeof map !== 'object' || Array.isArray(map)) throw new Error('Invalid EVENT_RELAY_MAP')
    if (!Object.prototype.hasOwnProperty.call(map,type)) return []
    const entry = (map as Record<string,unknown>)[type]
    const entries = Array.isArray(entry) ? entry : [entry]
    if (!entries.length) throw new Error('Empty relay target list')
    return [...new Set(entries.map(target => this.validTarget(target)))]
  }
}
