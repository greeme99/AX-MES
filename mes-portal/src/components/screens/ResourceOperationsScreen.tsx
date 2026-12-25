'use client'

import { useCallback, useEffect, useState } from 'react'
import { DESIGN_DEMO_MODE, planExceptionApi, type ResourceOperationDraftRow } from '@/lib/api-client'

export default function ResourceOperationsScreen() {
  const [rows, setRows] = useState<ResourceOperationDraftRow[]>([])
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const refresh = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      const result = await planExceptionApi.resourceOperations({ page: 1, limit: 50 })
      setRows(result.data)
      setTotal(result.total)
    } catch (e) {
      setError(e instanceof Error ? e.message : '자원 운영 근거를 조회하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }, [])
  useEffect(() => { if (!DESIGN_DEMO_MODE) void refresh() }, [refresh])

  return <section className="h-full overflow-auto p-4 space-y-4" data-testid="resource-operations-screen">
    <header>
      <h2 className="text-lg font-semibold">자원 운영 근거</h2>
      <p className="text-sm text-amber-700">자원 기준정보·작업달력·작업지시를 참조하는 계획 조정 초안 조회입니다. 승인된 제약, 용량, 실제 배정 또는 계획 변경을 뜻하지 않습니다.</p>
    </header>
    {DESIGN_DEMO_MODE ? <p role="note">데모 읽기 전용 화면입니다. 합성 예시를 운영 자원 상태로 표시하지 않습니다.</p> : <>
      <button type="button" onClick={() => void refresh()} disabled={busy}>새로고침</button>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <p aria-live="polite">참조 초안 {total}건 · 페이지 {rows.length}건 표시 (최대 50건)</p>
      {!busy && !error && rows.length === 0 && <p>자원 또는 작업달력을 참조한 계획 조정 초안이 없습니다.</p>}
      <ul className="space-y-2">
        {rows.map(row => <li key={row.id} className="border rounded p-3" data-testid="resource-operation-row">
          <h3 className="font-medium">{row.draftCode} · {row.title} · {row.status}</h3>
          <p>예외: {row.exception.code} · {row.exception.title} ({row.exception.status})</p>
          <p>근거: {row.exception.causeEvidence}</p>
          <p>자원: {row.resourceBaseline ? `${row.resourceBaseline.code} · ${row.resourceBaseline.name} (${row.resourceBaseline.resourceKind})` : '미참조'}</p>
          {row.resourceBaseline?.workCenter && <p>작업장: {row.resourceBaseline.workCenter.code} · {row.resourceBaseline.workCenter.name}</p>}
          {row.resourceBaseline?.machine && <p>설비: {row.resourceBaseline.machine.machineCode} · {row.resourceBaseline.machine.name}</p>}
          {row.resourceBaseline?.operator && <p>작업자: {row.resourceBaseline.operator.employeeNo} · {row.resourceBaseline.operator.name}</p>}
          <p>자원 유효기간: {row.resourceBaseline?.effectiveFrom?.slice(0, 10) ?? '—'} ~ {row.resourceBaseline?.effectiveTo?.slice(0, 10) ?? '—'} · {row.resourceBaseline?.isActive ? '활성' : '비활성'}</p>
          <p>작업달력: {row.calendar ? `${row.calendar.code} · ${row.calendar.name} (${row.calendar.timeZone})` : '미참조'}</p>
          {row.targetWorkOrder && <p>작업지시: {row.targetWorkOrder.woNumber} · {row.targetWorkOrder.status} · {row.targetWorkOrder.item.itemCode} · {row.targetWorkOrder.item.name} ({row.targetWorkOrder.item.unit})</p>}
          <p>제안 구간: {row.proposedStart?.slice(0, 16).replace('T', ' ') ?? '미지정'} ~ {row.proposedEnd?.slice(0, 16).replace('T', ' ') ?? '미지정'}</p>
          <p>조정 근거: {row.justification}</p>
        </li>)}
      </ul>
    </>}
  </section>
}
