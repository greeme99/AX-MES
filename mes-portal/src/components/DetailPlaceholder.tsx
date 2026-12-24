// ─────────────────────────────────────────────────────────────
// DetailPlaceholder – 미구현 화면 안내 컴포넌트
// MockDataTable 제거 → 개발 단계·예정 기능을 명확히 표시
// ─────────────────────────────────────────────────────────────
import { ChevronRight, Clock, Layers } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Breadcrumb {
  label: string
  href?: string
}

interface DetailPlaceholderProps {
  breadcrumbs?: Breadcrumb[]
  title:        string
  subtitle?:    string
  screenId?:    string
  children?:    React.ReactNode   // 커스텀 콘텐츠 오버라이드 (기존 호환성)
}

// ─────────────────────────────────────────────────────────────
// Step 배지 매핑 (screenId 기준 정밀 분류)
// Step 3: purple  /  Step 4: gray (AI·ERP-deep·멀티사이트)
// ─────────────────────────────────────────────────────────────

/** Step 4 (AI/APS/고가용성) 로 분류되는 screenId 목록 */
const STEP4_IDS = new Set([
  // ── 생산 계획 (AI 스케줄러)
  'prod-001',        // Resource Plan Simulator
  'prod-002',        // Resource Plan Master
  // ── 설비 (γ선 등 특수장비)
  'eqp-gamma',
  // ── 품질 (AI 이상감지·계보)
  'qa-anomaly', 'qa-lineage', 'qa-market',
  // ── 물류 (고급 예측·글로벌)
  'log-forecast', 'log-060', 'log-061', 'log-062', 'log-063',
  'log-070', 'log-071', 'log-072', 'log-073', 'log-074', 'log-075',
  'log-080', 'log-081', 'log-082', 'log-090', 'log-091',
  // ── WorkPlace (AI 협업)
  'wp-collab',
])

const S3 = { step: 'Step 3', color: 'text-purple-600 bg-purple-50 border-purple-200' } as const
const S4 = { step: 'Step 4', color: 'text-gray-500   bg-gray-50   border-gray-200'   } as const

function resolveStep(screenId?: string): { step: string; color: string } {
  if (!screenId) return S3
  if (STEP4_IDS.has(screenId)) return S4

  // prefix 기반 분류
  if (screenId.startsWith('design-'))  return S3   // 제조설계
  if (screenId.startsWith('mfgq-'))    return S3   // 나머지 품질검사 (mfgq-003~031)
  if (screenId.startsWith('eqp-'))     return S3   // 설비 유지보수·효율·이력
  if (screenId.startsWith('qa-'))      return S3   // 품질분석
  if (screenId.startsWith('log-'))     return S3   // 물류 (기본)
  if (screenId.startsWith('mrm-'))     return S3   // 기준정보 나머지
  if (screenId.startsWith('prod-'))    return S3   // 생산계획·준비·실적분석
  if (screenId.startsWith('wp-'))      return S3   // WorkPlace
  if (screenId.startsWith('mes-'))     return S3   // mes- 미등록 항목
  return S3
}

export default function DetailPlaceholder({
  breadcrumbs = [],
  title,
  subtitle,
  screenId,
  children,
}: DetailPlaceholderProps) {
  const { step, color } = resolveStep(screenId)

  return (
    <div className="flex flex-col h-full bg-gray-50 min-h-0" data-screen-state="placeholder" data-screen-id={screenId}>

      {/* ── 브레드크럼 ── */}
      {breadcrumbs.length > 0 && (
        <nav className="flex items-center gap-1 px-4 py-2 text-[11px] text-gray-400 bg-white border-b border-gray-200">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="w-3 h-3" />}
              <span className={cn(
                i === breadcrumbs.length - 1
                  ? 'text-gray-700 font-medium'
                  : 'hover:text-blue-600 cursor-pointer'
              )}>
                {b.label}
              </span>
            </span>
          ))}
        </nav>
      )}

      {/* ── 페이지 헤더 ── */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-3 shrink-0">
        <h1 className="text-[15px] font-bold text-gray-900">{title}</h1>
        {screenId && (
          <span className="text-[10px] text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded font-mono">
            {screenId}
          </span>
        )}
        <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded border', color)}>
          {step} 예정
        </span>
        {subtitle && (
          <span className="text-[12px] text-gray-400 ml-1">{subtitle}</span>
        )}
      </div>

      {/* ── 본문 ── */}
      <div className="flex-1 overflow-auto flex items-center justify-center p-8">
        {children ?? <ComingSoonView title={title} step={step} color={color} />}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
// "구현 예정" 안내 카드
// ─────────────────────────────────────────────────────────────
const STEP_FEATURES: Record<string, string[]> = {
  'Step 3': [
    '✅ 완료: PM 유지보수 · RBAC/JWT · 문서관리 · 모바일 UI',
    '✅ 완료: LOT Traceability · NCR/Hold · 자재투입 · 알람 · 품질검사',
    '⬜ 생산계획 기본 조회 · Tact Time 관리 · 실적분석',
    '⬜ 출하계획/실적 · 이동지시 · 재고 WIP 현황',
    '⬜ BOM 설계 · 공정 기준정보 · 작업표준 (제조설계)',
  ],
  'Step 4': [
    'AI 기반 생산 스케줄 최적화 (APS)',
    'AI 품질 예측 · 이상감지 (Anomaly Detection)',
    'OPC UA / SCADA 실시간 연동',
    '멀티사이트 · 고가용성 클러스터',
    'Digital Twin 연동',
  ],
}

function ComingSoonView({
  title, step, color,
}: { title: string; step: string; color: string }) {
  const features = STEP_FEATURES[step] ?? []

  return (
    <div className="max-w-md w-full text-center space-y-6">

      {/* 아이콘 */}
      <div className="flex justify-center">
        <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center">
          <Clock className="w-8 h-8 text-gray-400" />
        </div>
      </div>

      {/* 메시지 */}
      <div>
        <h2 className="text-[16px] font-bold text-gray-700 mb-1">{title}</h2>
        <p className="text-[13px] text-gray-400">
          이 화면은 <span className={cn('font-semibold px-1.5 py-0.5 rounded border text-[11px]', color)}>{step}</span>에서 구현 예정입니다.
        </p>
      </div>

      {/* 해당 단계 예정 기능 목록 */}
      {features.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-4 text-left">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 mb-3">
            <Layers className="w-3.5 h-3.5" />
            {step} 구현 예정 주요 기능
          </div>
          <ul className="space-y-1.5">
            {features.map((f, i) => (
              <li key={i} className="flex items-start gap-2 text-[12px] text-gray-600">
                <span className="mt-0.5 w-1.5 h-1.5 rounded-full bg-gray-300 shrink-0" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-[11px] text-gray-300">
        현재 구현된 화면 →{' '}
        <span className="text-blue-400 font-medium">생산실행(MES)</span> ·{' '}
        <span className="text-blue-400 font-medium">설비 현황</span> ·{' '}
        <span className="text-blue-400 font-medium">기준정보</span> ·{' '}
        <span className="text-green-400 font-medium">품질검사</span> ·{' '}
        <span className="text-green-400 font-medium">LOT 추적</span> ·{' '}
        <span className="text-green-400 font-medium">알람</span> ·{' '}
        <span className="text-green-400 font-medium">NCR</span> ·{' '}
        <span className="text-green-400 font-medium">자재투입</span>
      </p>
    </div>
  )
}
