import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { ConfigModule } from '@nestjs/config'
import { AxJwtGuard } from './modules/auth/guards/ax-jwt.guard'
import { TerminusModule } from '@nestjs/terminus'
import { PrismaModule } from './prisma/prisma.module'
import { OutboxModule } from './common/outbox/outbox.module'
import { PlmIntegrationModule } from './modules/plm-integration/plm-integration.module'
import { HealthController } from './health/health.controller'
// ── 기준정보 모듈 (Step 2 – 2순위) ──────────────
import { ItemModule } from './modules/item/item.module'
import { WorkCenterModule } from './modules/work-center/work-center.module'
import { MachineModule } from './modules/machine/machine.module'
import { WorkOrderModule } from './modules/work-order/work-order.module'
import { OperationModule } from './modules/operation/operation.module'
import { KpiModule }       from './modules/kpi/kpi.module'
import { PlaybookModule } from './modules/playbook/playbook.module'
import { OperatorModule }    from './modules/operator/operator.module'
import { InspectionModule }  from './modules/inspection/inspection.module'
import { AlarmModule }       from './modules/alarm/alarm.module'
import { NcrModule }         from './modules/ncr/ncr.module'
import { MaterialInputModule }  from './modules/material-input/material-input.module'
import { MaintenanceModule }    from './modules/maintenance/maintenance.module'
import { AuthModule }            from './modules/auth/auth.module'
import { DocumentModule }        from './modules/document/document.module'
import { AiModule }              from './modules/ai/ai.module'
import { ShipmentModule }        from './modules/shipment/shipment.module'
import { BomModule }             from './modules/bom/bom.module'
import { RoutingModule }         from './modules/routing/routing.module'
import { InventoryModule }       from './modules/inventory/inventory.module'
import { AuditModule }           from './modules/audit/audit.module'
import { ProductionOrderModule } from './modules/production-order/production-order.module'
import { IntegrationModule }     from './modules/integration/integration.module'
import { CodeMasterModule } from './modules/code-master/code-master.module'
import { InspectionMappingModule } from './modules/inspection-mapping/inspection-mapping.module'
import { QualityImprovementModule } from './modules/quality-improvement/quality-improvement.module'
import { PlanningMasterModule } from './modules/planning-master/planning-master.module'
import { PlanExceptionModule } from './modules/plan-exception/plan-exception.module'
import { DemandForecastDraftModule } from './modules/demand-forecast-draft/demand-forecast-draft.module'

@Module({
  imports: [
    // ── 환경변수 ────────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),

    // ── DB ─────────────────────────────────────
    PrismaModule,
    OutboxModule,
    PlmIntegrationModule,

    // ── Health check ────────────────────────────
    TerminusModule,

    // ── 기준정보 (MRM) ────────────────────────
    ItemModule,
    WorkCenterModule,
    MachineModule,

    // ── 생산 실행 ─────────────────────────────
    WorkOrderModule,
    OperationModule,

    // ── 작업자 (기준정보) ─────────────────────
    OperatorModule,

    // ── 품질검사 (Step 2) ────────────────────
    InspectionModule,

    // ── 알람 & 예외 플로우 (Step 2) ─────────
    AlarmModule,

    // ── NCR / Hold 프로세스 (Step 2) ─────────
    NcrModule,

    // ── 자재투입 관리 (Step 2) ────────────────
    MaterialInputModule,

    // ── 유지보수 관리 PM (Step 3) ─────────────
    MaintenanceModule,

    // ── RBAC 인증/권한 (Step 3) ───────────────
    AuthModule,

    // ── 문서 관리 (Step 3-E) ──────────────────
    DocumentModule,

    // ── AI 품질예측 (Step 4-A) ────────────────────
    AiModule,

    // ── 물류·출하 (Step 3-H) ────────────────────
    ShipmentModule,

    // ── 제조설계 BOM / Routing (Step 3-I) ────────
    BomModule,
    RoutingModule,

    // ── 재고/WIP (Phase A — 명세서 v2 BE-05) ─────
    InventoryModule,

    // ── 감사로그 (Phase A — TB_AUDIT_LOG) ────────
    AuditModule,

    // ── 생산오더 + ERP 연계 (Phase B) ────────────
    ProductionOrderModule,
    IntegrationModule,
    CodeMasterModule,
    InspectionMappingModule,
    QualityImprovementModule,
    PlanningMasterModule,
    PlanExceptionModule,
    DemandForecastDraftModule,

    // ── 실시간 KPI (Step 2 4순위) ─────────────
    KpiModule,

    // ── 플레이북 진도 ─────────────────────────
    PlaybookModule,
  ],
  controllers: [HealthController],
  providers: [
    // 플랫폼 표준 인증 Guard 글로벌 적용 (WP2-b — AUTH_MODE로 legacy/dual/oidc 전환)
    { provide: APP_GUARD, useClass: AxJwtGuard },
  ],
})
export class AppModule {}
