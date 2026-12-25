import { EquipmentItemReferenceKind } from '@prisma/client'
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator'

export class CreateEquipmentItemReferenceDto {
  @IsString() @IsNotEmpty() machineId!: string
  @IsString() @IsNotEmpty() itemId!: string
  @IsEnum(EquipmentItemReferenceKind) kind!: EquipmentItemReferenceKind
  @IsOptional() @IsString() @IsNotEmpty() maintenanceRequestId?: string
  @IsOptional() @IsString() @MaxLength(1000) note?: string
}

export class UpdateEquipmentItemReferenceDto {
  @IsInt() @Min(1) revision!: number
  @IsOptional() @IsString() @MaxLength(1000) note?: string | null
  @IsOptional() @IsBoolean() isActive?: boolean
}
