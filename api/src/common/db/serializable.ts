import { ConflictException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import type { PrismaService } from '../../prisma/prisma.service'

/** Retry only rolled-back serialization conflicts (and opt-in numbering collisions).
 * Callbacks must contain DB operations only; dispatch external events after commit.
 */
export async function serializable<T>(
  prisma: PrismaService,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
  retryUnique = false,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(run, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    } catch (error) {
      const code = (error as { code?: string } | null)?.code
      if (code !== 'P2034' && !(retryUnique && code === 'P2002')) throw error
      if (attempt >= 5) throw new ConflictException('동시 처리 충돌입니다. 최신 상태를 확인한 후 다시 시도하세요.')
    }
  }
}
