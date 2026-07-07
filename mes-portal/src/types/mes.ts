// ─────────────────────────────────────────────
// MES Portal – 공통 타입 정의
// ─────────────────────────────────────────────

export type MenuCategory =
  | '제조설계'
  | '생산'
  | '제조품질'
  | '설비'
  | '물류'
  | '수요계획'
  | '품질분석'
  | 'MRM'
  | '시스템'
  | 'WorkPlace'

export type ScreenType = 'dashboard' | 'list' | 'analysis' | 'master' | 'placeholder'

export type KpiStatus = 'normal' | 'warning' | 'danger'

export type TrendDirection = 'up' | 'down' | 'flat'

export type UserRole =
  | 'Admin'
  | '생산관리자'
  | '품질관리자'
  | '설비관리자'
  | '물류관리자'
  | '기준정보관리자'
  | 'Viewer'

// ── MenuItem ──────────────────────────────────
export interface MenuItem {
  id: string
  label: string
  labelEn?: string
  description?: string
  tags?: string[]
  screenId?: string
  screenType: ScreenType
  enabled: boolean
  favorite?: boolean
  hasQuickIcon?: boolean   // 오른쪽 quick-action 아이콘 표시 여부
}

export interface MenuSection {
  id: string
  title: string            // 중분류명
  items: MenuItem[]
}

export interface MenuCategoryData {
  category: MenuCategory
  categoryKo: string
  sections: MenuSection[]
  dashboardKpiIds?: string[]
}

// ── KPI ──────────────────────────────────────
export interface KpiItem {
  id: string
  title: string
  value: number | string
  unit?: string
  trend?: TrendDirection
  trendValue?: string
  status: KpiStatus
  targetPath?: string
  category: MenuCategory
}

// ── Favorite ─────────────────────────────────
export interface UserFavorite {
  menuId: string
  label: string
  categoryKo: string
  sectionTitle: string
  path: string             // router path
  addedAt: string
  sortOrder: number
}

// ── Search ───────────────────────────────────
export interface SearchResult {
  menuId: string
  label: string
  categoryKo: string
  sectionTitle: string
  path: string
  description?: string
  tags?: string[]
  screenId?: string
  favorite: boolean
}

// ── Notification ─────────────────────────────
export interface Notification {
  id: string
  type: 'warning' | 'info' | 'danger'
  title: string
  body: string
  isRead: boolean
  createdAt: string
}
