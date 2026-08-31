// PLM Event 수신 Endpoint (Wave 3 W3-1). 개발 단계에서는 PLM Outbox 릴레이가 직접 호출한다.
import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import { PlmRevisionConsumer, PLM_REVISION_RELEASED, type PlmRevisionReleasedEvent } from './plm-revision.consumer'

@ApiTags('internal-events')
@Controller('internal/events')
export class PlmIntegrationController {
  constructor(private readonly consumer: PlmRevisionConsumer) {}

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
}
