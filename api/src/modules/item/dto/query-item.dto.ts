import { ApiPropertyOptional } from '@nestjs/swagger'
import { ItemType } from '@prisma/client'
import { IsBoolean, IsEnum, IsOptional } from 'class-validator'
import { Transform } from 'class-transformer'
import { PaginationDto } from '@/common/dto/pagination.dto'

export class QueryItemDto extends PaginationDto {
  @ApiPropertyOptional({ enum: ItemType, description: '품목 유형 필터' })
  @IsOptional()
  @IsEnum(ItemType)
  itemType?: ItemType

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  isActive?: boolean
}
