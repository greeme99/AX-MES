import { IsString, IsOptional, IsEnum, IsDateString, IsNumber, IsPositive } from 'class-validator'
import { ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'

export enum MaintenanceStatusDto {
  REQUESTED   = 'REQUESTED',
  IN_PROGRESS = 'IN_PROGRESS',
  ON_HOLD     = 'ON_HOLD',
  COMPLETED   = 'COMPLETED',
  CANCELLED   = 'CANCELLED',
}

export class UpdateMaintenanceDto {
  @ApiPropertyOptional({ enum: MaintenanceStatusDto })
  @IsEnum(MaintenanceStatusDto)
  @IsOptional()
  status?: MaintenanceStatusDto

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  assignedTo?: string

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  scheduledAt?: string

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startedAt?: string

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  completedAt?: string

  @ApiPropertyOptional({ description: '실제 작업 내용' })
  @IsString()
  @IsOptional()
  workContent?: string

  @ApiPropertyOptional({ description: '사용 부품' })
  @IsString()
  @IsOptional()
  partsUsed?: string

  @ApiPropertyOptional({ description: '다운타임 (분)' })
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  @IsOptional()
  downtime?: number

  @ApiPropertyOptional({ description: '비용' })
  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  cost?: number
}
