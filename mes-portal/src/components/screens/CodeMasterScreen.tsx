'use client'
import { useCallback, useEffect, useState } from 'react'
import { codeMasterApi, CodeMasterEntry, CodeMasterHistory, DESIGN_DEMO_MODE } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

const domains = ['PROD_CATEGORY', 'PROD_COMMON', 'SYS_COMMON'] as const
const domainLabel: Record<string, string> = { PROD_CATEGORY: '생산 카테고리', PROD_COMMON: '생산 공통 코드', SYS_COMMON: '시스템 공통 코드' }
export default function CodeMasterScreen({ domainKey }: { domainKey?: string }) {
  const { can } = useAuth()
  const [scope, setScope] = useState(domainKey ?? 'ALL')
  const [createDomain, setCreateDomain] = useState(domainKey ?? 'PROD_COMMON')
  const [rows, setRows] = useState<CodeMasterEntry[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState(''); const [name, setName] = useState('')
  const [history, setHistory] = useState<{ id: string; rows: CodeMasterHistory[] } | null>(null)
  const canWrite = !DESIGN_DEMO_MODE && can('code-master:*')
  const load = useCallback(async () => {
    if (DESIGN_DEMO_MODE) { setRows([]); return }
    try { setError(''); setRows(await codeMasterApi.list(scope === 'ALL' ? undefined : scope, true)) }
    catch (e) { setError(e instanceof Error ? e.message : '목록 조회에 실패했습니다.') }
  }, [scope])
  useEffect(() => { void load() }, [load])
  const create = async () => {
    if (!code.trim() || !name.trim()) { setError('코드와 이름을 입력하세요.'); return }
    setBusy(true); setError('')
    try { await codeMasterApi.create({ domainKey: scope === 'ALL' ? createDomain : scope, code: code.trim(), name: name.trim() }); setCode(''); setName(''); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '저장 실패') } finally { setBusy(false) }
  }
  const rename = async (row: CodeMasterEntry) => {
    const next = window.prompt('새 코드명', row.name); if (next === null || next.trim() === row.name) return
    try { await codeMasterApi.update(row.id, { revision: row.revision, name: next.trim() }); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '수정 실패') }
  }
  const toggle = async (row: CodeMasterEntry) => {
    try { await codeMasterApi.setActive(row.id, row.revision, !row.isActive); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '상태 변경 실패') }
  }
  return <section className="h-full overflow-auto bg-white p-5 text-sm" data-testid="code-master-screen">
    <header className="mb-4"><h1 className="text-lg font-semibold">코드 마스터</h1><p className="mt-1 text-gray-500">독립 관리 레지스트리입니다. 기존 품목/공정 코드와 enum, ERP MDM 키에는 자동 적용되지 않습니다.</p></header>
    {DESIGN_DEMO_MODE && <div role="status" className="mb-3 rounded bg-amber-50 p-3 text-amber-800">데모 보기 전용 · 샘플은 운영 코드에 저장되지 않으며 변경 요청을 보내지 않습니다.</div>}
    <div className="mb-4 flex items-center gap-2"><label htmlFor="code-domain">도메인</label><select id="code-domain" value={scope} onChange={e => setScope(e.target.value)} className="rounded border p-2" disabled={!!domainKey}>{!domainKey && <option value="ALL">전체</option>}{domains.map(d => <option key={d} value={d}>{domainLabel[d]}</option>)}</select><button className="rounded border px-3 py-2" onClick={() => void load()}>새로고침</button></div>
    {canWrite && <div className="mb-4 flex flex-wrap gap-2">{scope === 'ALL' && <select aria-label="신규 코드 도메인" value={createDomain} onChange={e => setCreateDomain(e.target.value)} className="rounded border p-2">{domains.map(d => <option key={d} value={d}>{domainLabel[d]}</option>)}</select>}<input aria-label="코드" placeholder="코드 (예: CAT-A)" value={code} onChange={e => setCode(e.target.value)} className="rounded border p-2"/><input aria-label="코드명" placeholder="코드명" value={name} onChange={e => setName(e.target.value)} className="rounded border p-2"/><button disabled={busy} onClick={() => void create()} className="rounded bg-blue-700 px-3 py-2 text-white">추가</button></div>}
    {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
    {rows.length === 0 && !error && <p className="rounded border border-dashed p-6 text-center text-gray-500">{DESIGN_DEMO_MODE ? '데모 샘플 코드가 없습니다. 변경 가능한 운영 데이터는 표시하지 않습니다.' : '등록된 코드가 없습니다.'}</p>}
    <div className="overflow-x-auto"><table className="w-full border-collapse text-left"><thead><tr className="border-b bg-gray-50"><th className="p-2">도메인</th><th className="p-2">코드</th><th className="p-2">이름</th><th className="p-2">상태</th><th className="p-2">개정</th><th className="p-2">관리</th></tr></thead><tbody>{rows.map(row => <tr key={row.id} className="border-b"><td className="p-2">{domainLabel[row.domainKey] ?? row.domainKey}</td><td className="p-2 font-mono">{row.code}</td><td className="p-2">{row.name}</td><td className="p-2">{row.isActive ? '활성' : '비활성'}</td><td className="p-2">{row.revision}</td><td className="flex gap-2 p-2"><button disabled={!canWrite} className="underline disabled:no-underline" onClick={() => void rename(row)}>이름 수정</button><button disabled={!canWrite} className="underline disabled:no-underline" onClick={() => void toggle(row)}>{row.isActive ? '비활성화' : '활성화'}</button><button className="underline" onClick={async () => setHistory({ id: row.id, rows: await codeMasterApi.history(row.id) })}>이력</button></td></tr>)}</tbody></table></div>
    {history && <aside className="mt-4 rounded border p-3"><div className="flex justify-between"><strong>변경 이력</strong><button onClick={() => setHistory(null)}>닫기</button></div>{history.rows.map(h => <p key={h.id} className="mt-2">{h.action} · rev {h.revision} · {h.actorName} · {new Date(h.createdAt).toLocaleString()}</p>)}</aside>}
  </section>
}
