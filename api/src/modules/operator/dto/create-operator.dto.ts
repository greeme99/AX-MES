import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsNotEmpty, IsOptional, IsArray, MaxLength, MinLength } from 'class-validator'

export class CreateOperatorDto {
  @ApiProperty({ example: 'EMP-001', description: '사번 (고유)' })
  @IsString() @IsNotEmpty() @MaxLength(20)
  employeeNo: string

  @ApiProperty({ example: '홍길동', description: '이름' })
  @IsString() @IsNotEmpty() @MaxLength(50)
  name: string

  @ApiPropertyOptional({ example: 'SMT 1라인', description: '소속 부서 / 라인' })
  @IsOptional() @IsString() @MaxLength(100)
  department?: string

  @ApiPropertyOptional({ example: ['SMT', 'AOI', 'REFLOW'], description: '보유 스킬 코드 목록' })
  @IsOptional() @IsArray() @IsString({ each: true })
  skills?: string[]
}
