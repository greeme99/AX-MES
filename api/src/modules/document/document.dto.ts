import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsEnum, IsOptional, IsString, IsDateString } from 'class-validator'
import { Type } from 'class-transformer'

export enum DocumentType {
  SOP                = 'SOP',
  WORK_INSTRUCTION   = 'WORK_INSTRUCTION',
  QUALITY_PLAN       = 'QUALITY_PLAN',
  SAFETY             = 'SAFETY',
  MAINTENANCE_MANUAL = 'MAINTENANCE_MANUAL',
  FORM               = 'FORM',
  OTHER              = 'OTHER',
}

export enum DocumentStatus {
  DRAFT    = 'DRAFT',
  REVIEW   = 'REVIEW',
  APPROVED = 'APPROVED',
  OBSOLETE = 'OBSOLETE',
}

export class CreateDocumentDto {
  @IsString()
  title: string

  @IsEnum(DocumentType)
  type: DocumentType

  @IsOptional() @IsEnum(DocumentStatus)
  status?: DocumentStatus

  @IsOptional() @IsString()
  version?: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsString()
  workCenterId?: string

  @IsOptional() @IsString()
  itemId?: string

  @IsOptional() @IsString()
  machineId?: string

  @IsOptional() @IsString()
  authorId?: string

  @IsOptional() @IsDateString()
  effectiveAt?: string

  @IsOptional() @IsDateString()
  expiresAt?: string
}

export class UpdateDocumentDto {
  @IsOptional() @IsString()
  title?: string

  @IsOptional() @IsEnum(DocumentStatus)
  status?: DocumentStatus

  @IsOptional() @IsString()
  version?: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsString()
  approvedById?: string

  @IsOptional() @IsDateString()
  approvedAt?: string

  @IsOptional() @IsDateString()
  effectiveAt?: string

  @IsOptional() @IsDateString()
  expiresAt?: string
}

export class QueryDocumentDto {
  @ApiPropertyOptional()
  @IsOptional() @IsString()
  type?: string

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  status?: string

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  workCenterId?: string

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  itemId?: string

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  q?: string          // 제목 키워드 검색

  @ApiPropertyOptional()
  @IsOptional() @Type(() => Number)
  page?: number

  @ApiPropertyOptional()
  @IsOptional() @Type(() => Number)
  limit?: number
}
