// 설비 이벤트 수신 DTO — SCADA/PLC 어댑터 페이로드 계약 (MES_API_명세_상세본 §7.3)
import { IsString, IsOptional, IsIn } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

export class CreateMachineEventDto {
  @ApiProperty({ description: '설비 코드 (Machine.machineCode)' })
  @IsString()
  machineCode!: string

  @ApiProperty({ enum: ['STATUS', 'ALARM', 'SENSOR'], description: '이벤트 유형' })
  @IsIn(['STATUS', 'ALARM', 'SENSOR'])
  eventType!: 'STATUS' | 'ALARM' | 'SENSOR'

  @ApiPropertyOptional({ description: '이벤트 코드 (STATUS: RUN/IDLE/DOWN/PM/SETUP, ALARM: ALM-xxx)' })
  @IsString()
  @IsOptional()
  eventCode?: string

  @ApiPropertyOptional({ description: '이벤트 값 (센서 측정치 등)' })
  @IsString()
  @IsOptional()
  eventValue?: string

  @ApiPropertyOptional({ enum: ['INFO', 'WARN', 'CRITICAL'], description: '심각도' })
  @IsIn(['INFO', 'WARN', 'CRITICAL'])
  @IsOptional()
  severity?: 'INFO' | 'WARN' | 'CRITICAL'

  @ApiPropertyOptional({ description: '발생 시각 ISO (기본: 수신 시각)' })
  @IsString()
  @IsOptional()
  occurredAt?: string
}
