import { IsString, Length } from 'class-validator'
export class CreateShipmentHoldDto {
  @IsString() workOrderId!: string
  @IsString() inspectionId!: string
  @IsString() @Length(5, 1000) reason!: string
}
export class ReleaseShipmentHoldDto {
  @IsString() @Length(5, 1000) reason!: string
}
