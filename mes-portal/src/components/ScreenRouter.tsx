// ─────────────────────────────────────────────────────────────
// ScreenRouter – screenId → 실제 화면 컴포넌트 매핑
// category/page.tsx에서 ?screen=xxx 쿼리 파라미터로 호출
// ─────────────────────────────────────────────────────────────
'use client'

import { lazy, Suspense } from 'react'
import DetailPlaceholder from '@/components/DetailPlaceholder'

// lazy import — 필요한 화면만 번들 로드
const WorkOrderScreen     = lazy(() => import('@/components/screens/WorkOrderScreen'))
const OperationScreen     = lazy(() => import('@/components/screens/OperationScreen'))
const MachineScreen       = lazy(() => import('@/components/screens/MachineScreen'))
const EquipmentMasterScreen = lazy(() => import('@/components/screens/EquipmentMasterScreen'))
const EquipmentItemReferenceScreen = lazy(() => import('@/components/screens/EquipmentItemReferenceScreen'))
const SparePartsStockScreen = lazy(() => import('@/components/screens/SparePartsStockScreen'))
const MachineEventScreen = lazy(() => import('@/components/screens/MachineEventScreen'))
const ObservedRuntimeScreen = lazy(() => import('@/components/screens/ObservedRuntimeScreen'))
const MachineDowntimeScreen = lazy(() => import('@/components/screens/MachineDowntimeScreen'))
const ItemScreen          = lazy(() => import('@/components/screens/ItemScreen'))
const ProductionDashboard = lazy(() => import('@/components/screens/ProductionDashboard'))
const WorkCenterScreen         = lazy(() => import('@/components/screens/WorkCenterScreen'))
const OperatorScreen           = lazy(() => import('@/components/screens/OperatorScreen'))
const OperatorSkillScreen       = lazy(() => import('@/components/screens/OperatorSkillScreen'))
const QualityInspectionScreen  = lazy(() => import('@/components/screens/QualityInspectionScreen'))
const InspectionMonitoringScreen = lazy(() => import('@/components/screens/InspectionMonitoringScreen'))
const TraceabilityScreen        = lazy(() => import('@/components/screens/TraceabilityScreen'))
const AlarmScreen               = lazy(() => import('@/components/screens/AlarmScreen'))
const NcrScreen                 = lazy(() => import('@/components/screens/NcrScreen'))
const ShipmentHoldScreen = lazy(() => import('@/components/screens/ShipmentHoldScreen'))
const MaterialInputScreen       = lazy(() => import('@/components/screens/MaterialInputScreen'))
const MaintenanceScreen         = lazy(() => import('@/components/screens/MaintenanceScreen'))
const UserManagementScreen      = lazy(() => import('@/components/screens/UserManagementScreen'))
const DocumentScreen            = lazy(() => import('@/components/screens/DocumentScreen'))
const AiQualityScreen           = lazy(() => import('@/components/screens/AiQualityScreen'))
const ProductionPlanScreen      = lazy(() => import('@/components/screens/ProductionPlanScreen'))
const TactTimeScreen            = lazy(() => import('@/components/screens/TactTimeScreen'))
const ProductionAnalysisScreen  = lazy(() => import('@/components/screens/ProductionAnalysisScreen'))
const LeadTimeScreen = lazy(() => import('@/components/screens/LeadTimeScreen'))
const ShipmentScreen            = lazy(() => import('@/components/screens/ShipmentScreen'))
const LogisticsMoveScreen       = lazy(() => import('@/components/screens/LogisticsMoveScreen'))
const BomDesignScreen           = lazy(() => import('@/components/screens/BomDesignScreen'))
const ProcessStandardScreen     = lazy(() => import('@/components/screens/ProcessStandardScreen'))
const DemandForecastScreen      = lazy(() => import('@/components/screens/DemandForecastScreen'))
const ForecastSnapshotDraftScreen = lazy(() => import('@/components/screens/ForecastSnapshotDraftScreen'))
const InventoryScreen           = lazy(() => import('@/components/screens/InventoryScreen'))
const SemiProductStockScreen      = lazy(() => import('@/components/screens/SemiProductStockScreen'))
const MaterialClassificationScreen = lazy(() => import('@/components/screens/MaterialClassificationScreen'))
const ProductionOrderScreen     = lazy(() => import('@/components/screens/ProductionOrderScreen'))
const CodeMasterScreen = lazy(() => import('@/components/screens/CodeMasterScreen'))
const InspectionMappingScreen = lazy(() => import('@/components/screens/InspectionMappingScreen'))
const QualityImprovementScreen = lazy(() => import('@/components/screens/QualityImprovementScreen'))
const LineAuditObservationScreen = lazy(() => import('@/components/screens/LineAuditObservationScreen'))
const PlanningMasterScreen = lazy(() => import('@/components/screens/PlanningMasterScreen'))
const PlanExceptionScreen = lazy(() => import('@/components/screens/PlanExceptionScreen'))
const ResourceOperationsScreen = lazy(() => import('@/components/screens/ResourceOperationsScreen'))
const SystemStatusScreen = lazy(() => import('@/components/screens/SystemStatusScreen'))

// screenId → 컴포넌트 매핑 테이블
// menu-data.ts의 item.id 와 1:1 매핑 — 새 화면 추가 시 여기에만 등록
const SCREEN_MAP: Record<string, React.ComponentType> = {

  // ── 생산 > 생산실행(MES) ───────────────────────
  'mes-wo-001':   WorkOrderScreen,     // 작업지시 관리
  'mes-op-001':   OperationScreen,     // 공정실적 입력
  'mes-db-001':   ProductionDashboard, // 생산현황 대시보드

  // ── 설비 > 설비현황(MES) ───────────────────────
  'mes-mc-001':   MachineScreen,       // 설비 현황판
  'eqp-050':      EquipmentMasterScreen, // 설비 기준정보
  'mrm-010':      EquipmentMasterScreen, // 장비 기준정보 (Machine contract)
  'mrm-011':      () => <EquipmentItemReferenceScreen kind="JIG" />,
  'mrm-012':      () => <EquipmentItemReferenceScreen kind="SPARE_PART" />,
  'eqp-010':      SparePartsStockScreen, // 기준 연결된 예비부품의 위치·LOT별 실제 재고 조회
  'prod-031':     MachineEventScreen, // 저장된 설비 이벤트만

  // ── MRM > 기준정보(MES) ────────────────────────
  'mes-item-001':  ItemScreen,          // 품목 마스터
  'mes-wc-001':    WorkCenterScreen,    // 작업장 관리
  'mes-op-wc-001': OperatorScreen,      // 작업자 관리
  'mrm-004':      OperatorSkillScreen, // 기록된 skill 태그 조회 (자격 인증 아님)
  'mrm-013':      MaintenanceScreen, // 기존 PM/BM 유지보수 화면 alias
  'prod-050': () => <CodeMasterScreen domainKey="PROD_CATEGORY" />,
  'prod-052': () => <CodeMasterScreen domainKey="PROD_COMMON" />,
  'sys-cfg-002': () => <CodeMasterScreen />,
  'qa-070': InspectionMappingScreen,
  'mfgq-021': () => <QualityImprovementScreen mode="cases" />,
  'mfgq-020': LineAuditObservationScreen,
  'mfgq-024': () => <QualityImprovementScreen mode="activities" />,
  'mfgq-014': ShipmentHoldScreen, // explicit internal HOLD register; not a dispatch gate,
  'qa-060': () => <QualityImprovementScreen mode="mine" />,
  'qa-061': () => <QualityImprovementScreen mode="summary" />,
  'mrm-030': () => <PlanningMasterScreen mode="calendar" />,
  'prod-002': () => <PlanningMasterScreen mode="resources" />,
  'prod-003': () => <PlanExceptionScreen mode="control" />,
  'prod-004': () => <PlanExceptionScreen mode="problems" />,
  'mrm-042': ResourceOperationsScreen, // 자원/달력/WO가 연결된 조정 초안의 읽기 전용 근거 조회
  'mrm-040': SystemStatusScreen, // 모드/세션/API ping 진단만; 설정 변경 없음

  // ── Step 2: 품질검사 ──────────────────────────────
  'mfgq-001':  QualityInspectionScreen,  // 공정검사
  'mfgq-002':  QualityInspectionScreen,  // 공정품질 현황
  'mfgq-010':  () => <QualityInspectionScreen inspectionType="OUTGOING" />, // 출하검사 실시
  'mfgq-003':  () => <ProductionAnalysisScreen processQuality />, // 최종공정 불량률
  'mfgq-012':  () => <TraceabilityScreen inspectionOnly />, // LOT 검사결과 조회
  'mfgq-030':  () => <InspectionMonitoringScreen screenId="qa-002" />, // qa-002와 동일 기능 alias
  'qa-020':    () => <TraceabilityScreen modelSearch />, // 모델 품목의 최근 다중 LOT/WO 계보 검색
  'qa-031':    () => <InspectionMonitoringScreen screenId="qa-031" />, // INCOMING 검사기록. 실입고 전표는 아님
  'qa-002':    () => <InspectionMonitoringScreen screenId="qa-002" />,
  'qa-003':    () => <InspectionMonitoringScreen screenId="qa-003" />,
  'mfgq-031':  () => <InspectionMonitoringScreen screenId="mfgq-031" />, // 출하검사 집계, 출하 승인 아님

  // ── Step 2: 알람 & 예외 ────────────────────────────
  'mes-alarm-001': AlarmScreen,          // 알람 & 예외 현황

  // ── Step 2: NCR / Hold ──────────────────────────────
  'mes-ncr-001':   NcrScreen,            // 부적합/NCR 관리
  'mfgq-ncr-001':  NcrScreen,            // 품질 > NCR
  'mfgq-013':      () => <NcrScreen reworkOnly />, // REWORK NCR와 연결 가능한 재작업 WO 조회/연계

  // ── Step 2: 자재투입 관리 ─────────────────────────────
  'mes-mat-001': MaterialInputScreen,   // 자재투입 관리
  'mrm-mat-001': MaterialInputScreen,   // 기준정보 > 자재투입 현황

  // ── Step 3: 유지보수 관리(PM) ─────────────────────────
  'eqp-002':     MaintenanceScreen,     // 설비 > PM 관리
  'eqp-004':     MaintenanceScreen,     // 설비 > BM(사후보전) 관리
  'mes-pm-001':  MaintenanceScreen,     // MES > PM 관리

  // ── Step 3: RBAC 사용자/권한 관리 ─────────────────────
  'sys-user-001': UserManagementScreen, // 시스템 > 사용자 관리
  'sys-role-001': () => <UserManagementScreen initialTab="roles" />, // 시스템 > 역할/권한 관리

  // ── Step 3-E: 문서 관리 ────────────────────────────
  'sys-doc-001': DocumentScreen,  // 문서 관리 (SOP/작업표준)
  'mes-doc-001': DocumentScreen,  // 생산 > 문서 관리

  // ── Step 4-A: AI 품질예측 ─────────────────────────
  'ai-quality-001': AiQualityScreen,  // AI 품질예측 대시보드

  // ── Step 2: LOT Traceability ───────────────────────
  'trace-001':     TraceabilityScreen,   // LOT 계보 추적
  'mes-trace-001': TraceabilityScreen,   // 트레이서빌리티 (MES 메뉴)
  'eqp-040':       TraceabilityScreen,   // Traceability > LOT 계보 추적

  // ── Step 3-G: 생산계획 / Tact Time / 실적분석 ─────────────
  'prod-010':     ProductionPlanScreen,     // 생산계획 조회
  'prod-011':     () => <ProductionPlanScreen componentsOnly />, // 부품/반제품 실제 WO 계획 조회
  'prod-020':     TactTimeScreen,           // Tact Time 관리
  'prod-021':     () => <TactTimeScreen initialMode="analysis" />,           // Tact Time 실적분석
  'prod-030':     ProductionAnalysisScreen, // 실적분석
  'prod-032':     () => <ProductionAnalysisScreen lossOnly />, // 최종공정 실적 기반 불량수량 유실 분석
  'prod-034':     TraceabilityScreen, // LOT/WO/공정/실적 기반 생산이력
  'prod-041':     LeadTimeScreen, // WO 계획 기간/실제 시작·완료 이력 기반 Lead Time
  'prod-033':     () => <MachineDowntimeScreen mode="line-stop" />, // 설비 DOWN 상태 로그 기반 Line Stop
  'eqp-022':      () => <MachineDowntimeScreen mode="equipment-downtime" />, // 설비 DOWN 시각/사유 기반 유실 분석

  // ── 기존 메뉴 중 가장 근접한 화면으로 연결 ────────
  'eqp-020':      MachineScreen,       // 모니터링 (설비)
  'eqp-021':      ObservedRuntimeScreen, // 관측 상태시간 (계획 대비 효율/OEE 아님)
  'eqp-011':      MachineScreen,       // 운영현황 (설비)
  'mrm-020':      ItemScreen,          // 자재정보
  'mrm-021':      MaterialClassificationScreen, // 품목 마스터 분류/단위 조회

  // ── Step 3-H: 물류·출하 관리 ─────────────────────────────
  'log-030': () => <ShipmentScreen initialTab="plan" />,        // 출하계획 조회
  'log-031': () => <ShipmentScreen initialTab="today" />,        // 출하계획 대비 진행현황
  'log-040': () => <ShipmentScreen initialTab="result" />,        // 출하실적 조회
  'log-041': () => <ShipmentScreen initialTab="byItem" />,        // 모델별 출하실적
  'log-045': () => <ShipmentScreen initialTab="today" />,        // 당일 출하 모수현황
  'log-010': LogisticsMoveScreen,   // 이동지시 처리현황
  'log-001': () => <LogisticsMoveScreen initialTab="plan" />, // 저장된 대기/배정 이동요청 조회, 계획 생성 아님
  'log-011': () => <LogisticsMoveScreen initialTab="inout" />,   // 이동지시 입출고현황
  'log-012': () => <LogisticsMoveScreen initialTab="history" />, // 이동지시 기록 조회 (전표 원문 아님)
  'log-062': () => <ShipmentScreen initialTab="pallet" />, // 실제 출하 Pallet/LOT 기록
  'log-060': InventoryScreen,       // 재고/WIP 현황 (Phase A)
  'log-090': SemiProductStockScreen, // 반제품 재고 원장 집계 (조회 전용)
  'mrm-031': ProcessStandardScreen, // 공정정보 (실제 Routing 조회)
  'mrm-032': BomDesignScreen, // BOM 정보 (실제 BOM API)
  'mrm-033': () => <TactTimeScreen title="작업표준시간" />, // RoutingStep standardTimeMin

  // ── Phase B: 생산오더 (ERP 수주) ────────────────────
  'scm-ord-001': ProductionOrderScreen, // 수주 현황 조회
  'scm-ord-002': () => <ProductionOrderScreen analysisOnly />, // 수주 대비 납기 분석

  // ── Step 3-I: 제조설계 BOM / Routing ─────────────────────────
  'design-001': ItemScreen,           // 제품 기준정보 (품목 마스터 재활용)
  'design-002': BomDesignScreen,      // BOM 설계
  'design-003': ProcessStandardScreen,// 공정 기준정보 (Routing)
  'design-004': () => <ProcessStandardScreen workStandard />,// 작업표준 관리 (Routing 뷰 재활용)

  // ── 수요계획 > 수요예측 ──────────────────────────────────────
  'scm-fc-001': DemandForecastScreen,  // ERP 생산오더 기준 수요계획 검토
  'scm-fc-002': ForecastSnapshotDraftScreen, // 모델별 수동 forecast snapshot draft

  // 추가 화면은 여기에 등록
}

interface ScreenRouterProps {
  screenId:    string
  title:       string
  breadcrumbs: { label: string; href?: string }[]
}

function LoadingFallback() {
  return (
    <div className="flex items-center justify-center h-full text-gray-400 text-[12px] gap-2">
      <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
      화면 로딩 중…
    </div>
  )
}

export default function ScreenRouter({ screenId, title, breadcrumbs }: ScreenRouterProps) {
  const Screen = SCREEN_MAP[screenId]

  if (!Screen) {
    // 미구현 화면은 Placeholder로 fallback
    return (
      <DetailPlaceholder
        title={title}
        screenId={screenId}
        breadcrumbs={breadcrumbs}
      />
    )
  }

  return (
    <div className="h-full flex flex-col overflow-hidden" data-screen-state="implemented" data-screen-id={screenId}>
      {/* 브레드크럼 */}
      <div className="flex items-center gap-1.5 px-4 py-2 border-b border-gray-100 bg-gray-50 text-[11px] text-gray-500 shrink-0">
        {breadcrumbs.map((b, i) => (
          <span key={i} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-gray-300">/</span>}
            <span className={i === breadcrumbs.length - 1 ? 'text-gray-700 font-medium' : ''}>{b.label}</span>
          </span>
        ))}
      </div>

      {/* 화면 */}
      <div className="flex-1 overflow-hidden">
        <Suspense fallback={<LoadingFallback />}>
          <Screen />
        </Suspense>
      </div>
    </div>
  )
}
