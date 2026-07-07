import type { MenuSection } from '@/types/mes'
import MenuItemComponent from './MenuItem'

interface MegaMenuSectionProps {
  section: MenuSection
  categoryKo: string
  category: string
}

export default function MegaMenuSection({ section, categoryKo, category }: MegaMenuSectionProps) {
  return (
    <div className="mb-4">
      {/* Section Title */}
      <div className="font-semibold text-[12px] text-gray-800 mb-1 pb-1 border-b border-gray-200">
        {section.title}
      </div>

      {/* Menu Items */}
      <div className="space-y-0.5">
        {section.items.map(item => (
          <MenuItemComponent
            key={item.id}
            item={item}
            categoryKo={categoryKo}
            category={category}
            sectionTitle={section.title}
          />
        ))}
      </div>
    </div>
  )
}
