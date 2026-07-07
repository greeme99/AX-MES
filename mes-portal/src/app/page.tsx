'use client'

import { useRouter } from 'next/navigation'
import { KPI_DATA, PORTAL_KPI_SUMMARY } from '@/data/kpi-sample-data'
import { MENU_DATA } from '@/data/menu-data'
import KpiCard from '@/components/KpiCard'
import { useKpiSocket, type KpiValue } from '@/hooks/useKpiSocket'
import type { MenuCategory } from '@/types/mes'
import { cn } from '@/lib/utils'
import {
  Factory, CheckSquare, Wrench, Truck, BarChart2, Database,
  BookOpen, Layout, ArrowRight, Wifi, WifiOff, RefreshCw,
} from 'lucide-react'

const CATEGORY_ICONS: Record<string, React.ElementType> = {
  '제조설계': BookOpen,
  '생산':     Factory,
  '제조품질': CheckSquare,
  '설비':     Wrench,
  '물류':     Truck,
  '품질분석': BarChart2,
  'MRM':      Database,
  'WorkPlace': Layout,
}

const CATEGORY_COLORS: Record<string, string> = {
  '제조설계': 'bg-purple-50  border-purple-200 text-purple-700 hover:border-purple-400',
  '생산':     'bg-blue-50    border-blue-200   text-blue-700   hover:border-blue-400',
  '제조품질': 'bg-green-50   border-green-200  text-green-700  hover:border-green-400',
  '설비':     'bg-amber-50   border-amber-200  text-amber-700  hover:border-amber-400',
  '물류':     'bg-cyan-50    border-cyan-200   text-cyan-700   hover:border-cyan-400',
  '품질분석': 'bg-rose-50    border-rose-200   text-rose-700   hover:border-rose-400',
  'MRM':      'bg-gray-50    border-gray-200   text-gray-700   hover:border-gray-400',
  'WorkPlace': 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:border-indigo-400',
}

// API KPI → KpiCard 포맷으로 매핑
function toCardKpi(kpi: KpiValue) {
  return {
    id:         kpi.id,
    category:   kpi.category as MenuCategory,
    title:      kpi.title,
    value:      String(kpi.value),
    unit:       kpi.unit ?? '',
    trend:      kpi.trend ?? 'flat',
    trendValue: kpi.trendValue ?? '',
    status:     kpi.status,
    updatedAt:  kpi.updatedAt,
  }
}

export default function PortalMain() {
  const router = useRouter()
  const { kpi, status, lastUpdate, refresh } = useKpiSocket()

  // 실시간 KPI 또는 샘플 데이터 fallback
  const liveKpis: KpiValue[] = kpi
    ? [...kpi.production, ...kpi.quality, ...kpi.equipment]
    : []

  const displayKpis = liveKpis.length > 0
    ? liveKpis
    : KPI_DATA   // API 미연결 시 목업 데이터 표시

  const isLive = status === 'connected'

  return (
    <div className="p-4 space-y-5">

      {/* ── 연결 상태 표시줄 ── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {isLive
            ? <Wifi className="w-3.5 h-3.5 text-green-500" />
            : <WifiOff className="w-3.5 h-3.5 text-gray-400" />
          }
          <span className={cn(
            'text-[11px] font-medium',
            isLive ? 'text-green-600' : 'text-gray-400'
          )}>
            {isLive ? 'LIVE' : status === 'connecting' ? '연결 중…' : '오프라인 (목업)'}
          </span>
          {lastUpdate && (
            <span className="text-[10px] text-gray-400">
              갱신 {lastUpdate.toLocaleTimeString('ko-KR')}
            </span>
          )}
        </div>
        <button
          onClick={refresh}
          className="flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-700"
        >
          <RefreshCw className="w-3 h-3" /> 새로고침
        </button>
      </div>

      {/* ── 실시간 요약 수치 (연결 시에만) ── */}
      {kpi && (
        <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: '활성 작업지시',  value: kpi.summary.activeWoCount,       unit: '건', color: 'text-blue-600' },
            { label: '오늘 완료 WO',   value: kpi.summary.todayCompletedWo,    unit: '건', color: 'text-green-600' },
            { label: '진행 중 공정',   value: kpi.summary.inProgressOpCount,   unit: '개', color: 'text-amber-600' },
            { label: '가동 중 설비',   value: kpi.summary.runningMachineCount, unit: '대', color: 'text-purple-600' },
          ].map(item => (
            <div key={item.label} className="bg-white rounded border border-gray-200 px-3 py-2.5 flex justify-between items-center">
              <span className="text-[11px] text-gray-500">{item.label}</span>
              <span className={cn('text-[18px] font-bold', item.color)}>
                {item.value}<span className="text-[11px] font-normal text-gray-400 ml-0.5">{item.unit}</span>
              </span>
            </div>
          ))}
        </section>
      )}

      {/* ── KPI 요약 섹션 ── */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[13px] font-bold text-gray-800">실시간 현황</h2>
          <span className="text-[11px] text-gray-400">기준: 오늘</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {PORTAL_KPI_SUMMARY.map(summary => {
            // LIVE: category 매칭 | fallback: kpiIds 매칭
            const kpis = liveKpis.length > 0
              ? liveKpis.filter(k => k.category === summary.category).slice(0, 4)
              : summary.kpiIds.map(id => KPI_DATA.find(k => k.id === id)!).filter(Boolean)

            const hasWarning = kpis.some(k => k.status !== 'normal')
            return (
              <div
                key={summary.category}
                className="bg-white rounded border border-gray-200 overflow-hidden hover:shadow-sm transition-shadow cursor-pointer"
                onClick={() => router.push(`/menu/${encodeURIComponent(summary.category)}`)}
              >
                <div className="px-3 py-2 border-b border-gray-100 flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-gray-700">{summary.title}</span>
                  {hasWarning && <span className="w-2 h-2 rounded-full bg-amber-400" />}
                </div>

                <div className="divide-y divide-gray-50">
                  {kpis.map(k => (
                    <div key={k.id} className="flex items-center justify-between px-3 py-1.5">
                      <span className="text-[11px] text-gray-500 truncate flex-1">{k.title}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[12px] font-bold text-gray-900">
                          {k.value}{k.unit}
                        </span>
                        <span className={cn(
                          'w-1.5 h-1.5 rounded-full',
                          k.status === 'normal'  ? 'bg-status-normal' :
                          k.status === 'warning' ? 'bg-status-warning' : 'bg-status-danger'
                        )} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="px-3 py-1.5 border-t border-gray-50">
                  <button className="text-[11px] text-blue-600 hover:text-blue-700 flex items-center gap-0.5">
                    상세보기 <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* ── 전체 KPI 카드 (상위 12개) ── */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[13px] font-bold text-gray-800">주요 KPI</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {(liveKpis.length > 0 ? liveKpis.slice(0, 12) : KPI_DATA.slice(0, 12)).map(k => (
            <KpiCard
              key={k.id}
              kpi={toCardKpi(k as KpiValue)}
              onClick={() => router.push(`/menu/${encodeURIComponent(k.category)}`)}
            />
          ))}
        </div>
      </section>

      {/* ── 메뉴 카테고리 카드 ── */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[13px] font-bold text-gray-800">메뉴</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {MENU_DATA.map(cat => {
            const Icon = CATEGORY_ICONS[cat.category] ?? Layout
            const colors = CATEGORY_COLORS[cat.category] ?? 'bg-gray-50 border-gray-200 text-gray-700 hover:border-gray-400'
            const menuCount = cat.sections.reduce((sum, s) => sum + s.items.length, 0)
            return (
              <button
                key={cat.category}
                onClick={() => router.push(`/menu/${encodeURIComponent(cat.category)}`)}
                className={cn(
                  'rounded border p-3 flex flex-col items-center gap-2 transition-all hover:shadow-sm',
                  colors
                )}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[12px] font-semibold text-center leading-tight">{cat.category}</span>
                <span className="text-[10px] opacity-60">{menuCount}개 메뉴</span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
