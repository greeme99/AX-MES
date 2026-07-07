import { WorkOrderStatus } from '@prisma/client'

// ─────────────────────────────────────────────
// WorkOrder 상태머신 전이 맵
//
// PLANNED ──► RELEASED ──► IN_PROGRESS ──► COMPLETED ──► CLOSED
//   │            │              │
//   │            │         ON_HOLD ──► IN_PROGRESS (재개)
//   │            │
//   └──────────────────────────────────────────► CANCELLED
// ─────────────────────────────────────────────

export const WO_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  [WorkOrderStatus.PLANNED]: [
    WorkOrderStatus.RELEASED,
    WorkOrderStatus.CANCELLED,
  ],
  [WorkOrderStatus.RELEASED]: [
    WorkOrderStatus.IN_PROGRESS,
    WorkOrderStatus.CANCELLED,
  ],
  [WorkOrderStatus.IN_PROGRESS]: [
    WorkOrderStatus.ON_HOLD,
    WorkOrderStatus.COMPLETED,
  ],
  [WorkOrderStatus.ON_HOLD]: [
    WorkOrderStatus.IN_PROGRESS,
    WorkOrderStatus.CANCELLED,
  ],
  [WorkOrderStatus.COMPLETED]: [
    WorkOrderStatus.CLOSED,
  ],
  [WorkOrderStatus.CLOSED]:     [],   // 터미널
  [WorkOrderStatus.CANCELLED]:  [],   // 터미널
}

/** 해당 전이가 허용되는지 검사 */
export function canTransition(from: WorkOrderStatus, to: WorkOrderStatus): boolean {
  return WO_TRANSITIONS[from]?.includes(to) ?? false
}

/** 작업지시가 완결 상태(더 이상 전이 불가)인지 */
export function isTerminal(status: WorkOrderStatus): boolean {
  return WO_TRANSITIONS[status].length === 0
}
