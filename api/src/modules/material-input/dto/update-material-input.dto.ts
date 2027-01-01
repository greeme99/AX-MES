import { IsOptional, IsNumber, IsString, Min } from 'class-validator'
import { ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { MaterialScanProofDto } from './verify-material-scan.dto'

export class UpdateMaterialInputDto extends MaterialScanProofDto {
  @ApiPropertyOptional({ description: '실 투입량' })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  actualQty?: number

  @ApiPropertyOptional({ description: '자재 LOT 번호 (null 입력 시 해제)', nullable: true })
  @IsString()
  @IsOptional()
  lotNo?: string | null

  @ApiPropertyOptional({ description: '작업자 ID' })
  @IsString()
  @IsOptional()
  operatorId?: string
}
