// ─────────────────────────────────────────────────────────────
// BomDesignScreen – BOM 설계 화면 (design-002)
// BOM 목록 + 선택 시 BOM 라인 상세
// ─────────────────────────────────────────────────────────────
'use client'

import { useEffect, useState, useCallback } from 'react'
import { bomApi, DESIGN_DEMO_MODE, type Bom, type BomSummary } from '@/lib/api-client'
import {
  Layers, RefreshCw, Search, ChevronRight,
  CheckCircle2, Plus, Package, XCircle,
} from 'lucide-react'

const ITEM_TYPE_LABEL: Record<string, string> = {
  PRODUCT:      '완제품',
  SEMI: '반제품',
  SEMI_PRODUCT: '반제품',
  MATERIAL: '원자재',
  RAW_MATERIAL: '원자재',
  COMPONENT:    '부품',
  CONSUMABLE:   '소모품',
}

const ITEM_TYPE_COLOR: Record<string, string> = {
  PRODUCT:      'text-blue-700  bg-blue-50  border-blue-200',
  SEMI:         'text-purple-700 bg-purple-50 border-purple-200',
  SEMI_PRODUCT: 'text-purple-700 bg-purple-50 border-purple-200',
  MATERIAL:     'text-amber-700  bg-amber-50  border-amber-200',
  RAW_MATERIAL: 'text-amber-700  bg-amber-50  border-amber-200',
  COMPONENT:    'text-teal-700   bg-teal-50   border-teal-200',
  CONSUMABLE:   'text-gray-600   bg-gray-50   border-gray-200',
}

export default function BomDesignScreen() {
  const [summary, setSummary]     = useState<BomSummary | null>(null)
  const [boms, setBoms]           = useState<Bom[]>([])
  const [selected, setSelected]   = useState<Bom | null>(null)
  const [loading, setLoading]     = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError]         = useState<string | null>(null)
  const [search, setSearch]       = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('ALL')
  const [activeOnly, setActiveOnly] = useState(true)

  const loadList = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [sum, list] = await Promise.all([
        bomApi.summary(),
        bomApi.list({
          q: search || undefined,
          itemType: typeFilter !== 'ALL' ? typeFilter : undefined,
          activeOnly,
          limit: 100,
        }),
      ])
      setSummary(sum)
      setBoms(list.data ?? [])
    } catch {
      setError('BOM 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setLoading(false)
    }
  }, [search, typeFilter, activeOnly])

  useEffect(() => { loadList() }, [loadList])

  const selectBom = useCallback(async (bom: Bom) => {
    if (selected?.id === bom.id) { setSelected(null); return }
    setDetailLoading(true)
    try {
      const detail = await bomApi.get(bom.id)
      setSelected(detail)
    } catch {
      setError('BOM 상세를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setDetailLoading(false)
    }
  }, [selected])

  const totalByUnit = new Map<string,number>()
  for (const line of selected?.lines ?? []) {
    const unit = line.componentItem.unit?.trim() || '단위 미지정'
    totalByUnit.set(unit, (totalByUnit.get(unit) ?? 0) + Number(line.quantity))
  }
  const totalQuantityLabel = [...totalByUnit].map(([unit,qty]) => `${qty.toLocaleString('en-US',{minimumFractionDigits:3,maximumFractionDigits:6,useGrouping:false})} ${unit}`).join(' / ') || '—'

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600" />
            <h1 className="text-[15px] font-bold text-gray-900">BOM 설계</h1>
            {DESIGN_DEMO_MODE && <span className="text-[11px] text-blue-700">데모 데이터 · 조회 전용</span>}
            <span className="text-[11px] text-gray-400 hidden md:block">자재 구성 기준정보</span>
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
            { label: '전체 BOM',    value: summary.total,      border: 'border-gray-200',   icon: <Layers className="w-4 h-4 text-gray-400" /> },
            { label: '활성 BOM',    value: summary.active,     border: 'border-green-200',  icon: <CheckCircle2 className="w-4 h-4 text-green-500" /> },
            { label: '비활성',      value: summary.inactive,   border: 'border-gray-200',   icon: <XCircle className="w-4 h-4 text-gray-400" /> },
            { label: '전체 BOM 라인', value: summary.totalLines, border: 'border-blue-200', icon: <Package className="w-4 h-4 text-blue-500" /> },
          ].map(k => (
            <div key={k.label} className={`bg-white rounded-lg border ${k.border} p-3 flex items-center gap-3`}>
              {k.icon}
              <div>
                <div className="text-[11px] text-gray-500">{k.label}</div>
                <div className="text-[18px] font-bold text-gray-900">{k.value}</div>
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
          {Object.entries(ITEM_TYPE_LABEL).filter(([key]) => key !== 'SEMI' && key !== 'MATERIAL').map(([k, v]) => (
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

        {/* 왼쪽: BOM 목록 */}
        <div className={`${selected ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-80 shrink-0 border-r border-gray-200 overflow-hidden bg-white`}>
          <div className="px-3 py-2 border-b border-gray-100 text-[11px] text-gray-500 bg-gray-50 shrink-0">
            BOM 목록 ({boms.length}건)
          </div>
          <div className="flex-1 overflow-y-auto">
            {error && <div className="text-[12px] text-red-500 p-3">{error}</div>}
            {loading ? (
              <div className="flex items-center justify-center h-20 text-[12px] text-gray-400 gap-2">
                <span className="w-3.5 h-3.5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                로딩 중…
              </div>
            ) : boms.length === 0 ? (
              <div className="text-center py-10 text-[13px] text-gray-400">BOM 없음</div>
            ) : (
              boms.map(bom => {
                const typeCfg = ITEM_TYPE_COLOR[bom.parentItem.itemType] ?? 'text-gray-600 bg-gray-50 border-gray-200'
                const isSelected = selected?.id === bom.id
                return (
                  <button
                    key={bom.id}
                    onClick={() => selectBom(bom)}
                    className={`w-full text-left px-3 py-2.5 border-b border-gray-100 hover:bg-blue-50/60 transition-colors ${isSelected ? 'bg-blue-50 border-l-2 border-l-blue-500' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-gray-900 truncate">{bom.parentItem.itemCode}</div>
                        <div className="text-[11px] text-gray-500 truncate">{bom.parentItem.name}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded border ${typeCfg}`}>
                          {ITEM_TYPE_LABEL[bom.parentItem.itemType] ?? bom.parentItem.itemType}
                        </span>
                        <span className="text-[10px] text-gray-400">v{bom.version}</span>
                        <ChevronRight className="w-3 h-3 text-gray-300" />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-[9px] px-1.5 py-0.5 rounded ${bom.isActive ? 'text-green-700 bg-green-50' : 'text-gray-500 bg-gray-100'}`}>
                        {bom.isActive ? '활성' : '비활성'}
                      </span>
                      <span className="text-[10px] text-gray-400">
                        {bom._count?.lines ?? 0}개 구성품
                      </span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* 오른쪽: BOM 상세 */}
        <div className={`${selected ? 'flex' : 'hidden md:flex'} flex-1 flex-col overflow-hidden bg-gray-50`}>
          {!selected ? (
            <div className="flex items-center justify-center h-full text-[13px] text-gray-400">
              ← 왼쪽 목록에서 BOM을 선택하세요
            </div>
          ) : detailLoading ? (
            <div className="flex items-center justify-center h-full gap-2 text-[13px] text-gray-400">
              <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
              로딩 중…
            </div>
          ) : (
            <div className="flex-1 overflow-auto p-4">

              {/* 모바일 뒤로가기 */}
              <button
                onClick={() => setSelected(null)}
                className="md:hidden flex items-center gap-1 text-[12px] text-blue-600 mb-3"
              >
                ← 목록으로
              </button>

              {/* BOM 헤더 카드 */}
              <div className="bg-white rounded-lg border border-gray-200 p-4 mb-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[18px] font-bold text-gray-900">{selected.parentItem.itemCode}</span>
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded border ${ITEM_TYPE_COLOR[selected.parentItem.itemType]}`}>
                        {ITEM_TYPE_LABEL[selected.parentItem.itemType]}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded ${selected.isActive ? 'text-green-700 bg-green-50' : 'text-gray-500 bg-gray-100'}`}>
                        {selected.isActive ? '활성' : '비활성'}
                      </span>
                    </div>
                    <div className="text-[13px] text-gray-600">{selected.parentItem.name}</div>
                    {selected.note && <div className="text-[11px] text-gray-400 mt-1">{selected.note}</div>}
                  </div>
                  <div className="text-right text-[11px] text-gray-500">
                    <div>버전 <span className="font-semibold text-gray-800">v{selected.version}</span></div>
                    <div>단위 <span className="font-semibold text-gray-800">{selected.parentItem.unit}</span></div>
                    <div>유효일 <span className="text-gray-700">{selected.effectiveFrom?.slice(0, 10)}</span></div>
                  </div>
                </div>
              </div>

              {/* BOM 라인 테이블 */}
              <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="px-3 py-2 border-b border-gray-100 text-[12px] font-medium text-gray-700 bg-gray-50 flex items-center justify-between">
                  <span>BOM 구성 ({selected.lines?.length ?? 0}개 자재)</span>
                  <span className="text-[11px] text-gray-400">총 소요량 {totalQuantityLabel}</span>
                </div>
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50">
                      <th className="text-center px-3 py-2 font-medium text-gray-600 w-10">순서</th>
                      <th className="text-left px-3 py-2 font-medium text-gray-600">품목코드</th>
                      <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">품목명</th>
                      <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">유형</th>
                      <th className="text-right px-3 py-2 font-medium text-gray-600">소요량</th>
                      <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">단위</th>
                      <th className="text-right px-3 py-2 font-medium text-gray-600 hidden md:table-cell">스크랩율</th>
                      <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">비고</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!selected.lines || selected.lines.length === 0 ? (
                      <tr><td colSpan={8} className="text-center py-8 text-gray-400">BOM 라인 없음</td></tr>
                    ) : selected.lines.map(line => {
                      const typeCfg = ITEM_TYPE_COLOR[line.componentItem.itemType] ?? 'text-gray-600 bg-gray-50 border-gray-200'
                      const scrap = Number(line.scrapRate)
                      return (
                        <tr key={line.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="px-3 py-2 text-center">
                            <span className="w-5 h-5 inline-flex items-center justify-center rounded-full bg-gray-100 text-gray-600 text-[10px] font-bold">
                              {line.sequence}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono font-medium text-blue-700">{line.componentItem.itemCode}</td>
                          <td className="px-3 py-2 text-gray-700 hidden md:table-cell">{line.componentItem.name}</td>
                          <td className="px-3 py-2 hidden md:table-cell">
                            <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded border ${typeCfg}`}>
                              {ITEM_TYPE_LABEL[line.componentItem.itemType] ?? line.componentItem.itemType}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-gray-900">{Number(line.quantity).toFixed(3)}</td>
                          <td className="px-3 py-2 text-gray-500 hidden md:table-cell">{line.componentItem.unit}</td>
                          <td className="px-3 py-2 text-right hidden md:table-cell">
                            {scrap > 0
                              ? <span className="text-amber-600 font-medium">{(scrap * 100).toFixed(1)}%</span>
                              : <span className="text-gray-300">-</span>}
                          </td>
                          <td className="px-3 py-2 text-gray-400 text-[11px] hidden md:table-cell">{line.note ?? '-'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
