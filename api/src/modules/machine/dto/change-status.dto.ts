import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { MachineStatusType } from '@prisma/client'
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator'

export class ChangeMachineStatusDto {
  @ApiProperty({
    enum: MachineStatusType,
    example: MachineStatusType.DOWN,
    description: '변경할 설비 상태',
  })
  @IsEnum(MachineStatusType)
  @IsNotEmpty()
  status: MachineStatusType

  @ApiPropertyOptional({
    example: '베어링 과열',
    description: 'DOWN 사유, PM 작업명 등',
  })
  @IsOptional()
  @IsString()
  reason?: string

  @ApiPropertyOptional({ description: '작업자 ID' })
  @IsOptional()
  @IsString()
  operatorId?: string
}
