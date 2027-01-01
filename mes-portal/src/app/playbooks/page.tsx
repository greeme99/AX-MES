import Link from 'next/link'
import { PLAYBOOKS, guideMenu } from '@/lib/guides/playbooks'

export default function PlaybooksPage() {
  return <div className="min-h-full bg-slate-50 p-4 md:p-8">
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="rounded-xl border bg-white p-5">
        <p className="text-xs font-semibold text-sky-700">AX-MES · 현장 시나리오</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">현장 플레이북</h1>
        <p className="mt-2 text-sm text-slate-600">역할·선행조건 → 실제 메뉴 → 예외 대응 → 완료 기준. 합성 E2E 증거와 운영 UAT/승인은 구분합니다.</p>
        <p className="mt-2 text-xs text-slate-600">164개 메뉴 경로 중 API 연결 구현 83개, placeholder 81개입니다. 별칭 경로는 별도 기능으로 중복 계산하지 않습니다. 각 데모는 합성 예시 조회 전용입니다.</p>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          <Link className="text-blue-700 underline" href="/manual">화면별 사용설명서</Link>
          <a href="/samples/ax-mes-playbook.csv" download className="text-blue-700 underline">현장 플레이북 인덱스 CSV 다운로드</a>
        </div>
      </header>
      <nav aria-label="플레이북 목록" className="flex flex-wrap gap-2">
        {PLAYBOOKS.map(p => <a key={p.id} href={'#' + p.id} className="rounded-lg border bg-white px-3 py-2 text-xs text-blue-800">{p.id} {p.title}</a>)}
      </nav>
      {PLAYBOOKS.map(p => <article key={p.id} id={p.id} data-playbook-id={p.id} className="space-y-4 rounded-xl border bg-white p-5">
        <header>
          <span className="text-xs font-semibold text-sky-800">{p.id} · {p.role}</span>
          <h2 className="text-xl font-bold">{p.title}</h2>
          <p className="mt-1 text-sm text-slate-600">{p.situation}</p>
        </header>
        <section className="rounded-lg border bg-slate-50 p-3 text-sm">
          <h3 className="font-semibold">선행 조건</h3><p>{p.preconditions}</p>
        </section>
        <ol className="list-decimal space-y-3 pl-6 text-sm">
          {p.steps.map((s, i) => {
            const menu = guideMenu(s.screen)
            return <li key={i}>
              <Link href={menu?.path ?? '/'} className="font-medium text-blue-700 underline">{menu?.categoryKo} &gt; {menu?.label}</Link>
              <p className="mt-1">{s.instruction}</p>
              <p className="mt-1 border-l-2 border-sky-400 bg-slate-50 px-3 py-1 text-slate-600">기대 결과: {s.expected}</p>
            </li>
          })}
        </ol>
        <section className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border p-3 text-sm"><h3 className="font-semibold">예외 발생 시</h3><p>{p.exception}</p></div>
          <div className="rounded-lg border p-3 text-sm"><h3 className="font-semibold">현장 대응</h3><p>{p.decision}</p></div>
          <div className="rounded-lg border p-3 text-sm"><h3 className="font-semibold">완료 기준</h3><p>{p.completion}</p></div>
          <div className="rounded-lg border p-3 text-sm"><h3 className="font-semibold">합성 E2E 근거</h3><p>{p.evidence}</p></div>
        </section>
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{p.demoNote} 운영 확인 필요: {p.limits}</p>
      </article>)}
    </div>
  </div>
}
