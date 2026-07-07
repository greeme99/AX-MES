import { IsString, IsOptional, IsEnum } from 'class-validator'
import { ApiPropertyOptional } from '@nestjs/swagger'
import { NcrDispositionDto } from './create-ncr.dto'

export class CloseNcrDto {
  @ApiPropertyOptional({ enum: NcrDispositionDto, description: '최종 처리 방향' })
  @IsOptional()
  @IsEnum(NcrDispositionDto)
  disposition?: NcrDispositionDto

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  closedNote?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  closedBy?: string
}
