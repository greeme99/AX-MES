'use client'

export default function LogisticsPager({ total, page, limit, onPage, busy }: {
  total: number; page: number; limit: number; onPage: (page: number) => void; busy: boolean
}) {
  const pages = Math.max(1, Math.ceil(total / limit))
  return (
    <div className="flex items-center justify-between px-3 py-2 text-[11px] bg-white border border-gray-200 rounded mt-2">
      <span>검색 결과 {total}건 · {page}/{pages} 페이지</span>
      <div className="flex gap-2">
        <button className="border rounded px-2 py-1 disabled:opacity-40" disabled={busy || page<=1} onClick={()=>onPage(page-1)}>이전</button>
        <button className="border rounded px-2 py-1 disabled:opacity-40" disabled={busy || page>=pages} onClick={()=>onPage(page+1)}>다음</button>
      </div>
    </div>
  )
}
