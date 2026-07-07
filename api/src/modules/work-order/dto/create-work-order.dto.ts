import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsDateString, IsInt, IsNotEmpty, IsOptional,
  IsString, Max, Min,
} from 'class-validator'
import { Type } from 'class-transformer'

export class CreateWorkOrderDto {
  @ApiProperty({ example: 'cuid_of_item', description: '품목 ID (Item.id)' })
  @IsString()
  @IsNotEmpty()
  itemId: string

  @ApiPropertyOptional({ example: 'cuid_of_routing', description: '라우팅 ID (없으면 최신 활성 라우팅 자동 선택)' })
  @IsOptional()
  @IsString()
  routingId?: string

  @ApiProperty({ example: 500, description: '계획 수량' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  plannedQty: number

  @ApiProperty({ example: '2025-06-21T08:00:00', description: '계획 시작일시' })
  @IsDateString()
  plannedStart: string

  @ApiProperty({ example: '2025-06-21T17:00:00', description: '계획 완료일시' })
  @IsDateString()
  plannedEnd: string

  @ApiPropertyOptional({ example: 'LOT-250621-001', description: 'LOT 번호 (미입력 시 자동 생성)' })
  @IsOptional()
  @IsString()
  lotNo?: string

  @ApiPropertyOptional({ example: 5, default: 5, description: '우선순위 1(최고)~9(최저)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9)
  priority?: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string
}
