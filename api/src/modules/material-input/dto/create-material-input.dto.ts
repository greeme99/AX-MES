import { IsString, IsOptional, IsNumber, IsPositive, Min } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { MaterialScanProofDto } from './verify-material-scan.dto'

export class CreateMaterialInputDto extends MaterialScanProofDto {
  @ApiProperty({ description: '작업지시 ID' })
  @IsString()
  workOrderId!: string

  @ApiProperty({ description: '자재(품목) ID' })
  @IsString()
  materialId!: string

  @ApiPropertyOptional({ description: '자재 LOT 번호' })
  @IsString()
  @IsOptional()
  lotNo?: string

  @ApiProperty({ description: '계획 투입량' })
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  plannedQty!: number

  @ApiPropertyOptional({ description: '실 투입량', default: 0 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  actualQty?: number

  @ApiPropertyOptional({ description: '작업자 ID' })
  @IsString()
  @IsOptional()
  operatorId?: string
}
