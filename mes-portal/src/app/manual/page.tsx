import Link from 'next/link'
import { PLAYBOOKS, guideMenu } from '@/lib/guides/playbooks'
export default function ManualPage(){
 const steps=PLAYBOOKS.flatMap(p=>p.steps).filter((s,i,all)=>all.findIndex(x=>x.screen===s.screen)===i)
 return <div className="min-h-full bg-slate-50 p-4 md:p-8"><div className="max-w-4xl mx-auto space-y-4">
 <header className="bg-white border rounded-xl p-5"><h1 className="text-2xl font-bold">AX-MES 사용설명서</h1><p className="text-sm mt-2 text-slate-600">핵심 현장 화면 조회 가이드 (1차). 데모는 합성 데이터 조회 전용이며 실제 작업 실적이나 ERP 상태를 변경하지 않습니다.</p><Link href="/playbooks" className="mt-3 inline-block text-blue-700 underline">현장 플레이북</Link></header>
 {steps.map(s=>{const m=guideMenu(s.screen);return <section key={s.screen} className="p-4 border bg-white rounded-xl"><h2 className="font-semibold"><Link className="text-blue-700 underline" href={m?.path ?? '/'}>{m?.categoryKo} &gt; {m?.label}</Link></h2><p className="text-sm mt-2">{s.instruction}</p><p className="text-sm text-slate-600">샘플 표시: {s.expected}</p></section>})}
 <p className="text-xs text-slate-500">아직 구현되지 않은 메뉴는 기존 화면의 개발 예정 안내를 따릅니다. 실제 등록·상태전이·DB 무결성 검증은 별도 테스트 환경에서 실시해야 합니다.</p></div></div>
}
