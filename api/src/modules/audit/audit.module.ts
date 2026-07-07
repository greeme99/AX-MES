// 감사로그 모듈 — APP_INTERCEPTOR로 전역 자동 적재
import { Module } from '@nestjs/common'
import { APP_INTERCEPTOR } from '@nestjs/core'
import { AuditController } from './audit.controller'
import { AuditService } from './audit.service'
import { AuditInterceptor } from './audit.interceptor'

@Module({
  controllers: [AuditController],
  providers: [
    AuditService,
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
  exports: [AuditService],
})
export class AuditModule {}
