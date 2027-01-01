import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsNumber, IsOptional, IsString, IsUUID, Matches, MaxLength, Min } from 'class-validator'
import { Type } from 'class-transformer'

export class VerifyMaterialScanDto {
  @ApiProperty() @IsString() workOrderId: string
  @ApiProperty() @IsString() materialId: string
  @ApiProperty({ description: 'AX1|MAT|사업장|WMS LOT UUID 형식의 스캐너 원문' })
  @IsString() @MaxLength(160) label: string
  @ApiProperty({ description: '저장할 누적 실투입량' })
  @Type(() => Number) @IsNumber() @Min(0.000001) actualQty: number
  @ApiPropertyOptional({ description: '기존 자재투입 행을 수정할 때의 ID' })
  @IsOptional() @IsString() inputId?: string
}

export class MaterialScanProofDto {
  @ApiPropertyOptional({ description: '자재 스캔 검증 API가 발급한 일회성 증명' })
  @IsOptional() @IsString() @Matches(/^[A-Za-z0-9_-]{40,80}$/) scanProof?: string
}
