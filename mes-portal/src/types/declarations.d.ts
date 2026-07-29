// lucide-react v0.383.0 - typings field not picked up by moduleResolution:bundler
declare module 'lucide-react' {
  import * as React from 'react'

  export interface LucideProps extends React.SVGAttributes<SVGElement> {
    size?: string | number
    absoluteStrokeWidth?: boolean
    color?: string
    strokeWidth?: string | number
  }

  export type LucideIcon = React.ForwardRefExoticComponent<
    LucideProps & React.RefAttributes<SVGSVGElement>
  >

  export const Activity: LucideIcon
  export const AlertCircle: LucideIcon
  export const AlertTriangle: LucideIcon
  export const ArrowDown: LucideIcon
  export const ArrowLeftRight: LucideIcon
  export const ArrowRight: LucideIcon
  export const ArrowUp: LucideIcon
  export const BarChart2: LucideIcon
  export const Bell: LucideIcon
  export const BellRing: LucideIcon
  export const BookOpen: LucideIcon
  export const CheckSquare: LucideIcon
  export const ChevronDown: LucideIcon
  export const ChevronLeft: LucideIcon
  export const ChevronRight: LucideIcon
  export const ChevronUp: LucideIcon
  export const ChevronsUpDown: LucideIcon
  export const ClipboardCheck: LucideIcon
  export const ClipboardList: LucideIcon
  export const Clock: LucideIcon
  export const Database: LucideIcon
  export const Download: LucideIcon
  export const ExternalLink: LucideIcon
  export const Factory: LucideIcon
  export const Filter: LucideIcon
  export const Home: LucideIcon
  export const Info: LucideIcon
  export const Layout: LucideIcon
  export const LayoutDashboard: LucideIcon
  export const List: LucideIcon
  export const LogOut: LucideIcon
  export const Minus: LucideIcon
  export const ShieldAlert: LucideIcon
  export const Pencil: LucideIcon
  export const Plus: LucideIcon
  export const RefreshCw: LucideIcon
  export const Search: LucideIcon
  export const Settings: LucideIcon
  export const Star: LucideIcon
  export const Trash2: LucideIcon
  export const TrendingDown: LucideIcon
  export const TrendingUp: LucideIcon
  export const Truck: LucideIcon
  export const Box: LucideIcon
  export const Building2: LucideIcon
  export const CheckCircle: LucideIcon
  export const CheckCircle2: LucideIcon
  export const Edit2: LucideIcon
  export const Package: LucideIcon
  export const Save: LucideIcon
  export const Layers: LucideIcon
  export const MapPin: LucideIcon
  export const Tag: LucideIcon
  export const User: LucideIcon
  export const Users: LucideIcon
  export const XCircle: LucideIcon
  export const Wifi: LucideIcon
  export const WifiOff: LucideIcon
  export const Wrench: LucideIcon
  export const X: LucideIcon
  export const Zap: LucideIcon
  export const ZapOff: LucideIcon
  // Step 3-C: RBAC 화면 아이콘
  export const KeyRound: LucideIcon
  export const Lock: LucideIcon
  export const Unlock: LucideIcon
  export const UserCheck: LucideIcon
  export const UserX: LucideIcon
  export const ShieldCheck: LucideIcon
  // Step 3-E: 문서 관리 아이콘
  export const FileText: LucideIcon
  export const FilePlus: LucideIcon
  export const Upload: LucideIcon
  export const Archive: LucideIcon
  export const Eye: LucideIcon
  export const EyeOff: LucideIcon
  // Step 3-F: 모바일 UI 아이콘
  export const Menu: LucideIcon
  // Step 4-A: AI 품질예측 아이콘
  export const Brain: LucideIcon
  // Step 3-G: 생산계획/Tact Time 아이콘
  export const CalendarDays: LucideIcon
  export const Timer: LucideIcon
  // Step 3-I: 제조설계 아이콘
  export const GitBranch: LucideIcon
}

// socket.io-client v4 minimal declaration (installed at runtime via package.json)
declare module 'socket.io-client' {
  export interface SocketOptions {
    transports?:          string[]
    reconnectionAttempts?: number
    reconnectionDelay?:   number
    [key: string]:        any
  }

  export interface Socket {
    id:         string
    connected:  boolean
    on(event: string, listener: (...args: any[]) => void): this
    off(event: string, listener?: (...args: any[]) => void): this
    emit(event: string, ...args: any[]): this
    disconnect(): this
  }

  export function io(url: string, opts?: SocketOptions): Socket
}
