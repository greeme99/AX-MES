// ERP 통합 모듈 — 수주/품목 동기화 스텁 (Phase B)
import { Module } from '@nestjs/common'
import { IntegrationController } from './integration.controller'
import { IntegrationService } from './integration.service'

@Module({
  controllers: [IntegrationController],
  providers:   [IntegrationService],
  exports:     [IntegrationService],
})
export class IntegrationModule {}
