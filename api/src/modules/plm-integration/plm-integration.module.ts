// PLM 연계 모듈 (Wave 3 W3-1). 설계 확정 사실을 MES 현장에 반영한다.
import { Module } from '@nestjs/common'
import { PlmIntegrationController } from './plm-integration.controller'
import { PlmRevisionConsumer } from './plm-revision.consumer'

@Module({
  controllers: [PlmIntegrationController],
  providers: [PlmRevisionConsumer],
  exports: [PlmRevisionConsumer],
})
export class PlmIntegrationModule {}
