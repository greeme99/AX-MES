import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsInt, IsOptional, IsString, IsUUID, Matches, Min } from 'class-validator'
import { Type } from 'class-transformer'

export class ReportResultDto {
  @ApiPropertyOptional({ description: '신규 파일럿 MES 생산 LOT의 불변 ID' })
  @IsOptional()
  @IsString()
  productionLotId?: string

  @ApiProperty({ description: '같은 제출 의도의 네트워크 재시도에서 재사용하는 UUID' })
  @IsUUID()
  submissionKey: string

  @ApiProperty({ description: '별도 배지·PIN 검증 API의 일회성 증명' })
  @IsString() @Matches(/^[A-Za-z0-9_-]{40,80}$/)
  badgeProof: string

  @ApiProperty({ example: 100, description: '양품 수량' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  goodQty: number

  @ApiPropertyOptional({ example: 2, default: 0, description: '불량 수량' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  defectQty?: number

  @ApiPropertyOptional({ example: 'SCRATCH', description: '불량 코드' })
  @IsOptional()
  @IsString()
  defectCode?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string
}
