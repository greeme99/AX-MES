import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { getCategoryData } from '@/data/menu-data'
import { getKpiByCategory } from '@/data/kpi-sample-data'
import CategoryPageClient from './_client'

interface PageProps {
  params: Promise<{ category: string }>
}

export default async function CategoryPage({ params }: PageProps) {
  const { category: pathCategory } = await params
  let categoryData = getCategoryData(pathCategory)
  if (!categoryData) {
    try { categoryData = getCategoryData(decodeURIComponent(pathCategory)) }
    catch { notFound() }
  }
  if (!categoryData) notFound()
  const { category } = categoryData
  const encodedCategory = encodeURIComponent(category)

  const kpis = getKpiByCategory(category)

  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-full">
        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <CategoryPageClient
        encodedCategory={encodedCategory}
        category={category}
        categoryData={categoryData}
        kpis={kpis}
      />
    </Suspense>
  )
}
