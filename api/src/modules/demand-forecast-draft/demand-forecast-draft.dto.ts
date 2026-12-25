import {IsDateString,IsInt,IsNumber,IsOptional,IsString,Matches,Max,MaxLength,Min,MinLength} from 'class-validator'
export class CreateForecastModelDraftDto{
 @IsString() @Matches(/^[A-Z0-9][A-Z0-9._-]{1,39}$/) code!:string
 @IsString() @MinLength(1) @MaxLength(160) name!:string
 @IsOptional() @IsString() @MaxLength(2000) description?:string
}
export class CreateForecastSnapshotDraftDto{
 @IsString() @Matches(/^[A-Z0-9][A-Z0-9._-]{1,39}$/) code!:string
 @IsString() itemId!:string
 @IsInt() @Min(2000) @Max(2100) targetYear!:number
 @IsInt() @Min(1) @Max(53) targetWeek!:number
 @IsNumber({maxDecimalPlaces:3}) @Min(0) quantity!:number
 @IsString() @MinLength(1) @MaxLength(12) unit!:string
 @IsDateString() asOfAt!:string
 @IsString() @MinLength(1) @MaxLength(2000) sourceNote!:string
}
export class WithdrawForecastSnapshotDraftDto{
 @IsInt() @Min(1) revision!:number
}
