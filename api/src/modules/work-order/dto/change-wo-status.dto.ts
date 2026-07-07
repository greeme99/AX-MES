import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { WorkOrderStatus } from '@prisma/client'
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator'

export class ChangeWoStatusDto {
  @ApiProperty({
    enum: WorkOrderStatus,
    example: WorkOrderStatus.RELEASED,
    description: '변경할 작업지시 상태',
  })
  @IsEnum(WorkOrderStatus)
  @IsNotEmpty()
  status: WorkOrderStatus

  @ApiPropertyOptional({
    example: '자재 확보 완료 후 릴리즈',
    description: '상태 변경 사유 (ON_HOLD 시 필수 권장)',
  })
  @IsOptional()
  @IsString()
  reason?: string
}
