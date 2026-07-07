// ─────────────────────────────────────────────────────────────
// ProductionAnalysisScreen – 실적분석 (prod-030)
// 품목별 생산실적 집계 + 양불 현황
// ─────────────────────────────────────────────────────────────
'use client'

import { useEffect, useState } from 'react'
import { kpiAnalysisApi, ProductionAnalysisRow } from '@/lib/api-client'
import { BarChart2, RefreshCw, Package, CheckCircle2, AlertTriangle, Search } from 'lucide-react'

type DaysOption = 7 | 30 | 90

export default function ProductionAnalysisScreen() {
  const [rows, setRows]         = useState<ProductionAnalysisRow[]>([])
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState<string | null>(null)
  const [days, setDays]         = useState<DaysOption>(30)
  const [search, setSearch]     = useState('')
  const [sortBy, setSortBy]     = useState<'totalQty' | 'defectRate' | 'reportCount'>('totalQty')

  const load = async (d: DaysOption) => {
    setLoading(true); setError(null)
    try {
      const data = await kpiAnalysisApi.getProductionAnalysis(d)
      setRows(data)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load(days) }, [days])

  const filtered = rows
    .filter(r => !search || r.itemCode.toLowerCase().includes(search.toLowerCase()) || r.itemName.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => b[sortBy] - a[sortBy])

  // 집계 요약
  const totalGood   = rows.reduce((s, r) => s + r.goodQty, 0)
  const totalDefect = rows.reduce((s, r) => s + r.defectQty, 0)
  const totalAll    = totalGood + totalDefect
  const overallDefectRate = totalAll > 0 ? Math.round((totalDefect / totalAll) * 10000) / 100 : 0
  const maxTotal = Math.max(...rows.map(r => r.totalQty), 1)

  function defectColor(rate: number) {
    if (rate < 1)  return 'text-green-600'
    if (rate < 3)  return 'text-amber-600'
    return 'text-red-600'
  }

  function barWidth(qty: number) {
    return Math.round((qty / maxTotal) * 100)
  }

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-blue-600" />
            <h1 className="text-[15px] font-bold text-gray-900">실적분석</h1>
            <span className="text-[11px] text-gray-400 hidden md:block">품목별 생산 실적 집계</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* 기간 선택 */}
            <div className="flex rounded-md overflow-hidden border border-gray-200 text-[12px]">
              {([7, 30, 90] as DaysOption[]).map(d => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className={`px-3 py-1.5 ${days === d ? 'bg-blue-600 text-white font-medium' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                >
                  {d}일
                </button>
              ))}
            </div>
            <button
              onClick={() => load(days)}
              className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded text-gray-600"
            >
              <RefreshCw className="w-3 h-3" /> 새로고침
            </button>
          </div>
        </div>
      </div>

      {/* KPI 카드 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 shrink-0">
        {[
          {
            label: '품목 종류',
            value: rows.length,
            unit: '종',
            icon: <Package className="w-4 h-4 text-blue-500" />,
            border: 'border-blue-200',
          },
          {
            label: '총 생산 수량',
            value: totalAll.toLocaleString(),
            unit: 'EA',
            icon: <BarChart2 className="w-4 h-4 text-indigo-500" />,
            border: 'border-indigo-200',
          },
          {
            label: '양품 수량',
            value: totalGood.toLocaleString(),
            unit: 'EA',
            icon: <CheckCircle2 className="w-4 h-4 text-green-500" />,
            border: 'border-green-200',
          },
          {
            label: '전체 불량률',
            value: overallDefectRate,
            unit: '%',
            icon: <AlertTriangle className="w-4 h-4 text-red-500" />,
            border: overallDefectRate >= 3 ? 'border-red-300' : overallDefectRate >= 1 ? 'border-amber-300' : 'border-gray-200',
            valueColor: defectColor(overallDefectRate),
          },
        ].map(k => (
          <div key={k.label} className={`bg-white rounded-lg border ${k.border} p-3 flex items-center gap-3`}>
            <div className="shrink-0">{k.icon}</div>
            <div>
              <div className="text-[11px] text-gray-500">{k.label}</div>
              <div className={`text-[18px] font-bold ${(k as any).valueColor ?? 'text-gray-900'}`}>
                {k.value}<span className="text-[11px] font-normal ml-0.5 text-gray-400">{k.unit}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 검색 + 정렬 */}
      <div className="px-4 pb-2 flex items-center gap-3 flex-wrap shrink-0">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input
            type="text"
            placeholder="품목코드 · 품목명 검색"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-8 text-[12px] border border-gray-200 rounded px-3 py-1.5 bg-white w-52"
          />
        </div>
        <div className="flex items-center gap-1.5 text-[12px]">
          <span className="text-gray-500">정렬:</span>
          {([
            { key: 'totalQty',    label: '생산량' },
            { key: 'defectRate',  label: '불량률' },
            { key: 'reportCount', label: '실적건수' },
          ] as const).map(opt => (
            <button
              key={opt.key}
              onClick={() => setSortBy(opt.key)}
              className={`px-2 py-1 rounded border ${sortBy === opt.key ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 테이블 */}
      <div className="flex-1 overflow-auto px-4 pb-4 min-h-0">
        {error && <div className="text-[12px] text-red-500 bg-red-50 border border-red-200 rounded p-3 mb-3">{error}</div>}
        {loading ? (
          <div className="flex items-center justify-center h-32 text-[13px] text-gray-400 gap-2">
            <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
            로딩 중…
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left px-3 py-2 font-medium text-gray-600 w-8">#</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600">품목코드</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">품목명</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600">생산 수량</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600 hidden md:table-cell">양품</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600 hidden md:table-cell">불량</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600">불량률</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600">생산량 분포</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600 hidden md:table-cell">실적건수</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={9} className="text-center py-10 text-gray-400">실적 데이터가 없습니다</td></tr>
                ) : filtered.map((r, i) => (
                  <tr key={r.itemCode} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-3 py-2 text-gray-400">{i+1}</td>
                    <td className="px-3 py-2 font-mono font-medium text-blue-700">{r.itemCode}</td>
                    <td className="px-3 py-2 text-gray-700 hidden md:table-cell">{r.itemName}</td>
                    <td className="px-3 py-2 text-right font-bold text-gray-900">{r.totalQty.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-green-600 hidden md:table-cell">{r.goodQty.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-red-500 hidden md:table-cell">{r.defectQty.toLocaleString()}</td>
                    <td className={`px-3 py-2 text-right font-medium ${defectColor(r.defectRate)}`}>{r.defectRate.toFixed(2)}%</td>
                    <td className="px-3 py-2 w-32">
                      <div className="flex flex-col gap-0.5">
                        {/* 양품 바 */}
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-green-400 rounded-full"
                            style={{ width: `${barWidth(r.goodQty)}%` }}
                          />
                        </div>
                        {/* 불량 바 */}
                        {r.defectQty > 0 && (
                          <div className="h-1 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-red-400 rounded-full"
                              style={{ width: `${barWidth(r.defectQty)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right text-gray-500 hidden md:table-cell">{r.reportCount}건</td>
                  </tr>
                ))}
              </tbody>
              {filtered.length > 0 && (
                <tfoot>
                  <tr className="bg-gray-50 border-t-2 border-gray-200 font-medium">
                    <td colSpan={3} className="px-3 py-2 text-gray-600 text-[12px] hidden md:table-cell">합계 ({filtered.length}종)</td>
                    <td colSpan={3} className="px-3 py-2 text-gray-600 text-[12px] md:hidden">합계 ({filtered.length}종)</td>
                    <td className="px-3 py-2 text-right font-bold text-gray-900">{filtered.reduce((s,r)=>s+r.totalQty,0).toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-green-600 hidden md:table-cell">{filtered.reduce((s,r)=>s+r.goodQty,0).toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-red-500 hidden md:table-cell">{filtered.reduce((s,r)=>s+r.defectQty,0).toLocaleString()}</td>
                    <td className={`px-3 py-2 text-right font-medium ${defectColor(overallDefectRate)}`}>{overallDefectRate.toFixed(2)}%</td>
                    <td className="px-3 py-2 hidden md:table-cell" />
                    <td className="px-3 py-2 text-right text-gray-500 hidden md:table-cell">{filtered.reduce((s,r)=>s+r.reportCount,0)}건</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
