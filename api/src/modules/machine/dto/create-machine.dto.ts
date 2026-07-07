import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'

export class CreateMachineDto {
  @ApiProperty({ example: 'M-SMT-01', description: '설비 코드 (유니크)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  machineCode: string

  @ApiProperty({ example: 'SMT 기계 #1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string

  @ApiProperty({ description: 'WorkCenter CUID' })
  @IsString()
  @IsNotEmpty()
  workCenterId: string

  @ApiPropertyOptional({ example: 'FUJI NXT-III' })
  @IsOptional()
  @IsString()
  model?: string

  @ApiPropertyOptional({ example: 'FUJI CORPORATION' })
  @IsOptional()
  @IsString()
  manufacturer?: string

  @ApiPropertyOptional({ example: '2022-03-15' })
  @IsOptional()
  @IsDateString()
  installDate?: string
}
