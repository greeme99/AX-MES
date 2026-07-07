import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ItemType } from '@prisma/client'
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'

export class CreateItemDto {
  @ApiProperty({ example: 'FG-A001', description: '품목코드 (유니크)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  itemCode: string

  @ApiProperty({ example: '전자모듈 A형' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string

  @ApiPropertyOptional({ example: 'Electronic Module Type A' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nameEn?: string

  @ApiProperty({ enum: ItemType, example: ItemType.PRODUCT })
  @IsEnum(ItemType)
  itemType: ItemType

  @ApiPropertyOptional({ example: 'EA', default: 'EA' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  unit?: string

  @ApiPropertyOptional({ example: 'A' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  revision?: string

  @ApiPropertyOptional({ example: 'DWG-001' })
  @IsOptional()
  @IsString()
  drawingNo?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string
}
