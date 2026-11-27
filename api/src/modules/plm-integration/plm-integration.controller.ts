// PLM·PP/MRP Event 수신 Endpoint. 개발 단계에서는 도메인 Outbox/릴레이가 직접 호출한다.
import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import { PlmRevisionConsumer, PLM_REVISION_RELEASED, type PlmRevisionReleasedEvent } from './plm-revision.consumer'
import { PpmrpMpsConsumer, PPMRP_MPS_UPDATED, type MpsUpdatedEvent } from './ppmrp-mps.consumer'

@ApiTags('internal-events')
@Controller('internal/events')
export class PlmIntegrationController {
  constructor(
    private readonly consumer: PlmRevisionConsumer,
    private readonly mpsConsumer: PpmrpMpsConsumer,
  ) {}

  @Post('plm-revision-released')
  @HttpCode(200)
  @ApiOperation({ summary: 'PLM Revision 확정 수신 — 품목 개정 반영과 작업지시 영향 통지' })
  async revisionReleased(@Body() event: PlmRevisionReleasedEvent) {
    if (!event?.id || !event?.type || !event?.data) {
      return { status: 'INVALID', reason: 'CloudEvent 필수 필드가 없다' }
    }
    if (event.type !== PLM_REVISION_RELEASED) {
      return { status: 'IGNORED', reason: `구독하지 않는 type ${event.type}` }
    }
    return this.consumer.consume(event)
  }

  @Post('ppmrp-mps-updated')
  @HttpCode(200)
  @ApiOperation({ summary: 'PP/MRP MPS 갱신 수신 — MES 계획 작업지시(PLANNED) 자동 생성' })
  async mpsUpdated(@Body() event: MpsUpdatedEvent) {
    if (!event?.id || !event?.type || !event?.data) {
      return { status: 'INVALID', reason: 'CloudEvent 필수 필드가 없다' }
    }
    if (event.type !== PPMRP_MPS_UPDATED) {
      return { status: 'IGNORED', reason: `구독하지 않는 type ${event.type}` }
    }
    return this.mpsConsumer.consume(event)
  }
}
