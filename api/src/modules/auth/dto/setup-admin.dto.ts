import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator'
export class SetupAdminDto {
  @IsString() @IsNotEmpty() @MaxLength(120)
  username!: string
  @IsString() @MinLength(12) @MaxLength(256)
  password!: string
  @IsString() @IsNotEmpty() @MaxLength(120)
  name!: string
  @IsEmail() @MaxLength(254)
  email!: string
}
