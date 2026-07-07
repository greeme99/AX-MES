import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { OperationStatus } from '@prisma/client'
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator'

// Operation 허용 전이:
// WAITING → IN_PROGRESS (이전 공정 완료 확인)
// IN_PROGRESS → COMPLETED
// WAITING → SKIPPED (승인된 경우만)

export class ChangeOpStatusDto {
  @ApiProperty({
    enum: [OperationStatus.IN_PROGRESS, OperationStatus.COMPLETED, OperationStatus.SKIPPED],
    example: OperationStatus.IN_PROGRESS,
  })
  @IsEnum(OperationStatus)
  @IsNotEmpty()
  status: OperationStatus

  @ApiPropertyOptional({ description: 'SKIPPED 사유 (필수 권장)', example: '공정 스킵 승인 #A-001' })
  @IsOptional()
  @IsString()
  reason?: string

  @ApiPropertyOptional({ description: '담당 작업자 ID' })
  @IsOptional()
  @IsString()
  operatorId?: string

  @ApiPropertyOptional({ description: '투입 설비 ID (IN_PROGRESS 전이 시)' })
  @IsOptional()
  @IsString()
  machineId?: string
}
