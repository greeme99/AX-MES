// ─────────────────────────────────────────────
// MES Portal – 전체 메뉴 데이터
// 출처: 화면정의서_UIUX_MES_Portal.md v1.0
// ─────────────────────────────────────────────
import type { MenuCategoryData } from '@/types/mes'

export const MENU_DATA: MenuCategoryData[] = [
  // ══════════════════════════════════════════
  // 제조설계  (2차 구현 – Placeholder)
  // ══════════════════════════════════════════
  {
    category: '제조설계',
    categoryKo: '제조설계',
    sections: [
      {
        id: 'design-product',
        title: '제품설계',
        items: [
          { id: 'design-001', label: '제품 기준정보', screenType: 'placeholder', enabled: true },
          { id: 'design-002', label: 'BOM 설계', screenType: 'placeholder', enabled: true },
        ],
      },
      {
        id: 'design-process',
        title: '공정설계',
        items: [
          { id: 'design-003', label: '공정 기준정보', screenType: 'placeholder', enabled: true },
          { id: 'design-004', label: '작업표준 관리', screenType: 'placeholder', enabled: true },
        ],
      },
    ],
  },

  // ══════════════════════════════════════════
  // 생산
  // ══════════════════════════════════════════
  {
    category: '생산',
    categoryKo: '생산',
    sections: [
      {
        // ── MES 핵심 운영 화면 (구현됨 ✅) ──────────────────
        id: 'prod-exec',
        title: '생산실행 (MES)',
        items: [
          { id: 'mes-wo-001', label: '작업지시 관리', screenType: 'list',      enabled: true, tags: ['작업지시', 'WO'], hasQuickIcon: true },
          { id: 'mes-op-001', label: '공정실적 입력', screenType: 'list',      enabled: true, tags: ['공정', '실적'], hasQuickIcon: true },
          { id: 'mes-db-001', label: '생산현황 대시보드', screenType: 'dashboard', enabled: true, tags: ['OEE', '현황'], hasQuickIcon: true },
          { id: 'mes-alarm-001', label: '알람 & 예외 현황', screenType: 'list', enabled: true, tags: ['알람', '예외', '경보'], hasQuickIcon: true },
          { id: 'mes-mat-001',   label: '자재투입 관리',   screenType: 'list', enabled: true, tags: ['자재', '투입', 'kitting'], hasQuickIcon: true },
          { id: 'mes-pm-001',   label: '유지보수 관리 (PM)', screenType: 'list', enabled: true, tags: ['PM', '보전', '설비수리'], hasQuickIcon: true },
        ],
      },
      {
        id: 'prod-resource',
        title: '자원점검',
        items: [
          { id: 'prod-001', label: 'Resource Plan Simulator', screenType: 'analysis', enabled: true, tags: ['자원', '시뮬레이션'] },
          { id: 'prod-002', label: 'Resource Plan Master', screenType: 'master', enabled: true, tags: ['자원', '마스터'] },
          { id: 'prod-003', label: 'Plan Control', screenType: 'list', enabled: true, tags: ['계획', '통제'] },
          { id: 'prod-004', label: 'Problem List', screenType: 'list', enabled: true, tags: ['문제', '이슈'] },
        ],
      },
      {
        id: 'prod-plan',
        title: '생산계획',
        items: [
          { id: 'prod-010', label: '생산계획 조회', screenId: 'PRD-010', screenType: 'list', enabled: true, tags: ['계획', '조회'], hasQuickIcon: true },
          { id: 'prod-011', label: '부품생산계획', screenId: 'PRD-011', screenType: 'list', enabled: true, tags: ['부품', '계획'] },
        ],
      },
      {
        id: 'prod-ready',
        title: '생산준비',
        items: [
          { id: 'prod-020', label: 'Tact Time 관리', screenId: 'PRD-020', screenType: 'master', enabled: true, tags: ['TactTime', '관리'] },
          { id: 'prod-021', label: 'Tact Time 실적분석', screenId: 'PRD-021', screenType: 'analysis', enabled: true, tags: ['TactTime', '분석'] },
        ],
      },
      {
        id: 'prod-process',
        title: '공정관리',
        items: [
          { id: 'prod-030', label: '실적분석', screenId: 'PRD-030', screenType: 'analysis', enabled: true, tags: ['실적', '분석'] },
          { id: 'prod-031', label: '장치/성능 관리', screenId: 'PRD-031', screenType: 'list', enabled: true, tags: ['장치', '성능'] },
          { id: 'prod-032', label: '유실 관리', screenId: 'PRD-032', screenType: 'list', enabled: true, tags: ['유실'] },
          { id: 'prod-033', label: 'Line Stop 현황', screenId: 'PRD-033', screenType: 'dashboard', enabled: true, tags: ['LineStop', '현황'], hasQuickIcon: true },
          { id: 'prod-034', label: '생산이력관리', screenId: 'PRD-034', screenType: 'list', enabled: true, tags: ['이력', '추적'] },
        ],
      },
      {
        id: 'prod-analysis',
        title: '공정분석',
        items: [
          { id: 'prod-040', label: 'LOB 분석', screenId: 'PRD-040', screenType: 'analysis', enabled: true, tags: ['LOB', '분석'] },
          { id: 'prod-041', label: 'Lead Time 분석', screenId: 'PRD-041', screenType: 'analysis', enabled: true, tags: ['리드타임'] },
          { id: 'prod-042', label: '생산성 저조인지 분석', screenId: 'PRD-042', screenType: 'analysis', enabled: true, tags: ['생산성', 'AI'] },
        ],
      },
      {
        id: 'prod-ops',
        title: '운영정보',
        items: [
          { id: 'prod-050', label: '카테고리 기준정보', screenId: 'PRD-050', screenType: 'master', enabled: true },
          { id: 'prod-051', label: '생산 제약 관리', screenId: 'PRD-051', screenType: 'master', enabled: true },
          { id: 'prod-052', label: '생산 공통 코드 관리', screenId: 'PRD-052', screenType: 'master', enabled: true },
        ],
      },
    ],
  },

  // ══════════════════════════════════════════
  // 제조품질
  // ══════════════════════════════════════════
  {
    category: '제조품질',
    categoryKo: '제조품질',
    sections: [
      {
        id: 'mfgq-process',
        title: '공정품질',
        items: [
          { id: 'mfgq-001', label: '공정검사', screenId: 'QMS-001', screenType: 'list', enabled: true, tags: ['검사', '공정'] },
          { id: 'mfgq-002', label: '공정품질 현황', screenId: 'QMS-002', screenType: 'dashboard', enabled: true, tags: ['품질', '현황'], hasQuickIcon: true },
          { id: 'mfgq-ncr-001', label: 'NCR / 부적합 관리', screenType: 'list', enabled: true, tags: ['NCR', '부적합', '재작업', 'Hold'], hasQuickIcon: true },
          { id: 'mfgq-003', label: '최종공정 불량률', screenId: 'QMS-003', screenType: 'analysis', enabled: true, tags: ['불량률'] },
          { id: 'mfgq-004', label: 'LCM 총불량률', screenId: 'QMS-004', screenType: 'analysis', enabled: true, tags: ['LCM', '불량'] },
          { id: 'mfgq-005', label: '통계적 공정관리', screenId: 'QMS-005', screenType: 'analysis', enabled: true, tags: ['SPC', '통계'], hasQuickIcon: true },
          { id: 'mfgq-006', label: 'Foolproof 현황', screenId: 'QMS-006', screenType: 'dashboard', enabled: true, tags: ['Foolproof'] },
        ],
      },
      {
        id: 'mfgq-ship',
        title: '출하품질',
        items: [
          { id: 'mfgq-010', label: '출하검사 실시', screenId: 'QMS-010', screenType: 'list', enabled: true, tags: ['출하', '검사'] },
          { id: 'mfgq-011', label: 'Lot 구성/판정', screenId: 'QMS-011', screenType: 'list', enabled: true, tags: ['Lot', '판정'] },
          { id: 'mfgq-012', label: 'Lot 검사결과 조회', screenId: 'QMS-012', screenType: 'list', enabled: true, tags: ['Lot', '결과'] },
          { id: 'mfgq-013', label: '재작업 의뢰', screenId: 'QMS-013', screenType: 'list', enabled: true, tags: ['재작업'] },
          { id: 'mfgq-014', label: '출하 중지/해제 관리', screenId: 'QMS-014', screenType: 'list', enabled: true, tags: ['출하', 'Hold'], hasQuickIcon: true },
          { id: 'mfgq-015', label: 'IBI 실시', screenId: 'QMS-015', screenType: 'list', enabled: true, tags: ['IBI'] },
        ],
      },
      {
        id: 'mfgq-improve',
        title: '품질개선',
        items: [
          { id: 'mfgq-020', label: '라인 Audit', screenId: 'QMS-020', screenType: 'list', enabled: true, tags: ['Audit'] },
          { id: 'mfgq-021', label: 'PL 개선과제', screenId: 'QMS-021', screenType: 'list', enabled: true, tags: ['개선'] },
          { id: 'mfgq-022', label: '클린룸 운영관리', screenId: 'QMS-022', screenType: 'list', enabled: true, tags: ['클린룸'] },
          { id: 'mfgq-023', label: '불량입력 정합성 관리', screenId: 'QMS-023', screenType: 'master', enabled: true, tags: ['정합성'] },
          { id: 'mfgq-024', label: '개선활동 관리', screenId: 'QMS-024', screenType: 'list', enabled: true, tags: ['개선활동'] },
        ],
      },
      {
        id: 'mfgq-ops',
        title: '제조품질 운영정보',
        items: [
          { id: 'mfgq-030', label: '공정품질 운영정보', screenId: 'QMS-030', screenType: 'dashboard', enabled: true, hasQuickIcon: true },
          { id: 'mfgq-031', label: '출하품질 운영정보', screenId: 'QMS-031', screenType: 'dashboard', enabled: true, hasQuickIcon: true },
        ],
      },
    ],
  },

  // ══════════════════════════════════════════
  // 설비
  // ══════════════════════════════════════════
  {
    category: '설비',
    categoryKo: '설비',
    sections: [
      {
        // ── MES 설비 운영 화면 (구현됨 ✅) ──────────────────
        id: 'eqp-exec',
        title: '설비 현황 (MES)',
        items: [
          { id: 'mes-mc-001', label: '설비 현황판', screenType: 'dashboard', enabled: true, tags: ['설비', '현황'], hasQuickIcon: true },
        ],
      },
      {
        id: 'eqp-maint',
        title: '준비/보전',
        items: [
          { id: 'eqp-001', label: 'SMD Tool', screenId: 'EQP-001', screenType: 'list', enabled: true, tags: ['SMD'] },
          { id: 'eqp-002', label: 'PM 관리', screenId: 'EQP-002', screenType: 'list', enabled: true, tags: ['PM', '예방보전'], hasQuickIcon: true },
          { id: 'eqp-003', label: '설비 MFM', screenId: 'EQP-003', screenType: 'list', enabled: true, tags: ['MFM'] },
          { id: 'eqp-004', label: 'BM 관리', screenId: 'EQP-004', screenType: 'list', enabled: true, tags: ['BM', '고장수리'] },
        ],
      },
      {
        id: 'eqp-spare',
        title: 'Spare Parts',
        items: [
          { id: 'eqp-010', label: 'Spare Parts 재고', screenId: 'EQP-010', screenType: 'list', enabled: true, tags: ['부품', '재고'] },
          { id: 'eqp-011', label: '운영현황', screenId: 'EQP-011', screenType: 'dashboard', enabled: true },
          { id: 'eqp-012', label: '사용현황', screenId: 'EQP-012', screenType: 'list', enabled: true },
        ],
      },
      {
        id: 'eqp-eff',
        title: '효율/이상감지',
        items: [
          { id: 'eqp-020', label: '모니터링', screenId: 'EQP-020', screenType: 'dashboard', enabled: true, tags: ['모니터링'] },
          { id: 'eqp-021', label: '설비 관측 상태시간', screenId: 'EQP-021', screenType: 'analysis', enabled: true, tags: ['상태시간', '가동'] },
          { id: 'eqp-022', label: '유실 등록/분석', screenId: 'EQP-022', screenType: 'list', enabled: true, tags: ['유실'] },
        ],
      },
      {
        id: 'eqp-gamma',
        title: 'GAMMA+',
        items: [
          { id: 'eqp-030', label: '품질 현황', screenId: 'EQP-030', screenType: 'dashboard', enabled: true },
          { id: 'eqp-031', label: 'AOI 불량 분석', screenId: 'EQP-031', screenType: 'analysis', enabled: true, tags: ['AOI', '불량'] },
          { id: 'eqp-032', label: 'Mounter 누점 분석', screenId: 'EQP-032', screenType: 'analysis', enabled: true, tags: ['Mounter'] },
          { id: 'eqp-033', label: '가동 현황', screenId: 'EQP-033', screenType: 'dashboard', enabled: true },
          { id: 'eqp-034', label: 'Mounter 효율 분석', screenId: 'EQP-034', screenType: 'analysis', enabled: true },
        ],
      },
      {
        id: 'eqp-trace',
        title: 'Traceability',
        items: [
          { id: 'eqp-040', label: 'LOT 계보 추적', screenId: 'eqp-040', screenType: 'list', enabled: true, tags: ['LOT', '추적', '이력', 'Traceability'] },
        ],
      },
      {
        id: 'eqp-info',
        title: '설비정보',
        items: [
          { id: 'eqp-050', label: '설비 기준정보 관리', screenId: 'EQP-050', screenType: 'master', enabled: true },
          { id: 'eqp-051', label: 'Global 설비 관리', screenId: 'EQP-051', screenType: 'master', enabled: true },
        ],
      },
    ],
  },

  // ══════════════════════════════════════════
  // 물류
  // ══════════════════════════════════════════
  {
    category: '물류',
    categoryKo: '물류',
    sections: [
      {
        id: 'log-move',
        title: '이동지시 계획',
        items: [
          { id: 'log-001', label: '이동지시 계획', screenId: 'LOG-001', screenType: 'list', enabled: true },
        ],
      },
      {
        id: 'log-exec',
        title: '이동지시 실행',
        items: [
          { id: 'log-010', label: '이동지시처리 현황', screenId: 'LOG-010', screenType: 'dashboard', enabled: true, hasQuickIcon: true },
          { id: 'log-011', label: '이동지시 입출고 현황', screenId: 'LOG-011', screenType: 'list', enabled: true },
          { id: 'log-012', label: '이동전표/물류표 이력조회', screenId: 'LOG-012', screenType: 'list', enabled: true },
        ],
      },
      {
        id: 'log-ops',
        title: '운반관리 운영정보',
        items: [
          { id: 'log-020', label: '이동지시 속성 등록', screenId: 'LOG-020', screenType: 'master', enabled: true },
          { id: 'log-021', label: '물류 자동화 관리 대상', screenId: 'LOG-021', screenType: 'master', enabled: true },
          { id: 'log-022', label: '물류기기 상태 정보', screenId: 'LOG-022', screenType: 'dashboard', enabled: true },
        ],
      },
      {
        id: 'log-ship-plan',
        title: '출하계획',
        items: [
          { id: 'log-030', label: '출하 계획 조회', screenId: 'LOG-030', screenType: 'list', enabled: true },
          { id: 'log-031', label: '출하 계획대비 진행 현황', screenId: 'LOG-031', screenType: 'dashboard', enabled: true, hasQuickIcon: true },
        ],
      },
      {
        id: 'log-ship-result',
        title: '출하실적',
        items: [
          { id: 'log-040', label: '출하 실적 조회', screenId: 'LOG-040', screenType: 'list', enabled: true },
          { id: 'log-041', label: '모델별 출하 실적', screenId: 'LOG-041', screenType: 'analysis', enabled: true },
          { id: 'log-042', label: 'Non-DO 출하 실적', screenId: 'LOG-042', screenType: 'list', enabled: true },
          { id: 'log-043', label: 'DO 출하 실적', screenId: 'LOG-043', screenType: 'list', enabled: true },
          { id: 'log-044', label: '정구 출하 실적', screenId: 'LOG-044', screenType: 'list', enabled: true },
          { id: 'log-045', label: '당일출하 모수현황', screenId: 'LOG-045', screenType: 'dashboard', enabled: true, hasQuickIcon: true },
          { id: 'log-046', label: '생산 대비 출하실적 조회', screenId: 'LOG-046', screenType: 'analysis', enabled: true },
        ],
      },
      {
        id: 'log-edf',
        title: 'EDF 생성/전송',
        items: [
          { id: 'log-050', label: 'EDF 데이터 조회', screenId: 'LOG-050', screenType: 'list', enabled: true },
          { id: 'log-051', label: 'EDF 데이터 조회(NW)', screenId: 'LOG-051', screenType: 'list', enabled: true },
          { id: 'log-052', label: 'NPC Tracking Data', screenId: 'LOG-052', screenType: 'list', enabled: true },
          { id: 'log-053', label: '입망증 사용 현황 관리', screenId: 'LOG-053', screenType: 'list', enabled: true },
          { id: 'log-054', label: 'NPC Asset Tag 데이터 조회', screenId: 'LOG-054', screenType: 'list', enabled: true },
          { id: 'log-055', label: '상자 세부 정보 등록', screenId: 'LOG-055', screenType: 'list', enabled: true },
        ],
      },
      {
        id: 'log-ship-exec',
        title: '출하실행',
        items: [
          { id: 'log-060', label: '재고/WIP 현황', screenId: 'LOG-060', screenType: 'dashboard', enabled: true, hasQuickIcon: true, tags: ['재고', 'WIP', '입출고'] },
          { id: 'log-061', label: 'Set List 조회', screenId: 'LOG-061', screenType: 'list', enabled: true },
          { id: 'log-062', label: 'Pallet Tracking', screenId: 'LOG-062', screenType: 'list', enabled: true },
          { id: 'log-063', label: '출하진행 Set Tracking', screenId: 'LOG-063', screenType: 'list', enabled: true },
        ],
      },
      {
        id: 'log-device',
        title: '물류기기 실행 분석',
        items: [
          { id: 'log-070', label: '물류 자동화 적용 현황', screenId: 'LOG-070', screenType: 'dashboard', enabled: true, hasQuickIcon: true },
          { id: 'log-071', label: '물류 자동화율 Report', screenId: 'LOG-071', screenType: 'analysis', enabled: true, hasQuickIcon: true },
          { id: 'log-072', label: '물류기기 가동률', screenId: 'LOG-072', screenType: 'dashboard', enabled: true, hasQuickIcon: true },
          { id: 'log-073', label: '이동지시 준수율', screenId: 'LOG-073', screenType: 'analysis', enabled: true, hasQuickIcon: true },
          { id: 'log-074', label: '공장자동화율 물류기기관리', screenId: 'LOG-074', screenType: 'master', enabled: true, hasQuickIcon: true },
          { id: 'log-075', label: '물류기기 등록현황', screenId: 'LOG-075', screenType: 'list', enabled: true, hasQuickIcon: true },
        ],
      },
      {
        id: 'log-labor',
        title: '물류 인력',
        items: [
          { id: 'log-080', label: '물류 인력 관리', screenId: 'LOG-080', screenType: 'master', enabled: true, hasQuickIcon: true },
          { id: 'log-081', label: '월별 물류인력 현황', screenId: 'LOG-081', screenType: 'list', enabled: true, hasQuickIcon: true },
          { id: 'log-082', label: '물류도급인력관리', screenId: 'LOG-082', screenType: 'list', enabled: true, hasQuickIcon: true },
        ],
      },
      {
        id: 'log-forecast',
        title: '예측 관리',
        items: [
          { id: 'log-090', label: '반제품 재고 통합 관리', screenId: 'LOG-090', screenType: 'dashboard', enabled: true, hasQuickIcon: true },
          { id: 'log-091', label: '반제품 재고 예측 관리', screenId: 'LOG-091', screenType: 'analysis', enabled: true },
        ],
      },
    ],
  },

  // ══════════════════════════════════════════
  // 품질분석
  // ══════════════════════════════════════════
  {
    category: '품질분석',
    categoryKo: '품질분석',
    sections: [
      {
        id: 'qa-monitor',
        title: '품질 모니터링',
        items: [
          { id: 'qa-001', label: 'Global 품질 모니터링', screenId: 'QA-001', screenType: 'dashboard', enabled: true },
          { id: 'qa-002', label: '공정품질 현황 모니터링', screenId: 'QA-002', screenType: 'dashboard', enabled: true },
          { id: 'qa-003', label: '공정품질 비교 모니터링', screenId: 'QA-003', screenType: 'analysis', enabled: true },
        ],
      },
      {
        id: 'qa-ai',
        title: 'AI 품질예측',
        items: [
          { id: 'ai-quality-001', label: 'AI 품질예측 대시보드', screenType: 'dashboard', enabled: true, tags: ['AI', '예측', '이상탐지'] },
        ],
      },
      {
        id: 'qa-anomaly',
        title: '공정품질 이상감지',
        items: [
          { id: 'qa-010', label: '제조공정 계측 이상감지', screenId: 'QA-010', screenType: 'analysis', enabled: true, tags: ['AI', '이상감지'] },
          { id: 'qa-011', label: '공정 산포 분석/이상감지', screenId: 'QA-011', screenType: 'analysis', enabled: true, tags: ['AI', '산포'] },
          { id: 'qa-012', label: '계측 유의차 이상감지', screenId: 'QA-012', screenType: 'analysis', enabled: true, tags: ['AI'] },
        ],
      },
      {
        id: 'qa-lineage',
        title: '생산 계통',
        items: [
          { id: 'qa-020', label: '모델별 생산 계통도', screenId: 'QA-020', screenType: 'analysis', enabled: true },
        ],
      },
      {
        id: 'qa-shipinsp',
        title: '출하검사 운영',
        items: [
          { id: 'qa-030', label: '도착검사 등록/판정', screenId: 'QA-030', screenType: 'list', enabled: true },
          { id: 'qa-031', label: '도착검사 결과', screenId: 'QA-031', screenType: 'list', enabled: true },
          { id: 'qa-032', label: '검사제품 매칭검사', screenId: 'QA-032', screenType: 'list', enabled: true },
        ],
      },
      {
        id: 'qa-gatekeeper',
        title: '품질 Gate Keeper',
        items: [
          { id: 'qa-040', label: '출하 Gate Keeper', screenId: 'QA-040', screenType: 'dashboard', enabled: true },
        ],
      },
      {
        id: 'qa-market',
        title: '시장품질',
        items: [
          { id: 'qa-050', label: '시장품질 현황', screenId: 'QA-050', screenType: 'dashboard', enabled: true },
          { id: 'qa-051', label: '시장불량 유형 상세 분석', screenId: 'QA-051', screenType: 'analysis', enabled: true },
          { id: 'qa-052', label: '생산/부품별 시장품질', screenId: 'QA-052', screenType: 'analysis', enabled: true },
        ],
      },
      {
        id: 'qa-issue',
        title: '품질이슈',
        items: [
          { id: 'qa-060', label: '나의 품질이슈', screenId: 'QA-060', screenType: 'list', enabled: true },
          { id: 'qa-061', label: '품질이슈 개선 현황', screenId: 'QA-061', screenType: 'dashboard', enabled: true },
        ],
      },
      {
        id: 'qa-master',
        title: '기준정보',
        items: [
          { id: 'qa-070', label: '검사항목 Mapping 정보', screenId: 'QA-070', screenType: 'master', enabled: true },
          { id: 'qa-071', label: 'TSI 기준정보', screenId: 'QA-071', screenType: 'master', enabled: true },
          { id: 'qa-072', label: 'CTQ Sampling 기준정보', screenId: 'QA-072', screenType: 'master', enabled: true },
        ],
      },
    ],
  },

  // ══════════════════════════════════════════
  // MRM
  // ══════════════════════════════════════════
  {
    category: 'MRM',
    categoryKo: 'MRM',
    sections: [
      {
        // ── MES 기준정보 화면 (구현됨 ✅) ──────────────────
        id: 'mrm-exec',
        title: '기준정보 (MES)',
        items: [
          { id: 'mes-item-001', label: '품목 마스터',   screenType: 'master', enabled: true, tags: ['품목', '기준정보'], hasQuickIcon: true },
          { id: 'mes-wc-001',   label: '작업장 관리',   screenType: 'master', enabled: true, tags: ['작업장', 'WorkCenter'], hasQuickIcon: true },
          { id: 'mes-op-wc-001', label: '작업자 관리',  screenType: 'master', enabled: true, tags: ['작업자', '인원'], hasQuickIcon: true },
        ],
      },
      {
        id: 'mrm-labor',
        title: '인력',
        items: [
          { id: 'mrm-001', label: '공통조직', screenId: 'MRM-001', screenType: 'master', enabled: true },
          { id: 'mrm-002', label: '로컬조직', screenId: 'MRM-002', screenType: 'master', enabled: true },
          { id: 'mrm-003', label: 'GHRP I/F 정보', screenId: 'MRM-003', screenType: 'list', enabled: true },
          { id: 'mrm-004', label: '다능공관리', screenId: 'MRM-004', screenType: 'master', enabled: true },
        ],
      },
      {
        id: 'mrm-equip',
        title: '설비',
        items: [
          { id: 'mrm-010', label: '장비', screenId: 'MRM-010', screenType: 'master', enabled: true },
          { id: 'mrm-011', label: 'Jig 정보', screenId: 'MRM-011', screenType: 'master', enabled: true },
          { id: 'mrm-012', label: '설비부품', screenId: 'MRM-012', screenType: 'master', enabled: true },
          { id: 'mrm-013', label: '설비관리', screenId: 'MRM-013', screenType: 'master', enabled: true },
        ],
      },
      {
        id: 'mrm-material',
        title: '자재',
        items: [
          { id: 'mrm-020', label: '자재정보', screenId: 'MRM-020', screenType: 'master', enabled: true },
          { id: 'mrm-021', label: '자재분류정보', screenId: 'MRM-021', screenType: 'master', enabled: true },
          { id: 'mrm-022', label: '업체정보', screenId: 'MRM-022', screenType: 'master', enabled: true },
          { id: 'mrm-023', label: '자재조립', screenId: 'MRM-023', screenType: 'master', enabled: true },
          { id: 'mrm-024', label: 'Identity No 관리', screenId: 'MRM-024', screenType: 'master', enabled: true },
        ],
      },
      {
        id: 'mrm-method',
        title: '방법',
        items: [
          { id: 'mrm-030', label: '작업달력', screenId: 'MRM-030', screenType: 'master', enabled: true },
          { id: 'mrm-031', label: '공정정보', screenId: 'MRM-031', screenType: 'master', enabled: true },
          { id: 'mrm-032', label: 'BOM 정보', screenId: 'MRM-032', screenType: 'master', enabled: true, tags: ['BOM'] },
          { id: 'mrm-033', label: '작업표준시간', screenId: 'MRM-033', screenType: 'master', enabled: true },
        ],
      },
      {
        id: 'mrm-system',
        title: '시스템',
        items: [
          { id: 'mrm-040', label: '시스템 운영', screenId: 'MRM-040', screenType: 'master', enabled: true },
          { id: 'mrm-041', label: '기준정보 운영', screenId: 'MRM-041', screenType: 'master', enabled: true },
          { id: 'mrm-042', label: '자원 운영', screenId: 'MRM-042', screenType: 'master', enabled: true },
          { id: 'mrm-043', label: 'BCR Port 정보', screenId: 'MRM-043', screenType: 'master', enabled: true },
        ],
      },
    ],
  },

  // ══════════════════════════════════════════
  // 수요계획 (SCM Demand Planning)
  // ══════════════════════════════════════════
  {
    category: '수요계획',
    categoryKo: '수요계획',
    sections: [
      {
        id: 'scm-forecast',
        title: '수요예측',
        items: [
          { id: 'scm-fc-001', label: '수요예측 분석', screenType: 'analysis', enabled: true, tags: ['수요예측', '고객', '영업', '주차'], hasQuickIcon: true },
          { id: 'scm-fc-002', label: '모델별 수요예측', screenType: 'analysis', enabled: true, tags: ['수요예측', '모델별'] },
          { id: 'scm-fc-003', label: '예측 정확도 관리', screenType: 'list', enabled: true, tags: ['예측오차', 'MAPE'] },
        ],
      },
      {
        id: 'scm-order',
        title: '수주 관리',
        items: [
          { id: 'scm-ord-001', label: '수주 현황 조회', screenType: 'list', enabled: true, tags: ['수주', '주문'] },
          { id: 'scm-ord-002', label: '수주 대비 납기 분석', screenType: 'analysis', enabled: true, tags: ['납기', '수주'] },
        ],
      },
      {
        id: 'scm-collab',
        title: '협업 계획',
        items: [
          { id: 'scm-col-001', label: 'S&OP 합의계획', screenType: 'placeholder', enabled: true, tags: ['SOP', '합의'] },
        ],
      },
    ],
  },

  // ══════════════════════════════════════════
  // 시스템 관리  (Step 3 – RBAC)
  // ══════════════════════════════════════════
  {
    category: '시스템',
    categoryKo: '시스템',
    sections: [
      {
        id: 'sys-auth',
        title: '사용자 & 권한',
        items: [
          { id: 'sys-user-001', label: '사용자 관리',    screenType: 'list',   enabled: true, tags: ['사용자', '계정', 'RBAC'], hasQuickIcon: true },
          { id: 'sys-role-001', label: '역할 & 권한 관리', screenType: 'master', enabled: true, tags: ['역할', '권한', 'Role'] },
        ],
      },
      {
        id: 'sys-doc',
        title: '문서 관리',
        items: [
          { id: 'sys-doc-001', label: '문서 관리 (SOP/작업표준)', screenType: 'list', enabled: true, tags: ['문서', 'SOP', '작업표준', '품질계획'], hasQuickIcon: true },
        ],
      },
      {
        id: 'sys-config',
        title: '시스템 설정',
        items: [
          { id: 'sys-cfg-001', label: '공장 기준정보', screenType: 'placeholder', enabled: true },
          { id: 'sys-cfg-002', label: '코드 마스터',   screenType: 'placeholder', enabled: true },
          { id: 'sys-cfg-003', label: '알람 임계값 설정', screenType: 'placeholder', enabled: true },
        ],
      },
    ],
  },

  // ══════════════════════════════════════════
  // WorkPlace  (2차 구현 – Placeholder)
  // ══════════════════════════════════════════
  {
    category: 'WorkPlace',
    categoryKo: 'WorkPlace',
    sections: [
      {
        id: 'wp-collab',
        title: '업무 협업',
        items: [
          { id: 'wp-001', label: '공지사항', screenType: 'placeholder', enabled: true },
          { id: 'wp-002', label: '업무 게시판', screenType: 'placeholder', enabled: true },
          { id: 'wp-003', label: '이슈 트래커', screenType: 'placeholder', enabled: true },
        ],
      },
    ],
  },
]

// ── 헬퍼: category → data ──────────────────────
export function getCategoryData(category: string): MenuCategoryData | undefined {
  return MENU_DATA.find(d => d.category === category)
}

// ── 헬퍼: 전체 메뉴 flat list (검색용) ──────────
export function getAllMenuItems() {
  return MENU_DATA.flatMap(cat =>
    cat.sections.flatMap(sec =>
      sec.items.map(item => ({
        ...item,
        categoryKo: cat.categoryKo,
        category: cat.category,
        sectionTitle: sec.title,
        path: `/menu/${encodeURIComponent(cat.category)}?screen=${item.id}`,
      }))
    )
  )
}

// ── 최상위 메뉴 탭 순서 ──────────────────────────
export const TOP_MENU_TABS = [
  { category: '제조설계', priority: 2 },
  { category: '생산',     priority: 1 },
  { category: '제조품질', priority: 1 },
  { category: '설비',     priority: 1 },
  { category: '물류',     priority: 1 },
  { category: '수요계획', priority: 1 },
  { category: '품질분석', priority: 1 },
  { category: 'MRM',      priority: 1 },
  { category: '시스템',   priority: 1 },
  { category: 'WorkPlace',priority: 2 },
] as const
