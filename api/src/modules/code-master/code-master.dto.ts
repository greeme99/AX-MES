import { IsBoolean, IsDateString, IsInt, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator'
export const CODE_MASTER_DOMAINS = ['PROD_CATEGORY', 'PROD_COMMON', 'SYS_COMMON'] as const
export class CreateCodeMasterDto {
  @IsString() domainKey!: string
  @IsString() @Matches(/^[A-Z0-9][A-Z0-9._-]{0,63}$/) code!: string
  @IsString() @MinLength(1) @MaxLength(80) name!: string
  @IsOptional() @IsString() @MaxLength(500) description?: string
  @IsOptional() @IsInt() @Min(0) sortOrder?: number
  @IsOptional() @IsDateString() effectiveFrom?: string
  @IsOptional() @IsDateString() effectiveTo?: string
}
export class UpdateCodeMasterDto {
  @IsInt() @Min(1) revision!: number
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) name?: string
  @IsOptional() @IsString() @MaxLength(500) description?: string | null
  @IsOptional() @IsInt() @Min(0) sortOrder?: number
  @IsOptional() @IsDateString() effectiveFrom?: string | null
  @IsOptional() @IsDateString() effectiveTo?: string | null
}
export class SetCodeMasterActiveDto { @IsInt() @Min(1) revision!: number; @IsBoolean() isActive!: boolean }
