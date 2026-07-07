import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator'
import { Type } from 'class-transformer'

export class CreateWorkCenterDto {
  @ApiProperty({ example: 'WC-SMT', description: '작업장 코드 (유니크)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code: string

  @ApiProperty({ example: 'SMT 라인' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string

  @ApiPropertyOptional({ example: 2, default: 1, description: '동시 작업 가능 수' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  capacity?: number
}
