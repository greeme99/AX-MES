import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, Matches } from 'class-validator'
export class CreateCalendarDto {
 @IsString() @Matches(/^[A-Z0-9][A-Z0-9._-]{1,39}$/) code!:string
 @IsString() @MinLength(1) @MaxLength(100) name!:string
 @IsString() @MaxLength(64) timeZone!:string
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) validFrom?:string
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) validTo?:string
}
export class UpdateCalendarDto {
 @IsInt() @Min(1) revision!:number
 @IsOptional() @IsString() @MinLength(1) @MaxLength(100) name?:string
 @IsOptional() @IsString() @MaxLength(64) timeZone?:string
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) validFrom?:string|null
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) validTo?:string|null
 @IsOptional() @IsBoolean() isActive?:boolean
}
export class CreateCalendarDayDto {
 @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) workDate!:string
 @IsBoolean() isWorkingDay!:boolean
 @IsOptional() @IsString() @MaxLength(500) note?:string
}
export class UpdateCalendarDayDto {
 @IsInt() @Min(1) revision!:number
 @IsOptional() @IsBoolean() isWorkingDay?:boolean
 @IsOptional() @IsString() @MaxLength(500) note?:string|null
}
export class CalendarIntervalDto {
 @IsInt() @Min(1) sequence!:number
 @IsOptional() @IsString() @MaxLength(100) label?:string
 @IsInt() @Min(0) @Max(1439) startMinute!:number
 @IsInt() @Min(0) @Max(1439) endMinute!:number
 @IsBoolean() endsNextDay!:boolean
}
export class UpdateCalendarIntervalDto extends CalendarIntervalDto {
 @IsInt() @Min(1) revision!:number
 @IsOptional() @IsBoolean() isActive?:boolean
}
export class CreateResourceBaselineDto {
 @IsString() @Matches(/^[A-Z0-9][A-Z0-9._-]{1,39}$/) code!:string
 @IsString() @MinLength(1) @MaxLength(120) name!:string
 @IsIn(['WORK_CENTER','MACHINE','OPERATOR']) resourceKind!:string
 @IsOptional() @IsString() workCenterId?:string
 @IsOptional() @IsString() machineId?:string
 @IsOptional() @IsString() operatorId?:string
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) effectiveFrom?:string
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) effectiveTo?:string
}
export class UpdateResourceBaselineDto {
 @IsInt() @Min(1) revision!:number
 @IsOptional() @IsString() @MinLength(1) @MaxLength(120) name?:string
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) effectiveFrom?:string|null
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) effectiveTo?:string|null
 @IsOptional() @IsBoolean() isActive?:boolean
}
