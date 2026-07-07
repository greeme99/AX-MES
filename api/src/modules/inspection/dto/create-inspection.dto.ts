import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsNotEmpty, IsEnum, IsNumber, IsOptional, Min } from 'class-validator'
import { Type } from 'class-transformer'

export enum InspectionTypeDto {
  INCOMING   = 'INCOMING',
  IN_PROCESS = 'IN_PROCESS',
  FINAL      = 'FINAL',
  OUTGOING   = 'OUTGOING',
}

export enum QualityResultDto {
  PASS        = 'PASS',
  FAIL        = 'FAIL',
  CONDITIONAL = 'CONDITIONAL',
}

export class CreateInspectionDto {
  @ApiProperty({ description: 'Operation ID' })
  @IsString() @IsNotEmpty()
  operationId: string

  @ApiProperty({ enum: InspectionTypeDto, example: 'IN_PROCESS' })
  @IsEnum(InspectionTypeDto)
  inspectionType: InspectionTypeDto

  @ApiProperty({ example: 100, description: '검사 수량' })
  @Type(() => Number) @IsNumber() @Min(0)
  inspectedQty: number

  @ApiProperty({ example: 95, description: '합격 수량' })
  @Type(() => Number) @IsNumber() @Min(0)
  passQty: number

  @ApiPropertyOptional({ example: 5, description: '불합격 수량' })
  @Type(() => Number) @IsNumber() @Min(0) @IsOptional()
  failQty?: number

  @ApiProperty({ enum: QualityResultDto, example: 'PASS' })
  @IsEnum(QualityResultDto)
  result: QualityResultDto

  @ApiPropertyOptional({ description: '검사자 Operator ID' })
  @IsString() @IsOptional()
  inspectorId?: string

  @ApiPropertyOptional({ description: '비고 / 불량 사유' })
  @IsString() @IsOptional()
  note?: string
}
