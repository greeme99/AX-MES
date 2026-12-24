import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator'
export class CreateInspectionMappingDto {
  @IsString() itemId!: string
  @IsString() routingStepId!: string
  @IsIn(['INCOMING','IN_PROCESS','FINAL','OUTGOING']) inspectionType!: 'INCOMING'|'IN_PROCESS'|'FINAL'|'OUTGOING'
  @IsString() @Matches(/^[A-Z0-9][A-Z0-9._-]{0,63}$/) inspectionItemCode!: string
  @IsString() @MinLength(1) @MaxLength(100) inspectionItemName!: string
  @IsString() @Matches(/^[A-Z][A-Z0-9._-]{0,15}$/) unitCode!: string
  @IsString() @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/) version!: string
  @IsOptional() @IsDateString() effectiveFrom?: string
  @IsOptional() @IsDateString() effectiveTo?: string
}
export class UpdateInspectionMappingDto {
  @IsInt() @Min(1) revision!: number
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) inspectionItemName?: string
  @IsOptional() @IsString() @Matches(/^[A-Z][A-Z0-9._-]{0,15}$/) unitCode?: string
  @IsOptional() @IsDateString() effectiveFrom?: string | null
  @IsOptional() @IsDateString() effectiveTo?: string | null
}
export class AssignMappingReviewerDto { @IsInt() @Min(1) revision!: number; @IsString() reviewerId!: string }
export class SetInspectionMappingActiveDto { @IsInt() @Min(1) revision!: number; @IsBoolean() isActive!: boolean }
