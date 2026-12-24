'use client'

import { useEffect, useState } from 'react'
import { inspectionApi, type InspectionMonitoring, type InspectionType } from '@/lib/api-client'
import { isDemoMode } from '@/lib/runtime-mode'

type View = { inspectionType: InspectionType; groupBy: 'day' | 'workCenter' | 'workOrder'; title: string; description: string }
const views: Record<string, View> = {
  'qa-002': { inspectionType: 'IN_PROCESS', groupBy: 'day', title: '공정품질 현황 모니터링', description: '공정검사 기록을 업무일별로 집계합니다.' },
  'qa-003': { inspectionType: 'IN_PROCESS', groupBy: 'workCenter', title: '공정품질 비교 모니터링', description: '공정검사 기록을 작업장별로 비교합니다.' },
  'mfgq-031': { inspectionType: 'OUTGOING', groupBy: 'workOrder', title: '출하품질 검사 모니터링', description: '출하검사 기록을 작업지시별로 집계합니다. 출하 승인 또는 출고 상태는 의미하지 않습니다.' },
  'qa-031': { inspectionType: 'INCOMING', groupBy: 'workOrder', title: '입고 검사 기록 조회', description: 'INCOMING 검사 레코드만 표시합니다. 구매입고/실물 입고전표와 수량 대사는 포함되지 않습니다.' },
}

function dateString(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
export default function InspectionMonitoringScreen({ screenId = 'qa-002' }: { screenId?: string }) {
  const view = views[screenId] ?? views['qa-002']
  const today = dateString(new Date())
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [data, setData] = useState<InspectionMonitoring | null>(null)
  const [error, setError] = useState('')
  const demo = isDemoMode()
  useEffect(() => {
    if (demo) return
    let active = true
    setError('')
    inspectionApi.monitoring({ inspectionType: view.inspectionType, from, to, groupBy: view.groupBy })
      .then(result => { if (active) setData(result) })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : '검사 집계를 불러오지 못했습니다.') })
    return () => { active = false }
  }, [demo, from, to, view])
  return <section className="h-full overflow-auto bg-white p-5" aria-label={view.title}>
    <div className="mb-4"><h1 className="text-lg font-semibold text-gray-900">{view.title}</h1><p className="mt-1 text-sm text-gray-500">{view.description}</p></div>
    <div className="mb-4 flex flex-wrap items-end gap-3 rounded border border-gray-200 bg-gray-50 p-3">
      <label className="text-xs text-gray-600">시작일<input aria-label="시작일" type="date" value={from} onChange={event => setFrom(event.target.value)} className="mt-1 block rounded border bg-white px-2 py-1 text-sm" /></label>
      <label className="text-xs text-gray-600">종료일<input aria-label="종료일" type="date" value={to} onChange={event => setTo(event.target.value)} className="mt-1 block rounded border bg-white px-2 py-1 text-sm" /></label>
      <span className="text-xs text-gray-500">유형: {view.inspectionType} · 최대 31일 · {data?.timeZone ?? 'Asia/Seoul'}</span>
    </div>
    {demo ? <p className="rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">실제 검사 기록 조회는 데모 모드에서 제공하지 않습니다.</p> : error ? <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p> : !data ? <p className="p-4 text-sm text-gray-500">검사 집계를 불러오는 중…</p> : <>
      <p className="mb-3 text-sm text-gray-700">검사 기록 {data.summary.inspectionCount}건 · 합격 {data.summary.passedRecords}건 · 불합격 {data.summary.failedRecords}건 · 조건부 {data.summary.conditionalRecords}건</p>
      {data.groups.length === 0 ? <p className="rounded border border-gray-200 p-5 text-sm text-gray-500">선택 기간에 해당 검사 기록이 없습니다.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] border-collapse text-left text-sm"><thead><tr className="border-b bg-gray-50 text-xs text-gray-600"><th className="p-2">집계</th><th className="p-2">품목 단위</th><th className="p-2">기록</th><th className="p-2">검사 수량</th><th className="p-2">합격 수량</th><th className="p-2">불량 수량</th><th className="p-2">수량 불량률</th></tr></thead><tbody>{data.groups.map(row => <tr key={`${row.groupKey}:${row.unitCode}`} className="border-b"><td className="p-2">{row.label}{row.detailCode ? <span className="ml-2 text-xs text-gray-500">{row.detailCode}</span> : null}</td><td className="p-2">{row.unitCode}</td><td className="p-2">{row.inspectionCount}</td><td className="p-2">{row.inspectedQty}</td><td className="p-2">{row.passQty}</td><td className="p-2">{row.failQty}</td><td className="p-2">{row.failRatePct === null ? '— (분모 0)' : `${row.failRatePct}%`}</td></tr>)}</tbody></table></div>}
      <p className="mt-3 text-xs text-gray-500">{data.definition}</p>
    </>}
  </section>
}
