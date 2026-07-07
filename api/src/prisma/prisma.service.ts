import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name)

  constructor() {
    super({
      log: [
        { emit: 'event', level: 'query' },
        { emit: 'stdout', level: 'error' },
        { emit: 'stdout', level: 'warn' },
      ],
    })
  }

  async onModuleInit() {
    await this.$connect()
    this.logger.log('✅ Database connected')

    // 개발 환경: 쿼리 로깅 (느린 쿼리 > 200ms 경고)
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(this as any).$on('query', (e: { duration: number; query: string }) => {
        if (e.duration > 200) {
          this.logger.warn(`Slow query (${e.duration}ms): ${e.query}`)
        }
      })
    }
  }

  async onModuleDestroy() {
    await this.$disconnect()
    this.logger.log('Database disconnected')
  }

  /** 트랜잭션 헬퍼 – 서비스 레이어에서 직접 사용 */
  async runInTransaction<T>(
    fn: (tx: Omit<PrismaService, 'runInTransaction' | '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>) => Promise<T>,
  ): Promise<T> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.$transaction(fn as any) as Promise<T>
  }
}
