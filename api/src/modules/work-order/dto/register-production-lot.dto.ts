import { IsNotEmpty, IsString, MaxLength } from 'class-validator'

export class RegisterProductionLotDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  lotNo!: string
}
