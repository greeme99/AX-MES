// 업무 트랜잭션과 원자적으로 Event를 Outbox에 적재하는 서비스 (06 ADR-005·020, Wave 2 W2-1).
import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'

/** CloudEvents 1.0 봉투는 릴레이가 구성한다. 여기서는 type과 payload만 기록한다. */
@Injectable()
export class OutboxService {
  /**
   * 호출자의 트랜잭션 클라이언트(tx)를 반드시 받아 원자성을 보장한다.
   * tx 없이 호출하면 업무 데이터와 Event가 어긋날 수 있으므로 허용하지 않는다.
   */
  async enqueue(
    tx: Prisma.TransactionClient,
    type: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    await tx.mesOutbox.create({
      data: {
        type,
        source: '/domains/mes',
        time: new Date(),
        payload: payload as Prisma.InputJsonValue,
      },
    })
  }
}
