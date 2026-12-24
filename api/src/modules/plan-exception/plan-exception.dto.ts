import {IsDateString,IsIn,IsInt,IsOptional,IsString,Matches,MaxLength,Min,MinLength} from 'class-validator'
const EXCEPTION_STATES=['OPEN','IN_PROGRESS','TRACKING_RECORDED','CANCELLED']
const DRAFT_STATES=['DRAFT','WITHDRAWN']
export class CreatePlanExceptionDto{
 @IsString() @Matches(/^[A-Z0-9][A-Z0-9._-]{1,39}$/) code!:string
 @IsString() @MinLength(1) @MaxLength(160) title!:string
 @IsString() @MinLength(1) @MaxLength(4000) causeEvidence!:string
 @IsOptional() @IsString() @MaxLength(4000) description?:string
 @IsOptional() @IsString() @MaxLength(2000) actionText?:string
 @IsString() ownerId!:string
 @IsOptional() @IsDateString() dueAt?:string|null
 @IsOptional() @IsString() productionOrderId?:string
 @IsOptional() @IsString() workOrderId?:string
 @IsOptional() @IsString() alertId?:string
}
export class UpdatePlanExceptionDto{
 @IsInt() @Min(1) revision!:number
 @IsOptional() @IsString() @MinLength(1) @MaxLength(160) title?:string
 @IsOptional() @IsString() @MinLength(1) @MaxLength(4000) causeEvidence?:string
 @IsOptional() @IsString() @MaxLength(4000) description?:string|null
 @IsOptional() @IsString() @MaxLength(2000) actionText?:string|null
 @IsOptional() @IsString() ownerId?:string
 @IsOptional() @IsDateString() dueAt?:string|null
 @IsOptional() @IsIn(EXCEPTION_STATES) status?:string
}
export class CreatePlanControlDraftDto{
 @IsString() @Matches(/^[A-Z0-9][A-Z0-9._-]{1,39}$/) draftCode!:string
 @IsString() @MinLength(1) @MaxLength(160) title!:string
 @IsString() @MinLength(1) @MaxLength(4000) justification!:string
 @IsOptional() @IsDateString() proposedStart?:string|null
 @IsOptional() @IsDateString() proposedEnd?:string|null
 @IsOptional() @IsString() targetWorkOrderId?:string|null
 @IsOptional() @IsString() calendarId?:string|null
 @IsOptional() @IsString() resourceBaselineId?:string|null
}
export class UpdatePlanControlDraftDto{
 @IsInt() @Min(1) revision!:number
 @IsOptional() @IsString() @MinLength(1) @MaxLength(160) title?:string
 @IsOptional() @IsString() @MinLength(1) @MaxLength(4000) justification?:string
 @IsOptional() @IsDateString() proposedStart?:string|null
 @IsOptional() @IsDateString() proposedEnd?:string|null
 @IsOptional() @IsString() targetWorkOrderId?:string|null
 @IsOptional() @IsString() calendarId?:string|null
 @IsOptional() @IsString() resourceBaselineId?:string|null
 @IsOptional() @IsIn(DRAFT_STATES) status?:string
}
