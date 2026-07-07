import { PartialType, OmitType } from '@nestjs/swagger'
import { CreateItemDto } from './create-item.dto'
import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsOptional } from 'class-validator'

export class UpdateItemDto extends PartialType(OmitType(CreateItemDto, ['itemCode'] as const)) {
  @ApiPropertyOptional({ description: '활성 여부' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean
}
