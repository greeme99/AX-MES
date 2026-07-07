import { IsString, IsEmail, IsOptional, MinLength } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

export class CreateUserDto {
  @ApiProperty()
  @IsString()
  username!: string

  @ApiProperty()
  @IsEmail()
  email!: string

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  password!: string

  @ApiProperty()
  @IsString()
  name!: string

  @ApiProperty({ description: '역할 ID' })
  @IsString()
  roleId!: string

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  department?: string

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  operatorId?: string
}
