// ─────────────────────────────────────────────────────────────
// ProductionAnalysisScreen – 실적분석 (prod-030)
// 품목별 생산실적 집계 + 양불 현황
// ─────────────────────────────────────────────────────────────
'use client'

import { useEffect, useState } from 'react'
import { kpiAnalysisApi, DESIGN_DEMO_MODE, ProductionAnalysisRow } from '@/lib/api-client'
import { BarChart2, RefreshCw, Search } from 'lucide-react'

type DaysOption = 7 | 30 | 90

export default function ProductionAnalysisScreen({ lossOnly = false, processQuality = false }: { lossOnly?: boolean; processQuality?: boolean } = {}) {
  const [rows, setRows]         = useState<ProductionAnalysisRow[]>([])
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState<string | null>(null)
  const [days, setDays]         = useState<DaysOption>(30)
  const [search, setSearch]     = useState('')
  const [sortBy, setSortBy]     = useState<'totalQty' | 'defectRate' | 'reportCount'>('totalQty')

  const [tick,setTick]=useState(0)
  useEffect(()=>{
    let stopped=false
    const timer=setTimeout(()=>{
      setLoading(true);setError(null)
      kpiAnalysisApi.getProductionAnalysis(days).then(data=>{if(!stopped)setRows(data)})
        .catch(e=>{if(!stopped){setRows([]);setError(e instanceof Error?e.message:'실적 조회 실패')}})
        .finally(()=>{if(!stopped)setLoading(false)})
    },0)
    return ()=>{stopped=true;clearTimeout(timer)}
  },[days,tick])
  const filtered = rows
    .filter(r => (!lossOnly || r.defectQty > 0) && (!search || r.itemCode.toLowerCase().includes(search.toLowerCase()) || r.itemName.toLowerCase().includes(search.toLowerCase())))
    .sort((a, b) => (sortBy==='totalQty'?a.unit.localeCompare(b.unit):0) || b[sortBy] - a[sortBy])

  // Aggregate and compare only like units. Final-operation reported yield is not total process scrap.
  const byUnit = new Map<string,{unit:string;good:number;defect:number;total:number;max:number}>()
  for(const r of filtered){
    const u=byUnit.get(r.unit)??{unit:r.unit,good:0,defect:0,total:0,max:1}
    u.good+=r.goodQty;u.defect+=r.defectQty;u.total+=r.totalQty;u.max=Math.max(u.max,r.totalQty);byUnit.set(r.unit,u)
  }
  const units=[...byUnit.values()].sort((a,b)=>a.unit.localeCompare(b.unit))
  const qty=(n:number)=>n.toLocaleString('ko-KR',{maximumFractionDigits:3})
  function defectColor(rate: number) {
    if (rate < 1)  return 'text-green-600'
    if (rate < 3)  return 'text-amber-600'
    return 'text-red-600'
  }

  function barWidth(qty: number, unit: string) {
    return Math.round((qty / (byUnit.get(unit)?.max??1)) * 100)
  }

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-blue-600" />
            <h1 className="text-[15px] font-bold text-gray-900">{lossOnly ? '생산 유실 분석' : processQuality ? '최종공정 불량률' : '실적분석'}</h1>
            {DESIGN_DEMO_MODE && <span className="text-xs text-indigo-700">데모 데이터 · 기간 고정 샘플</span>}
            <span className="text-[11px] text-gray-400 hidden md:block">{lossOnly ? '최종 공정 보고의 실제 불량수량만 표시합니다. 원인코드는 원자료에 있을 때만 기록합니다.' : processQuality ? '작업지시별 마지막 공정 ProductionResult 기준입니다. 중간 공정 검사 누계/전체 공정 불량률이 아닙니다.' : '최종 공정 보고 양품·불량 실적 (공정별 누적 불량과 구분)'}</span>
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
              onClick={()=>setTick(n=>n+1)}
              className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded text-gray-600"
            >
              <RefreshCw className="w-3 h-3" /> 새로고침
            </button>
          </div>
        </div>
      </div>

      <div className="p-4 shrink-0">
        <div className="text-xs text-gray-500 mb-2">검색 결과 {filtered.length}종 · 단위별 최종 공정 보고 실적</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {units.map(u=><div key={u.unit} className="bg-white border rounded p-3 text-xs">
          <div className="font-bold">총 생산 수량 <span>{qty(u.total)} {u.unit}</span></div>
          <div>양품 {qty(u.good)} · 불량 {qty(u.defect)} {u.unit}</div>
          <div>불량률 {u.total>0?(u.defect/u.total*100).toFixed(2)+'%':'분모 0 · 계산 안 함'}</div>
        </div>)}
        </div>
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
                  <th className="text-left px-3 py-2 font-medium text-gray-600">동일 단위 생산량 분포</th>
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
                    <td className="px-3 py-2 text-right font-bold text-gray-900">{qty(r.totalQty)} {r.unit}</td>
                    <td className="px-3 py-2 text-right text-green-600 hidden md:table-cell">{qty(r.goodQty)}</td>
                    <td className="px-3 py-2 text-right text-red-500 hidden md:table-cell">{qty(r.defectQty)}</td>
                    <td className={`px-3 py-2 text-right font-medium ${defectColor(r.defectRate)}`}>{r.defectRate.toFixed(2)}%</td>
                    <td className="px-3 py-2 w-32">
                      <div className="flex flex-col gap-0.5">
                        {/* 양품 바 */}
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-green-400 rounded-full"
                            style={{ width: `${barWidth(r.goodQty,r.unit)}%` }}
                          />
                        </div>
                        {/* 불량 바 */}
                        {r.defectQty > 0 && (
                          <div className="h-1 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-red-400 rounded-full"
                              style={{ width: `${barWidth(r.defectQty,r.unit)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right text-gray-500 hidden md:table-cell">{r.reportCount}건</td>
                  </tr>
                ))}
              </tbody>

            </table>
          </div>
        )}
      </div>
    </div>
  )
}
