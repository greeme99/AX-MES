import { ApiPropertyOptional } from '@nestjs/swagger'
import { WorkOrderStatus } from '@prisma/client'
import { IsDateString, IsEnum, IsOptional, IsString, IsIn } from 'class-validator'
import { PaginationDto } from '@/common/dto/pagination.dto'

export class QueryWorkOrderDto extends PaginationDto {
  @ApiPropertyOptional({ enum: WorkOrderStatus, description: '상태 필터' })
  @IsOptional()
  @IsEnum(WorkOrderStatus)
  status?: WorkOrderStatus

  @ApiPropertyOptional({ description: '품목 ID 필터' })
  @IsOptional()
  @IsString()
  itemId?: string

  @ApiPropertyOptional({ description: '계획 시작일 from (ISO date)' })
  @IsOptional()
  @IsDateString()
  plannedStartFrom?: string

  @ApiPropertyOptional({ description: '계획 시작일 to (ISO date)' })
  @IsOptional()
  @IsDateString()
  plannedStartTo?: string

  @ApiPropertyOptional({ enum: ['all', 'components'], description: '생산계획 범위' })
  @IsOptional()
  @IsIn(['all', 'components'])
  planScope?: 'all' | 'components'

  @ApiPropertyOptional({ description: 'LOT 번호 검색' })
  @IsOptional()
  @IsString()
  lotNo?: string
}
