import { InternalEvent } from '../auth/guards/access-policy'
// PLM·PP/MRP Event 수신 Endpoint. 개발 단계에서는 도메인 Outbox/릴레이가 직접 호출한다.
import { Body, Controller, Headers, HttpCode, Post, UnauthorizedException } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import { PlmRevisionConsumer, PLM_REVISION_RELEASED, type PlmRevisionReleasedEvent } from './plm-revision.consumer'
import { QmsEvidenceConsumer } from './qms-evidence.consumer'
import { PpmrpMpsConsumer, PPMRP_MPS_UPDATED, type MpsUpdatedEvent } from './ppmrp-mps.consumer'
import {
  MdmSyncConsumer,
  type HrpEmployeeData,
  type MdmBomData,
  type MdmCloudEvent,
  type MdmItemData,
  type QmsCharacteristicCodeData,
  type QmsDefectCodeData,
} from './mdm-sync.consumer'

@ApiTags('internal-events')
@InternalEvent()
@Controller('internal/events')
export class PlmIntegrationController {
  private readonly expectedSecret = process.env.INTERNAL_EVENT_SECRET?.trim() || ''

  constructor(
    private readonly consumer: PlmRevisionConsumer,
    private readonly mpsConsumer: PpmrpMpsConsumer,
    private readonly mdmSync: MdmSyncConsumer,
    private readonly qmsEvidence: QmsEvidenceConsumer,
  ) {}

  @Post('qms-evidence')
  @HttpCode(200)
  @ApiOperation({ summary: 'QMS 검사·긴급 철회 불변 증거 수신 — 출하/재고 자동 해제 없음' })
  qmsEvidenceReceived(@Body() event: Parameters<QmsEvidenceConsumer['consume']>[0]) {
    return this.qmsEvidence.consume(event)
  }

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

  @Post('mdm-item-upserted')
  @HttpCode(200)
  @ApiOperation({ summary: 'MDM 품목 생성·수정 수신 — MES 로컬 품목 캐시 Upsert' })
  async mdmItemUpserted(
    @Headers('x-internal-event-secret') secret: string | undefined,
    @Body() event: MdmCloudEvent<MdmItemData>,
  ) {
    this.verifySecret(secret)
    return this.mdmSync.consumeItemUpserted(event)
  }

  @Post('mdm-item-deactivated')
  @HttpCode(200)
  @ApiOperation({ summary: 'MDM 품목 비활성화 수신 — MES 로컬 품목 비활성화' })
  async mdmItemDeactivated(
    @Headers('x-internal-event-secret') secret: string | undefined,
    @Body() event: MdmCloudEvent<Pick<MdmItemData, 'id' | 'itemCode' | 'status'>>,
  ) {
    this.verifySecret(secret)
    return this.mdmSync.consumeItemDeactivated(event)
  }

  @Post('mdm-bom-released')
  @HttpCode(200)
  @ApiOperation({ summary: 'MDM EBOM 릴리즈 수신 — MES BOM 초안 동기화' })
  async mdmBomReleased(
    @Headers('x-internal-event-secret') secret: string | undefined,
    @Body() event: MdmCloudEvent<MdmBomData>,
  ) {
    this.verifySecret(secret)
    return this.mdmSync.consumeBomReleased(event)
  }

  @Post('hrp-employee-synced')
  @HttpCode(200)
  @ApiOperation({ summary: 'HRP 사원 동기화 수신 — MES Operator 기준정보 Upsert' })
  async hrpEmployeeSynced(
    @Headers('x-internal-event-secret') secret: string | undefined,
    @Body() event: MdmCloudEvent<HrpEmployeeData>,
  ) {
    this.verifySecret(secret)
    return this.mdmSync.consumeHrpEmployeeSynced(event)
  }

  @Post('qms-defect-code-synced')
  @HttpCode(200)
  @ApiOperation({ summary: 'QMS 불량코드 동기화 수신 — MES 불량코드 Projection Upsert' })
  async qmsDefectCodeSynced(
    @Headers('x-internal-event-secret') secret: string | undefined,
    @Body() event: MdmCloudEvent<QmsDefectCodeData>,
  ) {
    this.verifySecret(secret)
    return this.mdmSync.consumeQmsDefectCodeSynced(event)
  }

  @Post('qms-characteristic-code-synced')
  @HttpCode(200)
  @ApiOperation({ summary: 'QMS 검사특성 코드 동기화 수신 — MES 검사특성 Projection Upsert' })
  async qmsCharacteristicCodeSynced(
    @Headers('x-internal-event-secret') secret: string | undefined,
    @Body() event: MdmCloudEvent<QmsCharacteristicCodeData>,
  ) {
    this.verifySecret(secret)
    return this.mdmSync.consumeQmsCharacteristicCodeSynced(event)
  }

  private verifySecret(provided: string | undefined): void {
    if (!this.expectedSecret || provided !== this.expectedSecret) {
      throw new UnauthorizedException('유효하지 않은 X-Internal-Event-Secret 헤더입니다')
    }
  }
}
