'use client'

import { useState } from 'react'
import { RefreshCw, Search, Box } from 'lucide-react'
import { useItems } from '@/hooks/useItems'
import type { ItemType } from '@/lib/api-client'

const TYPES: { value: ItemType | ''; label: string }[] = [
  { value: '', label: '전체 분류' },
  { value: 'PRODUCT', label: '완제품' },
  { value: 'SEMI_PRODUCT', label: '반제품' },
  { value: 'RAW_MATERIAL', label: '원자재' },
  { value: 'COMPONENT', label: '부품' },
  { value: 'CONSUMABLE', label: '소모품' },
]

export default function MaterialClassificationScreen() {
  const [type, setType] = useState<ItemType | ''>('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const { data, total, page, loading, error, setPage, setFilter, refresh } = useItems({ limit: 50, isActive: true })

  function apply(typeValue: ItemType | '', query: string) {
    setType(typeValue)
    setSearch(query)
    setFilter({ itemType: typeValue || undefined, search: query || undefined, isActive: true })
  }

  return <section className="h-full overflow-auto bg-gray-50 p-4" data-testid="material-classification">
    <header className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded border bg-white p-3">
      <div className="flex items-center gap-2"><Box className="h-4 w-4 text-indigo-600"/><div><h1 className="text-[15px] font-bold">자재 분류정보</h1><p className="text-[11px] text-gray-500">품목 마스터의 실제 분류·단위 조회 · 읽기 전용</p></div></div>
      <button aria-label="분류정보 새로고침" onClick={refresh} className="flex items-center gap-1 rounded bg-gray-100 px-3 py-1.5 text-xs"><RefreshCw className="h-3 w-3"/>새로고침</button>
    </header>
    <div className="mb-3 flex flex-wrap gap-2 rounded border bg-white p-3">
      <select aria-label="자재 분류" value={type} onChange={e=>apply(e.target.value as ItemType | '',search)} className="rounded border px-2 py-1.5 text-xs">{TYPES.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select>
      <form className="flex gap-1" onSubmit={e=>{e.preventDefault();apply(type,searchInput.trim())}}><input aria-label="자재 검색" value={searchInput} onChange={e=>setSearchInput(e.target.value)} placeholder="품목코드·품목명" className="rounded border px-2 py-1.5 text-xs"/><button aria-label="검색" className="rounded bg-indigo-600 px-2 text-white"><Search className="h-3 w-3"/></button></form>
      <span className="self-center text-xs text-gray-500">{total.toLocaleString()}개</span>
    </div>
    {error && <p role="alert" className="mb-2 rounded border border-red-200 bg-red-50 p-2 text-xs text-red-700">{error}</p>}
    <div className="overflow-hidden rounded border bg-white">
      {loading ? <p className="p-6 text-center text-xs text-gray-500">분류정보 조회 중…</p> : data.length ? <table className="w-full text-left text-xs"><thead className="bg-gray-50 text-gray-600"><tr><th className="p-2">품목코드</th><th className="p-2">품목명</th><th className="p-2">분류</th><th className="p-2">단위</th><th className="p-2">리비전</th></tr></thead><tbody>{data.map(item=><tr key={item.id} data-item-id={item.id} className="border-t"><td className="p-2 font-mono">{item.itemCode}</td><td className="p-2">{item.name}</td><td className="p-2">{TYPES.find(t=>t.value===item.itemType)?.label ?? item.itemType}</td><td className="p-2">{item.unit}</td><td className="p-2">{item.revision ?? '—'}</td></tr>)}</tbody></table> : <p className="p-6 text-center text-xs text-gray-500">조건에 맞는 품목 분류가 없습니다.</p>}
      {total > 50 && <div className="flex justify-end gap-2 border-t p-2"><button disabled={page<=1} onClick={()=>setPage(page-1)} className="rounded border px-2 py-1 text-xs disabled:opacity-40">이전</button><span className="self-center text-xs">{page}</span><button disabled={page*50>=total} onClick={()=>setPage(page+1)} className="rounded border px-2 py-1 text-xs disabled:opacity-40">다음</button></div>}
    </div>
  </section>
}
