// 배지 PIN 발급·변경·검증 요청을 검증한다.
import { ApiProperty } from '@nestjs/swagger'
import { IsString, Matches, MaxLength } from 'class-validator'

const pinRule = /^\d{6,12}$/
export class ResetBadgePinDto {
  @ApiProperty() @IsString() @Matches(pinRule)
  temporaryPin: string
}
export class ChangeBadgePinDto {
  @ApiProperty() @IsString() @MaxLength(20)
  employeeNo: string
  @ApiProperty() @IsString() @Matches(pinRule)
  currentPin: string
  @ApiProperty() @IsString() @Matches(pinRule)
  newPin: string
}
export class VerifyBadgeDto {
  @ApiProperty() @IsString() @MaxLength(20)
  employeeNo: string
  @ApiProperty() @IsString() @Matches(pinRule)
  pin: string
  @ApiProperty() @IsString()
  operationId: string
}
