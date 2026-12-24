import Link from 'next/link'
import { PLAYBOOKS, guideMenu } from '@/lib/guides/playbooks'

export default function PlaybooksPage() {
  return <div className="bg-slate-50 min-h-full p-4 md:p-8"><div className="mx-auto max-w-5xl space-y-5">
    <header className="bg-white border rounded-xl p-5"><p className="text-sky-700 text-xs font-semibold">AX-MES · 현장 시나리오</p><h1 className="text-2xl font-bold text-slate-900 mt-2">현장 플레이북</h1>
      <p className="text-sm text-slate-600 mt-2">업무 상황 → 메뉴 이동 → 샘플 결과 확인 → 현장 판단. 아래 수치는 합성 교육용 데이터의 기대값이며 운영 실적이 아닙니다.</p>
      <div className="flex flex-wrap gap-4 mt-3 text-sm"><Link className="underline text-blue-700" href="/manual">화면별 사용설명서</Link><a href="/samples/ax-mes-playbook.csv" download className="underline text-blue-700">검증용 샘플 CSV 다운로드</a></div>
    </header>
    <nav aria-label="플레이북 목록" className="flex flex-wrap gap-2">{PLAYBOOKS.map(p=><a key={p.id} href={'#'+p.id} className="rounded-lg border bg-white px-3 py-2 text-xs text-blue-800">{p.id} {p.title}</a>)}</nav>
    {PLAYBOOKS.map(p=><article key={p.id} id={p.id} className="border rounded-xl bg-white p-5 space-y-4">
      <div><span className="text-xs text-sky-800 font-semibold">{p.id} · {p.role}</span><h2 className="text-xl font-bold">{p.title}</h2><p className="text-sm text-slate-600 mt-1">{p.situation}</p></div>
      <ol className="list-decimal pl-6 space-y-3 text-sm">{p.steps.map((s,i)=>{const menu=guideMenu(s.screen);return <li key={i}><Link href={menu?.path ?? '/'} className="text-blue-700 underline font-medium">{menu?.categoryKo} &gt; {menu?.label}</Link><p className="mt-1">{s.instruction}</p><p className="text-slate-600 bg-slate-50 border-l-2 border-sky-400 px-3 py-1 mt-1">확인값: {s.expected}</p></li>})}</ol>
      <div className="rounded-lg bg-blue-50 p-3 text-sm"><b>현장 판단</b><p>{p.decision}</p></div>
      <p className="text-xs text-amber-800">검증 범위: {p.limits}</p>
    </article>)}
  </div></div>
}
