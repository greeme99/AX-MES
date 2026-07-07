import { PartialType, OmitType } from '@nestjs/swagger'
import { CreateMachineDto } from './create-machine.dto'
import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsOptional } from 'class-validator'

export class UpdateMachineDto extends PartialType(OmitType(CreateMachineDto, ['machineCode'] as const)) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean
}
