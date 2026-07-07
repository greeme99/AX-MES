'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import type { MenuCategoryData } from '@/types/mes'
import MegaMenuSection from './MegaMenuSection'
import { cn } from '@/lib/utils'

interface MegaMenuProps {
  categoryData: MenuCategoryData
}

export default function MegaMenu({ categoryData }: MegaMenuProps) {
  const [openSections, setOpenSections] = useState<Set<string>>(new Set())

  function toggleSection(id: string) {
    setOpenSections(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const { sections, categoryKo, category } = categoryData

  return (
    <>
      {/* Desktop: responsive column grid */}
      <div
        className={cn(
          'hidden sm:grid gap-x-6 gap-y-2',
          'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
        )}
      >
        {sections.map(section => (
          <MegaMenuSection
            key={section.id}
            section={section}
            categoryKo={categoryKo}
            category={category}
          />
        ))}
      </div>

      {/* Mobile: accordion */}
      <div className="sm:hidden divide-y divide-gray-200 border border-gray-200 rounded">
        {sections.map(section => {
          const isOpen = openSections.has(section.id)
          return (
            <div key={section.id}>
              <button
                onClick={() => toggleSection(section.id)}
                className="w-full flex items-center justify-between px-3 py-2.5 text-left bg-gray-50 hover:bg-gray-100 transition-colors"
              >
                <span className="text-xs font-semibold text-gray-800">{section.title}</span>
                {isOpen
                  ? <ChevronUp className="w-3.5 h-3.5 text-gray-400" />
                  : <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
                }
              </button>
              {isOpen && (
                <div className="px-3 py-2 bg-white">
                  <MegaMenuSection
                    section={section}
                    categoryKo={categoryKo}
                    category={category}
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
