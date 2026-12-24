// ERP 동기화 요청 DTO — 수주오더/품목 배치 페이로드 (MES_API_명세_상세본 §10)
import { IsString, IsOptional, IsNumber, IsPositive, IsArray, ValidateNested, IsDateString, Matches, Max } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'

export class ErpOrderDto {
  @ApiProperty({ description: 'ERP 오더번호 (멱등 키)' })
  @IsString()
  erpOrderNo!: string

  @ApiProperty({ description: '제품 코드 (Item.itemCode 매핑)' })
  @IsString()
  productCode!: string

  @ApiProperty({ description: '계획 수량' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Max(999999999999.999)
  @IsPositive()
  planQty!: number

  @ApiProperty({ description: '납기일 (YYYY-MM-DD)' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dueDate!: string

  @ApiPropertyOptional({ description: '우선순위 (HIGH/NORMAL/LOW)', default: 'NORMAL' })
  @IsString()
  @IsOptional()
  priorityCode?: string

  @ApiPropertyOptional({ description: '라인 코드' })
  @IsString()
  @IsOptional()
  lineCode?: string

  @ApiPropertyOptional({ description: '고객사' })
  @IsString()
  @IsOptional()
  customer?: string
}

export class ErpOrdersSyncDto {
  @ApiProperty({ description: '요청 추적 ID (예: ERP-SYNC-20260707-001)' })
  @IsString()
  requestId!: string

  @ApiProperty({ type: [ErpOrderDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ErpOrderDto)
  orders!: ErpOrderDto[]
}

export class ErpItemDto {
  @ApiProperty({ description: '품목 코드' })
  @IsString()
  itemCode!: string

  @ApiProperty({ description: '품목명' })
  @IsString()
  name!: string

  @ApiPropertyOptional({ description: '품목 유형 (PRODUCT/SEMI_PRODUCT/COMPONENT/RAW_MATERIAL)' })
  @IsString()
  @IsOptional()
  itemType?: string

  @ApiPropertyOptional({ description: '단위', default: 'EA' })
  @IsString()
  @IsOptional()
  unit?: string
}

export class ErpItemsSyncDto {
  @ApiProperty({ description: '요청 추적 ID' })
  @IsString()
  requestId!: string

  @ApiProperty({ type: [ErpItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ErpItemDto)
  items!: ErpItemDto[]
}
