import { IsDateString, IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator'
const CASE_STATES = ['OPEN','IN_PROGRESS','BLOCKED','TRACKING_COMPLETE','CANCELLED']
const ACTIVITY_STATES = ['OPEN','IN_PROGRESS','BLOCKED','DONE','CANCELLED']
export class CreateImprovementCaseDto {
 @IsString() @MinLength(2) @MaxLength(40) caseCode!: string
 @IsString() @MinLength(1) @MaxLength(160) title!: string
 @IsOptional() @IsString() @MaxLength(4000) description?: string
 @IsString() workCenterId!: string
 @IsString() ownerId!: string
 @IsOptional() @IsDateString() dueAt?: string | null
 @IsOptional() @IsString() sourceNcrId?: string | null
 @IsOptional() @IsString() evidenceDocumentId?: string | null
}
export class UpdateImprovementCaseDto {
 @IsInt() @Min(1) revision!: number
 @IsOptional() @IsString() @MinLength(1) @MaxLength(160) title?: string
 @IsOptional() @IsString() @MaxLength(4000) description?: string | null
 @IsOptional() @IsString() ownerId?: string
 @IsOptional() @IsDateString() dueAt?: string | null
 @IsOptional() @IsString() evidenceDocumentId?: string | null
 @IsOptional() @IsIn(CASE_STATES) status?: string
}
export class CreateImprovementActivityDto {
 @IsString() @MinLength(2) @MaxLength(40) activityCode!: string
 @IsString() @MinLength(1) @MaxLength(160) title!: string
 @IsOptional() @IsString() @MaxLength(4000) description?: string
 @IsString() ownerId!: string
 @IsOptional() @IsDateString() dueAt?: string | null
 @IsOptional() @IsString() evidenceDocumentId?: string | null
}
export class UpdateImprovementActivityDto {
 @IsInt() @Min(1) revision!: number
 @IsOptional() @IsString() @MinLength(1) @MaxLength(160) title?: string
 @IsOptional() @IsString() @MaxLength(4000) description?: string | null
 @IsOptional() @IsString() ownerId?: string
 @IsOptional() @IsDateString() dueAt?: string | null
 @IsOptional() @IsString() evidenceDocumentId?: string | null
 @IsOptional() @IsIn(ACTIVITY_STATES) status?: string
}

export class CreateLineAuditObservationDraftDto {
 @IsString() @MinLength(2) @MaxLength(40) observationCode!: string
 @IsString() @MinLength(1) @MaxLength(240) question!: string
 @IsString() @MinLength(1) @MaxLength(4000) observation!: string
 @IsString() workCenterId!: string
 @IsString() ownerId!: string
 @IsOptional() @IsString() evidenceDocumentId?: string | null
}

export class UpdateLineAuditObservationDraftDto {
 @IsInt() @Min(1) revision!: number
 @IsOptional() @IsString() @MinLength(1) @MaxLength(240) question?: string
 @IsOptional() @IsString() @MinLength(1) @MaxLength(4000) observation?: string
 @IsOptional() @IsString() ownerId?: string
 @IsOptional() @IsString() evidenceDocumentId?: string | null
}
