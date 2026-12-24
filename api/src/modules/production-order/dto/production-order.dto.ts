// 생산오더 요청 DTO — 상태 변경 및 오더→WO 생성 입력 계약
import { IsString, IsOptional, IsNumber, IsPositive, IsIn, IsDateString, IsInt, Min, Max } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'

export const PO_STATUSES = ['RECEIVED', 'PLANNED', 'RELEASED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const
export type PoStatus = (typeof PO_STATUSES)[number]

export class ChangePoStatusDto {
  @ApiProperty({ enum: PO_STATUSES, description: '변경할 상태' })
  @IsIn(PO_STATUSES as unknown as string[])
  status!: PoStatus

  @ApiPropertyOptional({ description: '사유' })
  @IsString()
  @IsOptional()
  reason?: string
}

export class CreateWoFromPoDto {
  @ApiPropertyOptional({ description: '지시 수량 (기본: 오더 잔량)' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  @IsOptional()
  qty?: number

  @ApiPropertyOptional({ description: '계획 시작 (기본: 지금)' })
  @IsDateString()
  @IsOptional()
  plannedStart?: string

  @ApiPropertyOptional({ description: '계획 종료 (기본: 납기일)' })
  @IsDateString()
  @IsOptional()
  plannedEnd?: string

  @ApiPropertyOptional({ description: '우선순위 1(최고)~9' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9)
  @IsOptional()
  priority?: number
}
