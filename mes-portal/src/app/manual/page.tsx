import Link from 'next/link'
import { PLAYBOOKS, guideMenu } from '@/lib/guides/playbooks'

export default function ManualPage() {
  const steps = PLAYBOOKS.flatMap(p => p.steps).filter((s, i, all) => all.findIndex(x => x.screen === s.screen) === i)
  return <div className="min-h-full bg-slate-50 p-4 md:p-8">
    <div className="mx-auto max-w-4xl space-y-4">
      <header className="rounded-xl border bg-white p-5">
        <h1 className="text-2xl font-bold">AX-MES 사용설명서</h1>
        <p className="mt-2 text-sm text-slate-600">{PLAYBOOKS.length}개 현장 플레이북에서 쓰는 메뉴로 바로 이동합니다. 데모는 합성 데이터 조회 전용이며 실적, ERP 상태, 승인·ACK를 변경하지 않습니다.</p>
        <Link href="/playbooks" className="mt-3 inline-block text-blue-700 underline">현장 플레이북 {PLAYBOOKS.length}개 보기</Link>
      </header>
      {steps.map(s => {
        const menu = guideMenu(s.screen)
        return <section key={s.screen} className="rounded-xl border bg-white p-4">
          <h2 className="font-semibold"><Link className="text-blue-700 underline" href={menu?.path ?? '/'}>{menu?.categoryKo} &gt; {menu?.label}</Link></h2>
          <p className="mt-2 text-sm">{s.instruction}</p>
          <p className="text-sm text-slate-600">기대 결과: {s.expected}</p>
        </section>
      })}
      <p className="text-xs text-slate-500">메뉴 링크는 83개 구현 경로와 81개 placeholder를 구분해 안내합니다. 실제 운영 전에는 화면별 선행조건과 승인 범위를 확인하세요.</p>
    </div>
  </div>
}
