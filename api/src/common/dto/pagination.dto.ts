import { ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsInt, IsOptional, IsString, Min, Max } from 'class-validator'

export class PaginationDto {
  @ApiPropertyOptional({ default: 1, description: '페이지 번호' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1

  @ApiPropertyOptional({ default: 20, description: '페이지 크기 (max 100)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20

  @ApiPropertyOptional({ description: '검색어 (이름/코드)' })
  @IsOptional()
  @IsString()
  search?: string

  get skip(): number {
    return (this.page - 1) * this.limit
  }
}
