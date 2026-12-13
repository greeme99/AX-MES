// ─────────────────────────────────────────────────────────────
// ProcessStandardScreen – 공정 기준정보 / 작업표준 화면
// design-003 공정 기준정보 / design-004 작업표준 관리
// ─────────────────────────────────────────────────────────────
'use client'

import { useEffect, useState, useCallback } from 'react'
import { routingApi, DESIGN_DEMO_MODE, type Routing, type RoutingSummary } from '@/lib/api-client'
import {
  GitBranch, RefreshCw, Search, ChevronRight,
  CheckCircle2, Clock, ClipboardCheck, Activity, XCircle,
} from 'lucide-react'

const ITEM_TYPE_LABEL: Record<string, string> = {
  PRODUCT:      '완제품',
  SEMI_PRODUCT: '반제품',
  RAW_MATERIAL: '원자재',
  COMPONENT:    '부품',
  CONSUMABLE:   '소모품',
}

const ITEM_TYPE_COLOR: Record<string, string> = {
  PRODUCT:      'text-blue-700  bg-blue-50  border-blue-200',
  SEMI_PRODUCT: 'text-purple-700 bg-purple-50 border-purple-200',
  RAW_MATERIAL: 'text-amber-700  bg-amber-50  border-amber-200',
  COMPONENT:    'text-teal-700   bg-teal-50   border-teal-200',
  CONSUMABLE:   'text-gray-600   bg-gray-50   border-gray-200',
}

export default function ProcessStandardScreen({ workStandard = false }: { workStandard?: boolean } = {}) {
  const [summary, setSummary]         = useState<RoutingSummary | null>(null)
  const [routings, setRoutings]       = useState<Routing[]>([])
  const [selected, setSelected]       = useState<Routing | null>(null)
  const [loading, setLoading]         = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError]             = useState<string | null>(null)
  const [search, setSearch]           = useState('')
  const [typeFilter, setTypeFilter]   = useState<string>('ALL')
  const [activeOnly, setActiveOnly]   = useState(true)

  const loadList = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [sum, list] = await Promise.all([
        routingApi.summary(),
        routingApi.list({
          q: search || undefined,
          itemType: typeFilter !== 'ALL' ? typeFilter : undefined,
          activeOnly,
          limit: 100,
        }),
      ])
      setSummary(sum)
      setRoutings(list.data ?? [])
    } catch {
      setError('공정 경로 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setLoading(false)
    }
  }, [search, typeFilter, activeOnly])

  useEffect(() => { loadList() }, [loadList])

  const selectRouting = useCallback(async (r: Routing) => {
    if (selected?.id === r.id) { setSelected(null); return }
    setDetailLoading(true)
    try {
      const detail = await routingApi.get(r.id)
      setSelected(detail)
    } catch {
      setError('공정 상세를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setDetailLoading(false)
    }
  }, [selected])

  const totalStdTime  = selected?.steps?.reduce((s, st) => s + Number(st.standardTimeMin), 0) ?? 0
  const totalSetupTime = selected?.steps?.reduce((s, st) => s + Number(st.setupTimeMin), 0) ?? 0
  const inspSteps     = selected?.steps?.filter(st => st.isInspection).length ?? 0

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-emerald-600" />
            <h1 className="text-[15px] font-bold text-gray-900">{workStandard ? '작업표준 관리' : '공정 기준정보'}</h1>
            {DESIGN_DEMO_MODE && <span className="text-[11px] text-emerald-700">데모 데이터 · 조회 전용</span>}
            <span className="text-[11px] text-gray-400 hidden md:block">Routing · 작업표준</span>
          </div>
          <button onClick={loadList} className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded text-gray-600">
            <RefreshCw className="w-3 h-3" /> 새로고침
          </button>
        </div>
      </div>

      {/* KPI 카드 */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 shrink-0">
          {[
            { label: '활성 Routing',  value: summary.active,          unit: '건', icon: <CheckCircle2 className="w-4 h-4 text-green-500" />, border: 'border-green-200' },
            { label: '전체 공정 수',   value: summary.totalSteps,      unit: '개', icon: <Activity className="w-4 h-4 text-blue-500" />,    border: 'border-blue-200' },
            { label: '평균 공정 수',   value: summary.avgSteps,        unit: '개', icon: <GitBranch className="w-4 h-4 text-purple-500" />, border: 'border-purple-200' },
            { label: '검사 공정',     value: summary.inspectionSteps, unit: '개', icon: <ClipboardCheck className="w-4 h-4 text-amber-500" />, border: 'border-amber-200' },
          ].map(k => (
            <div key={k.label} className={`bg-white rounded-lg border ${k.border} p-3 flex items-center gap-3`}>
              {k.icon}
              <div>
                <div className="text-[11px] text-gray-500">{k.label}</div>
                <div className="text-[18px] font-bold text-gray-900">
                  {k.value}<span className="text-[11px] font-normal ml-0.5 text-gray-400">{k.unit}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 검색/필터 */}
      <div className="px-4 py-2 flex items-center gap-3 flex-wrap shrink-0 bg-white border-b border-gray-100">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input
            type="text"
            placeholder="품목코드·품목명"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-8 text-[12px] border border-gray-200 rounded px-3 py-1.5 bg-white w-44"
          />
        </div>
        <select
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
          className="text-[12px] border border-gray-200 rounded px-2 py-1.5 bg-white text-gray-700"
        >
          <option value="ALL">전체 유형</option>
          {Object.entries(ITEM_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-[12px] text-gray-600 cursor-pointer">
          <input
            type="checkbox"
            checked={activeOnly}
            onChange={e => setActiveOnly(e.target.checked)}
            className="rounded"
          />
          활성만
        </label>
      </div>

      {/* 본문 — 2패널 */}
      <div className="flex-1 flex gap-0 overflow-hidden min-h-0">

        {/* 왼쪽: Routing 목록 */}
        <div className={`${selected ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-80 shrink-0 border-r border-gray-200 overflow-hidden bg-white`}>
          <div className="px-3 py-2 border-b border-gray-100 text-[11px] text-gray-500 bg-gray-50 shrink-0">
            Routing 목록 ({routings.length}건)
          </div>
          <div className="flex-1 overflow-y-auto">
            {error && <div className="text-[12px] text-red-500 p-3">{error}</div>}
            {loading ? (
              <div className="flex items-center justify-center h-20 text-[12px] text-gray-400 gap-2">
                <span className="w-3.5 h-3.5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                로딩 중…
              </div>
            ) : routings.length === 0 ? (
              <div className="text-center py-10 text-[13px] text-gray-400">Routing 없음</div>
            ) : (
              routings.map(r => {
                const typeCfg = ITEM_TYPE_COLOR[r.item.itemType] ?? 'text-gray-600 bg-gray-50 border-gray-200'
                const isSelected = selected?.id === r.id
                return (
                  <button
                    key={r.id}
                    onClick={() => selectRouting(r)}
                    className={`w-full text-left px-3 py-2.5 border-b border-gray-100 hover:bg-emerald-50/60 transition-colors ${isSelected ? 'bg-emerald-50 border-l-2 border-l-emerald-500' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-gray-900 truncate">{r.item.itemCode}</div>
                        <div className="text-[11px] text-gray-500 truncate">{r.item.name}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded border ${typeCfg}`}>
                          {ITEM_TYPE_LABEL[r.item.itemType] ?? r.item.itemType}
                        </span>
                        <span className="text-[10px] text-gray-400">v{r.version}</span>
                        <ChevronRight className="w-3 h-3 text-gray-300" />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-[9px] px-1.5 py-0.5 rounded ${r.isActive ? 'text-green-700 bg-green-50' : 'text-gray-500 bg-gray-100'}`}>
                        {r.isActive ? '활성' : '비활성'}
                      </span>
                      <span className="text-[10px] text-gray-400">
                        {r._count?.steps ?? 0}개 공정
                      </span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* 오른쪽: Routing 상세 */}
        <div className={`${selected ? 'flex' : 'hidden md:flex'} flex-1 flex-col overflow-hidden bg-gray-50`}>
          {!selected ? (
            <div className="flex items-center justify-center h-full text-[13px] text-gray-400">
              ← 왼쪽 목록에서 Routing을 선택하세요
            </div>
          ) : detailLoading ? (
            <div className="flex items-center justify-center h-full gap-2 text-[13px] text-gray-400">
              <span className="w-4 h-4 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
              로딩 중…
            </div>
          ) : (
            <div className="flex-1 overflow-auto p-4">

              {/* 모바일 뒤로가기 */}
              <button
                onClick={() => setSelected(null)}
                className="md:hidden flex items-center gap-1 text-[12px] text-emerald-600 mb-3"
              >
                ← 목록으로
              </button>

              {/* Routing 헤더 카드 */}
              <div className="bg-white rounded-lg border border-gray-200 p-4 mb-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[18px] font-bold text-gray-900">{selected.item.itemCode}</span>
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded border ${ITEM_TYPE_COLOR[selected.item.itemType]}`}>
                        {ITEM_TYPE_LABEL[selected.item.itemType]}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded ${selected.isActive ? 'text-green-700 bg-green-50' : 'text-gray-500 bg-gray-100'}`}>
                        {selected.isActive ? '활성' : '비활성'}
                      </span>
                    </div>
                    <div className="text-[13px] text-gray-600">{selected.item.name}</div>
                    {selected.note && <div className="text-[11px] text-gray-400 mt-1">{selected.note}</div>}
                  </div>
                  <div className="text-right text-[11px] text-gray-500 space-y-0.5">
                    <div>버전 <span className="font-semibold text-gray-800">v{selected.version}</span></div>
                    <div>단위 <span className="font-semibold text-gray-800">{selected.item.unit}</span></div>
                    {inspSteps > 0 && (
                      <div className="text-amber-600 font-medium">검사 공정 {inspSteps}개 포함</div>
                    )}
                  </div>
                </div>

                {/* 공정 시간 요약 */}
                <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-3 gap-4">
                  <div className="text-center">
                    <div className="text-[11px] text-gray-400">총 공정 수</div>
                    <div className="text-[20px] font-bold text-gray-900">{selected.steps?.length ?? 0}</div>
                  </div>
                  <div className="text-center">
                    <div className="text-[11px] text-gray-400">표준 공수</div>
                    <div className="text-[20px] font-bold text-emerald-700">{totalStdTime.toFixed(1)}<span className="text-[11px] text-gray-400 ml-0.5">분</span></div>
                  </div>
                  <div className="text-center">
                    <div className="text-[11px] text-gray-400">준비 시간</div>
                    <div className="text-[20px] font-bold text-amber-600">{totalSetupTime.toFixed(1)}<span className="text-[11px] text-gray-400 ml-0.5">분</span></div>
                  </div>
                </div>
              </div>

              {/* 공정 Step 타임라인 테이블 */}
              <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="px-3 py-2 border-b border-gray-100 text-[12px] font-medium text-gray-700 bg-gray-50">
                  공정 순서 ({selected.steps?.length ?? 0}개)
                </div>
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50">
                      <th className="text-center px-3 py-2 font-medium text-gray-600 w-10">순서</th>
                      <th className="text-left px-3 py-2 font-medium text-gray-600">공정코드</th>
                      <th className="text-left px-3 py-2 font-medium text-gray-600">공정명</th>
                      <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">작업장</th>
                      <th className="text-right px-3 py-2 font-medium text-gray-600">표준공수</th>
                      <th className="text-right px-3 py-2 font-medium text-gray-600 hidden md:table-cell">준비시간</th>
                      <th className="text-center px-3 py-2 font-medium text-gray-600">검사</th>
                      <th className={`text-left px-3 py-2 font-medium text-gray-600 ${workStandard ? '' : 'hidden md:table-cell'}`}>{workStandard ? '작업표준' : '비고'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!selected.steps || selected.steps.length === 0 ? (
                      <tr><td colSpan={8} className="text-center py-8 text-gray-400">공정 없음</td></tr>
                    ) : selected.steps.map((step, idx) => {
                      const isLast = idx === (selected.steps?.length ?? 0) - 1
                      return (
                        <tr key={step.id} className={`border-b border-gray-100 hover:bg-gray-50 ${step.isInspection ? 'bg-amber-50/30' : ''}`}>
                          <td className="px-3 py-2 text-center">
                            <div className="relative flex items-center justify-center">
                              <span className="w-6 h-6 inline-flex items-center justify-center rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold z-10">
                                {step.sequence}
                              </span>
                              {!isLast && (
                                <div className="absolute top-full left-1/2 -translate-x-1/2 w-0.5 h-3 bg-emerald-200" />
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-gray-600">{step.operationCode}</td>
                          <td className="px-3 py-2 font-medium text-gray-900">{step.operationName}</td>
                          <td className="px-3 py-2 text-gray-600 hidden md:table-cell">
                            <div className="text-[11px]">{step.workCenter?.name}</div>
                            <div className="text-[10px] text-gray-400">{step.workCenter?.code}</div>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <span className="font-semibold text-emerald-700">{Number(step.standardTimeMin).toFixed(1)}</span>
                            <span className="text-gray-400 ml-0.5 text-[10px]">분</span>
                          </td>
                          <td className="px-3 py-2 text-right hidden md:table-cell">
                            <span className="text-amber-600">{Number(step.setupTimeMin).toFixed(1)}</span>
                            <span className="text-gray-400 ml-0.5 text-[10px]">분</span>
                          </td>
                          <td className="px-3 py-2 text-center">
                            {step.isInspection ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                <ClipboardCheck className="w-3 h-3" /> 검사
                              </span>
                            ) : (
                              <span className="text-gray-300 text-[10px]">-</span>
                            )}
                          </td>
                          <td className={`px-3 py-2 text-gray-500 text-[11px] ${workStandard ? '' : 'hidden md:table-cell'}`}>{step.note ?? '-'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                  {/* 합계 푸터 */}
                  {(selected.steps?.length ?? 0) > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-gray-200 bg-gray-50">
                        <td colSpan={4} className="px-3 py-2 text-right text-[11px] text-gray-500 font-medium hidden md:table-cell">합계</td>
                        <td colSpan={4} className="px-3 py-2 text-right text-[11px] text-gray-500 font-medium md:hidden">합계</td>
                        <td className="px-3 py-2 text-right font-bold text-emerald-700">
                          {totalStdTime.toFixed(1)}<span className="text-[10px] ml-0.5 text-gray-400">분</span>
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-amber-600 hidden md:table-cell">
                          {totalSetupTime.toFixed(1)}<span className="text-[10px] ml-0.5 text-gray-400">분</span>
                        </td>
                        <td colSpan={2} className="hidden md:table-cell" />
                        {workStandard && <td className="md:hidden" />}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
