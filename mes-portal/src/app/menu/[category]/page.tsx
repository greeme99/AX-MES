import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { getCategoryData, MENU_DATA } from '@/data/menu-data'
import { getKpiByCategory } from '@/data/kpi-sample-data'
import CategoryPageClient from './_client'

interface PageProps {
  params: { category: string }
}

// ── 정적 사전 렌더링: 빌드 시 모든 카테고리 페이지 생성 ──────
export async function generateStaticParams() {
  return MENU_DATA.map(item => ({
    category: item.category, // 인코딩 금지 — Next.js가 재인코딩하여 이중 인코딩 404 발생
  }))
}

export default function CategoryPage({ params }: PageProps) {
  const category = decodeURIComponent(params.category)
  const categoryData = getCategoryData(category)
  if (!categoryData) notFound()

  const kpis = getKpiByCategory(category)

  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-full">
        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <CategoryPageClient
        encodedCategory={params.category}
        category={category}
        categoryData={categoryData}
        kpis={kpis}
      />
    </Suspense>
  )
}
