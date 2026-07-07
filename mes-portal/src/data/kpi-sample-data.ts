// ─────────────────────────────────────────────
// MES Portal – KPI 샘플 데이터
// ─────────────────────────────────────────────
import type { KpiItem } from '@/types/mes'

export const KPI_DATA: KpiItem[] = [
  // 생산
  { id: 'kpi-prod-rate',    category: '생산',   title: '계획대비 실적률',  value: 94.2, unit: '%',  trend: 'up',   trendValue: '+2.1%',  status: 'normal' },
  { id: 'kpi-prod-linestop',category: '생산',   title: 'Line Stop',       value: 2,     unit: '건', trend: 'up',   trendValue: '+1건',   status: 'warning' },
  { id: 'kpi-prod-delay',   category: '생산',   title: '생산지연',         value: 7,     unit: '건', trend: 'down', trendValue: '-3건',   status: 'normal' },
  { id: 'kpi-prod-tactdev', category: '생산',   title: 'Tact Time 편차',  value: 3.8,   unit: 'sec',trend: 'down', trendValue: '-0.5',  status: 'normal' },
  { id: 'kpi-prod-po',      category: '생산',   title: '미결 PO',          value: 14,    unit: '건', trend: 'flat', trendValue: '±0',    status: 'normal' },

  // 제조품질
  { id: 'kpi-q-defect',     category: '제조품질', title: '공정불량률',       value: 0.82, unit: '%',  trend: 'down', trendValue: '-0.1%', status: 'normal' },
  { id: 'kpi-q-lotpend',    category: '제조품질', title: '출하검사 대기 Lot',value: 23,    unit: 'Lot',trend: 'up',   trendValue: '+5',    status: 'warning' },
  { id: 'kpi-q-rework',     category: '제조품질', title: '재작업 의뢰',      value: 4,     unit: '건', trend: 'flat', trendValue: '±0',   status: 'normal' },
  { id: 'kpi-q-warning',    category: '제조품질', title: 'Warning 건수',    value: 3,     unit: '건', trend: 'up',   trendValue: '+2건',  status: 'danger' },
  { id: 'kpi-q-improve',    category: '제조품질', title: '품질개선 과제',    value: 12,    unit: '건', trend: 'flat', trendValue: '±0',   status: 'normal' },

  // 설비
  { id: 'kpi-eqp-oper',     category: '설비', title: '설비가동률',     value: 88.5, unit: '%',  trend: 'up',   trendValue: '+1.2%', status: 'normal' },
  { id: 'kpi-eqp-pm',       category: '설비', title: 'PM 예정',        value: 8,     unit: '건', trend: 'flat', trendValue: '±0',   status: 'warning' },
  { id: 'kpi-eqp-bm',       category: '설비', title: 'BM 발생',        value: 1,     unit: '건', trend: 'down', trendValue: '-2건',  status: 'normal' },
  { id: 'kpi-eqp-spare',    category: '설비', title: 'Spare 부족',     value: 5,     unit: '품목',trend: 'up',  trendValue: '+1',   status: 'warning' },
  { id: 'kpi-eqp-aoi',      category: '설비', title: 'AOI 불량',       value: 38,    unit: '건', trend: 'down', trendValue: '-12건', status: 'normal' },

  // 물류
  { id: 'kpi-log-ship',     category: '물류', title: '출하 진행률',    value: 76.3, unit: '%',  trend: 'up',   trendValue: '+4.1%', status: 'normal' },
  { id: 'kpi-log-move',     category: '물류', title: '이동지시 미처리', value: 31,    unit: '건', trend: 'up',   trendValue: '+8건',  status: 'warning' },
  { id: 'kpi-log-auto',     category: '물류', title: '물류 자동화율',  value: 82.1, unit: '%',  trend: 'flat', trendValue: '±0',   status: 'normal' },
  { id: 'kpi-log-device',   category: '물류', title: '물류기기 가동률',value: 91.4, unit: '%',  trend: 'up',   trendValue: '+0.5%', status: 'normal' },
  { id: 'kpi-log-wip',      category: '물류', title: '반제품 재고 위험',value: 2,    unit: '품목',trend: 'flat', trendValue: '±0',  status: 'warning' },

  // 품질분석
  { id: 'kpi-qa-anomaly',   category: '품질분석', title: '이상감지 건수',  value: 7,    unit: '건', trend: 'down', trendValue: '-3건',  status: 'warning' },
  { id: 'kpi-qa-market',    category: '품질분석', title: '시장불량률',     value: 0.12, unit: '%',  trend: 'down', trendValue: '-0.02%',status: 'normal' },
  { id: 'kpi-qa-issue',     category: '품질분석', title: '품질이슈 Open',  value: 9,    unit: '건', trend: 'up',   trendValue: '+2건',  status: 'warning' },
  { id: 'kpi-qa-ctq',       category: '품질분석', title: 'CTQ 관리 대상',  value: 24,   unit: '건', trend: 'flat', trendValue: '±0',   status: 'normal' },
  { id: 'kpi-qa-dqi',       category: '품질분석', title: 'Data Quality',   value: 97.3, unit: '%',  trend: 'up',   trendValue: '+0.3%', status: 'normal' },

  // MRM
  { id: 'kpi-mrm-miss',     category: 'MRM', title: '기준정보 미등록', value: 3,    unit: '건', trend: 'down', trendValue: '-1건',  status: 'normal' },
  { id: 'kpi-mrm-change',   category: 'MRM', title: '기준정보 변경',  value: 18,   unit: '건', trend: 'up',   trendValue: '+5건',  status: 'normal' },
  { id: 'kpi-mrm-code',     category: 'MRM', title: '코드 오류',      value: 0,    unit: '건', trend: 'flat', trendValue: '±0',   status: 'normal' },
  { id: 'kpi-mrm-bom',      category: 'MRM', title: 'BOM 미등록',     value: 7,    unit: '모델',trend: 'down',trendValue: '-2',   status: 'warning' },
  { id: 'kpi-mrm-eqperr',   category: 'MRM', title: '설비정보 오류',  value: 1,    unit: '건', trend: 'flat', trendValue: '±0',   status: 'normal' },
]

export function getKpiByCategory(category: string): KpiItem[] {
  return KPI_DATA.filter(k => k.category === category)
}

// Portal Main용 요약 (카테고리당 1개씩)
export const PORTAL_KPI_SUMMARY = [
  { category: '생산',   title: '생산 현황', kpiIds: ['kpi-prod-rate', 'kpi-prod-linestop', 'kpi-prod-delay'] },
  { category: '제조품질', title: '품질 현황', kpiIds: ['kpi-q-defect', 'kpi-q-lotpend', 'kpi-q-warning'] },
  { category: '설비',  title: '설비 현황', kpiIds: ['kpi-eqp-oper', 'kpi-eqp-pm', 'kpi-eqp-bm'] },
  { category: '물류',  title: '물류 현황', kpiIds: ['kpi-log-ship', 'kpi-log-move', 'kpi-log-auto'] },
]
