'use client'
import Link from 'next/link'
import { PlaybookBoard } from '@/components/PlaybookBoard'
import { playbookApi } from '@/lib/api-client'
import { PLAYBOOK_BOOKS } from '@/lib/guides/guide'

export default function PlaybooksPage() {
  return <div className="min-h-full bg-slate-50 p-4 md:p-6">
    <div className="mb-3 flex flex-wrap gap-4 text-sm">
      <Link className="text-blue-700 underline" href="/manual">화면별 사용설명서</Link>
      <a href="/samples/ax-mes-playbook.csv" download className="text-blue-700 underline">현장 플레이북 인덱스 CSV 다운로드</a>
    </div>
    <PlaybookBoard books={PLAYBOOK_BOOKS} store={playbookApi} />
  </div>
}
