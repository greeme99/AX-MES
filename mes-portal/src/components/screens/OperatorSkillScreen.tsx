'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { DESIGN_DEMO_MODE, operatorApi, type Operator } from '@/lib/api-client'

export default function OperatorSkillScreen() {
  const [rows, setRows] = useState<Operator[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  const load = useCallback(async () => {
    if (DESIGN_DEMO_MODE) return
    setBusy(true); setError('')
    try {
      const result = await operatorApi.list({ limit: 200 })
      setRows(result.data.filter(row => row.isActive))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '작업자 skill 기록을 불러오지 못했습니다.')
    } finally { setBusy(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  const visible = useMemo(() => {
    const q = filter.trim().toLocaleLowerCase()
    return rows.filter(row => !q || [row.employeeNo, row.name, row.department ?? '', ...row.skills].some(value => value.toLocaleLowerCase().includes(q)))
  }, [filter, rows])
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of rows) for (const skill of new Set(row.skills)) map.set(skill, (map.get(skill) ?? 0) + 1)
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [rows])
  return <section className="h-full overflow-auto bg-white p-5" aria-label="다능공 skill 기록">
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-lg font-semibold text-gray-900">다능공 skill 기록</h1><p className="mt-1 text-sm text-gray-500">작업자에 저장된 skill 태그를 조회합니다. 자격증, 숙련도, 인증 유효기간을 뜻하지 않습니다.</p></div>
      {!DESIGN_DEMO_MODE && <button type="button" onClick={() => void load()} disabled={busy} className="rounded border px-3 py-1.5 text-sm disabled:opacity-50">새로고침</button>}
    </header>
    {DESIGN_DEMO_MODE ? <p className="rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">데모 모드에서는 실제 작업자 skill 기록을 제공하지 않습니다.</p> : error ? <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p> : <>
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2"><div className="rounded border bg-gray-50 p-3"><span className="text-xs text-gray-500">활성 작업자 조회</span><strong className="mt-1 block text-xl">{rows.length}</strong></div><div className="rounded border bg-gray-50 p-3"><span className="text-xs text-gray-500">기록된 skill 종류</span><strong className="mt-1 block text-xl">{counts.length}</strong></div></div>
      <div className="mb-3 flex flex-wrap items-center gap-2"><input aria-label="작업자 또는 skill 검색" value={filter} onChange={event => setFilter(event.target.value)} placeholder="사번, 이름, 부서, skill 검색" className="min-w-60 rounded border px-3 py-2 text-sm"/><span className="text-xs text-gray-500">현재 API 페이지의 활성 작업자 중 최대 200명 · 기록된 태그만</span></div>
      {busy ? <p className="p-4 text-sm text-gray-500">불러오는 중…</p> : visible.length === 0 ? <p className="rounded border p-5 text-sm text-gray-500">{rows.length ? '조건에 맞는 skill 기록이 없습니다.' : '활성 작업자 또는 기록된 skill이 없습니다.'}</p> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] border-collapse text-left text-sm"><thead><tr className="border-b bg-gray-50 text-xs text-gray-600"><th className="p-2">사번</th><th className="p-2">작업자</th><th className="p-2">부서</th><th className="p-2">기록된 skill</th></tr></thead><tbody>{visible.map(row => <tr key={row.id} className="border-b"><td className="p-2 font-mono">{row.employeeNo}</td><td className="p-2">{row.name}</td><td className="p-2">{row.department || '—'}</td><td className="p-2">{row.skills.length ? row.skills.map(skill => <span key={skill} className="mr-1 inline-block rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700">{skill}</span>) : <span className="text-gray-400">기록 없음</span>}</td></tr>)}</tbody></table></div>}
      <p className="mt-3 text-xs text-gray-500">Skill 태그는 Operator.skills에 저장된 단순 문자열입니다. 자격 인정/만료 정보가 없어 자격 충족 여부를 판정하지 않습니다.</p>
    </>}
  </section>
}
