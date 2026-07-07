'use client'

import { useEffect } from 'react'
import { notFound } from 'next/navigation'
import { getCategoryData } from '@/data/menu-data'
import { getKpiByCategory } from '@/data/kpi-sample-data'
import MegaMenu from '@/components/MegaMenu'
import KpiCard from '@/components/KpiCard'
import ScreenRouter from '@/components/ScreenRouter'
import { useSearchParams, useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'

interface PageProps {
  params: { category: string }
}

export default function CategoryPage({ params }: PageProps) {
  const { category: encodedCategory } = params
  const category = decodeURIComponent(encodedCategory)
  const searchParams = useSearchParams()
  const selectedScreen = searchParams.get('screen')
  const router = useRouter()

  const categoryData = getCategoryData(category)
  if (!categoryData) notFound()

  const kpis = getKpiByCategory(category)

  // find selected menu item for detail view
  const selectedItem = selectedScreen
    ? categoryData.sections.flatMap(s => s.items).find(i => i.id === selectedScreen)
    : null

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
        {/* ── Left: Mega Menu Panel ── */}
        <aside className="w-[280px] lg:w-[320px] xl:w-[360px] shrink-0 bg-white border-r border-gray-200 overflow-y-auto">
          {/* Category header */}
          <div className="bg-navy-800 text-white px-4 py-3 sticky top-0 z-10">
            <h2 className="text-[13px] font-bold">{category}</h2>
            <p className="text-[11px] text-gray-300 mt-0.5">
              {categoryData.sections.length}개 그룹 ·{' '}
              {categoryData.sections.reduce((n, s) => n + s.items.length, 0)}개 메뉴
            </p>
          </div>

          <div className="p-3">
            {/* Mobile: accordion / Desktop: stacked sections */}
            <div className="space-y-0">
              {categoryData.sections.map(section => (
                <div key={section.id} className="mb-3">
                  <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-1 pb-1 border-b border-gray-100">
                    {section.title}
                  </div>
                  <div className="space-y-0.5">
                    {section.items.map(item => {
                      const isActive = selectedScreen === item.id
                      return (
                        <button
                          key={item.id}
                          onClick={() => router.push(`/menu/${encodedCategory}?screen=${item.id}`)}
                          className={cn(
                            'w-full text-left flex items-center gap-1.5 px-2 py-1.5 rounded text-[12px] transition-colors',
                            isActive
                              ? 'bg-blue-600 text-white font-medium'
                              : 'text-gray-700 hover:bg-blue-50'
                          )}
                        >
                          <span className={cn(
                            'w-1 h-1 rounded-full shrink-0',
                            isActive ? 'bg-white' : 'bg-blue-400'
                          )} />
                          {item.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* ── Right: Content Area ── */}
        <div className="flex-1 overflow-auto min-w-0">
          {selectedItem ? (
            /* Screen Router – 구현된 화면은 실제 컴포넌트, 미구현은 Placeholder */
            <ScreenRouter
              screenId={selectedItem.id}
              title={selectedItem.label}
              breadcrumbs={[
                { label: 'Home', href: '/' },
                { label: category, href: `/menu/${encodedCategory}` },
                { label: selectedItem.label },
              ]}
            />
          ) : (
            /* Domain Dashboard: KPIs + Mega Menu */
            <div className="p-4 space-y-5">
              {/* KPI 섹션 */}
              {kpis.length > 0 && (
                <section>
                  <h3 className="text-[13px] font-bold text-gray-800 mb-2">{category} KPI</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {kpis.map(kpi => (
                      <KpiCard key={kpi.id} kpi={kpi} />
                    ))}
                  </div>
                </section>
              )}

              {/* 메뉴 전체 (Mega Menu) */}
              <section>
                <h3 className="text-[13px] font-bold text-gray-800 mb-2">전체 메뉴</h3>
                <div className="bg-white rounded border border-gray-200 p-4">
                  <MegaMenu categoryData={categoryData} />
                </div>
              </section>
            </div>
          )}
        </div>
    </div>
  )
}
