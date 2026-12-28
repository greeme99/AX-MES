// PLM·PP/MRP 내부 이벤트 연계 모듈. 설계 확정 및 MPS 계획을 MES 현장에 반영한다.
import { Module } from '@nestjs/common'
import { PlmIntegrationController } from './plm-integration.controller'
import { PlmRevisionConsumer } from './plm-revision.consumer'
import { PpmrpMpsConsumer } from './ppmrp-mps.consumer'
import { MdmSyncConsumer } from './mdm-sync.consumer'
import { QmsEvidenceConsumer } from './qms-evidence.consumer'

@Module({
  controllers: [PlmIntegrationController],
  providers: [PlmRevisionConsumer, PpmrpMpsConsumer, MdmSyncConsumer, QmsEvidenceConsumer],
  exports: [PlmRevisionConsumer, PpmrpMpsConsumer, MdmSyncConsumer],
})
export class PlmIntegrationModule {}
