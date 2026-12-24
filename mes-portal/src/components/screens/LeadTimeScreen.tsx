'use client'

import { useCallback, useEffect, useState } from 'react'
import { Clock, RefreshCw, Search, AlertCircle } from 'lucide-react'
import { workOrderApi, type WorkOrder, type WoStatus } from '@/lib/api-client'

const label: Record<WoStatus, string> = { PLANNED: '계획', RELEASED: '릴리즈', IN_PROGRESS: '진행 중', ON_HOLD: '보류', COMPLETED: '완료', CLOSED: '마감', CANCELLED: '취소' }
const when = (value: string) => new Date(value).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })
function spanMinutes(start?: string, end?: string): number | null {
  if (!start || !end) return null
  const a = Date.parse(start), b = Date.parse(end)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null
  return Math.round((b - a) / 60000)
}
function duration(value: number | null): string {
  if (value === null) return '기간 데이터 없음/오류'
  if (value < 60) return value + '분'
  return (value / 60).toFixed(2) + '시간 (' + value + '분)'
}
function actualSpan(row: WorkOrder): string {
  if (row.actualStart && row.actualEnd) return '완료 ' + duration(spanMinutes(row.actualStart, row.actualEnd))
  if (row.actualEnd && !row.actualStart) return '실적 시각 오류 (시작 없음)'
  if (row.actualStart && !row.actualEnd) {
    const elapsed = spanMinutes(row.actualStart, new Date().toISOString())
    return elapsed === null ? '진행 중 경과시간 오류' : '진행 중 경과 ' + duration(elapsed)
  }
  return row.status === 'COMPLETED' || row.status === 'CLOSED' ? '완료 시각 누락' : '미시작'
}

export default function LeadTimeScreen() {
  const [rows, setRows] = useState<WorkOrder[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [status, setStatus] = useState<WoStatus | ''>('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const limit = 50
  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const result = await workOrderApi.list({ page, limit, status: status || undefined, search: search.trim() || undefined })
      setRows(result.data ?? []); setTotal(result.total ?? 0)
    } catch (e) {
      setRows([]); setTotal(0); setError(e instanceof Error ? e.message : '작업지시 Lead Time을 조회하지 못했습니다.')
    } finally { setLoading(false) }
  }, [page, search, status, tick])
  useEffect(() => { void load() }, [load])
  const pageCount = Math.max(1, Math.ceil(total / limit))

  return (
    <main className="flex h-full flex-col overflow-hidden bg-gray-50">
      <header className="flex flex-wrap items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
        <Clock className="h-4 w-4 text-blue-600" />
        <h1 className="text-sm font-bold text-gray-900">Lead Time 분석</h1>
        <span className="text-[11px] text-gray-500">WO별 계획기간·실제 시작→완료 경과시간 (현지 표시, 절대시각 차이 계산)</span>
        <button type="button" aria-label="새로고침" onClick={() => setTick(v => v + 1)} className="ml-auto rounded p-2 text-gray-500 hover:bg-gray-100"><RefreshCw className="h-4 w-4" /></button>
      </header>
      <section className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-4">
        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-white p-3">
          <label className="flex min-w-52 flex-col gap-1 text-[11px] text-gray-600">WO 검색
            <span className="relative"><Search className="absolute left-2 top-2 h-3 w-3 text-gray-400" /><input value={search} onChange={e => { setPage(1); setSearch(e.target.value) }} placeholder="WO 번호 · 품목" className="rounded border py-1.5 pl-7 pr-2 text-xs" /></span>
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-gray-600">상태
            <select aria-label="상태 필터" value={status} onChange={e => { setPage(1); setStatus(e.target.value as WoStatus | '') }} className="rounded border px-3 py-1.5 text-xs">
              <option value="">전체</option>{Object.entries(label).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
            </select>
          </label>
        </div>
        {error && <div role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-xs text-red-700"><AlertCircle className="mr-2 inline h-4 w-4" />{error}</div>}
        <div className="min-h-48 overflow-hidden rounded-lg border bg-white">
          <div className="border-b px-4 py-3 text-xs font-semibold text-gray-700">작업지시 {total}건 · 같은 품목/단위도 WO별 개별 표시</div>
          {loading ? <div className="p-8 text-center text-xs text-gray-400">Lead Time 조회 중…</div> :
           rows.length === 0 ? <div className="p-8 text-center text-xs text-gray-400">조회 조건에 맞는 작업지시가 없습니다.</div> :
           <div className="overflow-x-auto"><table className="w-full text-xs">
             <thead className="bg-gray-50 text-gray-600"><tr><th className="px-3 py-2 text-left">WO</th><th className="px-3 py-2 text-left">품목</th><th className="px-3 py-2 text-left">상태</th><th className="px-3 py-2 text-left">계획 시작→종료</th><th className="px-3 py-2 text-left">계획 기간</th><th className="px-3 py-2 text-left">실제 시작→종료</th><th className="px-3 py-2 text-left">실제 경과</th></tr></thead>
             <tbody className="divide-y">
               {rows.map(row => <tr key={row.id} data-wo-id={row.id} className="hover:bg-blue-50/40">
                 <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-blue-700">{row.woNumber}</td>
                 <td className="px-3 py-2">{row.item.itemCode} · {row.item.name} <span className="text-gray-400">({row.item.unit})</span></td>
                 <td className="px-3 py-2">{label[row.status]}</td>
                 <td className="whitespace-nowrap px-3 py-2 text-gray-600">{when(row.plannedStart)} → {when(row.plannedEnd)}</td>
                 <td className="whitespace-nowrap px-3 py-2">{duration(spanMinutes(row.plannedStart, row.plannedEnd))}</td>
                 <td className="whitespace-nowrap px-3 py-2 text-gray-600">{row.actualStart ? when(row.actualStart) : '시작 기록 없음'} → {row.actualEnd ? when(row.actualEnd) : row.actualStart ? '진행 중' : '종료 기록 없음'}</td>
                 <td className="whitespace-nowrap px-3 py-2 font-medium">{actualSpan(row)}</td>
               </tr>)}
             </tbody>
           </table></div>}
        </div>
        {pageCount > 1 && <nav className="flex items-center justify-between text-xs text-gray-500"><span>{page}/{pageCount} 페이지</span><div className="flex gap-2"><button disabled={page<=1} onClick={()=>setPage(page-1)} className="rounded border bg-white px-3 py-1 disabled:opacity-40">이전</button><button disabled={page>=pageCount} onClick={()=>setPage(page+1)} className="rounded border bg-white px-3 py-1 disabled:opacity-40">다음</button></div></nav>}
        <p className="text-[10px] text-gray-500">완료 WO만 실제 lead time으로 비교합니다. 진행 중 WO는 종료시간이 없어 경과로만 표시합니다. rework 링크는 목록 API에서 제공되지 않아 WO별로 유지하며 품목별 합계로 합치지 않습니다.</p>
      </section>
    </main>
  )
}
