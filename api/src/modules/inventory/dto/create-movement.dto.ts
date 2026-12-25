// 입출고 등록 요청 DTO — 재고 증감 트랜잭션의 입력 계약
import { IsString, IsOptional, IsNumber, IsPositive, IsEnum, Length, Matches } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'

export enum MovementTypeDto {
  RECEIPT  = 'RECEIPT',
  ISSUE    = 'ISSUE',
  TRANSFER = 'TRANSFER',
  ADJUST   = 'ADJUST',
}

export class CreateMovementDto {
  @ApiPropertyOptional({ description: '동일 요청 재시도용 키 (선택, 1~128자)' })
  @IsString()
  @Length(1, 128)
  @Matches(/\\S/, { message: 'idempotencyKey는 공백이 아닌 문자열이어야 합니다.' })
  @IsOptional()
  idempotencyKey?: string

  @ApiProperty({ description: '품목 ID (Item.id)' })
  @IsString()
  itemId!: string

  @ApiProperty({ description: '저장 위치 코드 (예: WH-01)' })
  @IsString()
  locationCode!: string

  @ApiPropertyOptional({ description: 'LOT 번호' })
  @IsString()
  @IsOptional()
  lotNo?: string

  @ApiProperty({ enum: MovementTypeDto, description: '입출고 유형' })
  @IsEnum(MovementTypeDto)
  movementType!: MovementTypeDto

  @ApiProperty({ description: '수량 (양수, 소수점 이하 최대 3자리)' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  qty!: number

  @ApiPropertyOptional({ description: 'TRANSFER 시 이동 목적지 위치 코드' })
  @IsString()
  @IsOptional()
  targetLocationCode?: string

  @ApiPropertyOptional({ description: '참조 번호 (WO번호, 출하번호 등)' })
  @IsString()
  @IsOptional()
  referenceNo?: string

  @ApiPropertyOptional({ description: '비고' })
  @IsString()
  @IsOptional()
  note?: string

  @ApiPropertyOptional({ description: '등록자' })
  @IsString()
  @IsOptional()
  createdBy?: string
}
