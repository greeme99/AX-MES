// Transactional Outbox 적재·릴레이를 제공하는 전역 모듈 (Wave 2 W2-1).
import { Global, Module } from '@nestjs/common'
import { OutboxService } from './outbox.service'
import { OutboxRelayService } from './outbox-relay.service'

@Global()
@Module({
  providers: [OutboxService, OutboxRelayService],
  exports: [OutboxService, OutboxRelayService],
})
export class OutboxModule {}
