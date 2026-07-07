import { PartialType, OmitType } from '@nestjs/swagger'
import { CreateWorkCenterDto } from './create-work-center.dto'
import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsOptional } from 'class-validator'

export class UpdateWorkCenterDto extends PartialType(OmitType(CreateWorkCenterDto, ['code'] as const)) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean
}
