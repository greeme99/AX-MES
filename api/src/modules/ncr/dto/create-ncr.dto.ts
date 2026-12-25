import { IsString, IsOptional, IsNumber, IsEnum, IsPositive } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'

export enum DefectTypeDto {
  MATERIAL = 'MATERIAL',
  PROCESS  = 'PROCESS',
  MACHINE  = 'MACHINE',
  OPERATOR = 'OPERATOR',
  OTHER    = 'OTHER',
}

export enum NcrDispositionDto {
  REWORK        = 'REWORK',
  SCRAP         = 'SCRAP',
  USE_AS_IS     = 'USE_AS_IS',
  RETURN_VENDOR = 'RETURN_VENDOR',
}

export class CreateNcrDto {
  @ApiProperty({ description: '작업지시 ID' })
  @IsString()
  workOrderId: string

  @ApiPropertyOptional({ description: '공정지시 ID' })
  @IsOptional()
  @IsString()
  operationId?: string

  @ApiProperty({ enum: DefectTypeDto, description: '불량 유형' })
  @IsEnum(DefectTypeDto)
  defectType: DefectTypeDto

  @ApiProperty({ description: '불량 수량' })
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  defectQty: number

  @ApiProperty({ description: '불량 상세 설명' })
  @IsString()
  description: string

  @ApiPropertyOptional({ enum: NcrDispositionDto, description: '처리 방향' })
  @IsOptional()
  @IsEnum(NcrDispositionDto)
  disposition?: NcrDispositionDto

  @ApiPropertyOptional({ description: '호환용 입력 필드 (서버는 무시하고 인증된 사용자로 기록)' })
  @IsOptional()
  @IsString()
  reportedBy?: string
}
