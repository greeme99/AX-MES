// ─────────────────────────────────────────────────────────────
// MachineScreen – 설비 현황판 (칸반 보드 스타일)
// ─────────────────────────────────────────────────────────────
'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'

import { useState } from 'react'
import { useMachines } from '@/hooks/useMachines'
import StatusBadge from '@/components/ui/StatusBadge'
import Modal, { Btn } from '@/components/ui/Modal'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { type Machine, type MachineStatus } from '@/lib/api-client'
import { RefreshCw, AlertCircle, Settings, Zap, ZapOff, Wrench, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'

// ── 상태 전이 규칙 ─────────────────────────────────────────────
const MACHINE_NEXT: Record<MachineStatus, MachineStatus[]> = {
  RUNNING: ['IDLE', 'DOWN', 'PM', 'SETUP'],
  IDLE:    ['RUNNING', 'DOWN', 'PM', 'SETUP'],
  SETUP:   ['RUNNING', 'IDLE', 'DOWN'],
  PM:      ['IDLE', 'RUNNING'],
  DOWN:    ['IDLE', 'PM'],
}

const STATUS_CONFIG: Record<MachineStatus, { label: string; color: string; bgColor: string; Icon: React.ElementType }> = {
  RUNNING: { label: '가동중',  color: 'text-green-700',  bgColor: 'bg-green-500',  Icon: Zap     },
  IDLE:    { label: '대기',    color: 'text-gray-500',   bgColor: 'bg-gray-300',   Icon: Clock   },
  DOWN:    { label: '비가동',  color: 'text-red-600',    bgColor: 'bg-red-500',    Icon: ZapOff  },
  PM:      { label: 'PM',      color: 'text-amber-700',  bgColor: 'bg-amber-400',  Icon: Wrench  },
  SETUP:   { label: '셋업',    color: 'text-cyan-700',   bgColor: 'bg-cyan-400',   Icon: Settings },
}

// ── 상태 변경 모달 ─────────────────────────────────────────────
function StatusChangeModal({
  machine, onSubmit, onClose,
}: {
  machine: Machine
  onSubmit: (status: MachineStatus, reason: string) => Promise<void>
  onClose: () => void
}) {
  const current = machine.currentStatus?.status ?? 'IDLE'
  const nexts   = MACHINE_NEXT[current] ?? []
  const [target, setTarget] = useState<MachineStatus>(nexts[0])
  const [reason, setReason] = useState('')
  const [busy,   setBusy]   = useState(false)
  const [err,    setErr]    = useState('')

  async function handleSubmit() {
    setBusy(true); setErr('')
    try {
      await onSubmit(target, reason)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '상태 변경 실패')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-gray-50 rounded p-3 text-[12px]">
        <div className="font-semibold text-gray-800">{machine.name}</div>
        <div className="text-gray-400 font-mono text-[11px]">{machine.machineCode}</div>
        <div className="mt-1 flex items-center gap-2">
          <StatusBadge status={current} size="xs" dot />
          <span className="text-gray-400">→</span>
          <StatusBadge status={target ?? current} size="xs" dot />
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-gray-600 mb-2">변경할 상태</label>
        <div className="grid grid-cols-3 gap-1.5">
          {nexts.map(s => {
            const cfg = STATUS_CONFIG[s]
            const Icon = cfg.Icon
            return (
              <button
                key={s}
                onClick={() => setTarget(s)}
                className={cn(
                  'flex flex-col items-center gap-1 p-2 rounded border text-[11px] font-medium transition-all',
                  target === s
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-gray-200 hover:border-gray-300 text-gray-600'
                )}
              >
                <Icon className="w-4 h-4" />
                {cfg.label}
              </button>
            )
          })}
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-gray-600 mb-1">
          사유 {(target === 'DOWN' || target === 'PM') ? '*' : '(선택)'}
        </label>
        <textarea
          value={reason}
          onChange={e => setReason(e.target.value)}
          rows={2}
          placeholder={
            target === 'DOWN' ? '비가동 원인 (예: 모터 과열)' :
            target === 'PM'   ? 'PM 작업명 (예: 월간 정기점검)' :
            '사유 입력…'
          }
          className="w-full border border-gray-300 rounded px-3 py-2 text-[12px] resize-none focus:outline-none focus:border-blue-400"
        />
      </div>

      {err && (
        <div className="flex items-center gap-1.5 text-[12px] text-red-600">
          <AlertCircle className="w-3.5 h-3.5" /> {err}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Btn variant="secondary" onClick={onClose}>취소</Btn>
        <Btn onClick={handleSubmit} disabled={busy || !target}>
          {busy ? '처리 중…' : '상태 변경'}
        </Btn>
      </div>
    </div>
  )
}

// ── 설비 카드 ─────────────────────────────────────────────────
function MachineCard({
  machine, onChangeStatus,
}: {
  machine: Machine
  onChangeStatus: () => void
}) {
  const status = machine.currentStatus?.status ?? 'IDLE'
  const cfg    = STATUS_CONFIG[status]
  const Icon   = cfg.Icon

  // 가동 시간 계산
  let duration = ''
  if (machine.currentStatus?.startedAt) {
    const ms = Date.now() - new Date(machine.currentStatus.startedAt).getTime()
    const h  = Math.floor(ms / 3_600_000)
    const m  = Math.floor((ms % 3_600_000) / 60_000)
    duration = h > 0 ? `${h}h ${m}m` : `${m}m`
  }

  return (
    <div className={cn(
      'rounded-lg border bg-white overflow-hidden',
      status === 'RUNNING' ? 'border-green-200 shadow-sm' :
      status === 'DOWN'    ? 'border-red-300 shadow-sm'   :
      status === 'PM'      ? 'border-amber-200'           :
      'border-gray-200'
    )}>
      {/* 상태 스트라이프 */}
      <div className={cn('h-1.5', cfg.bgColor)} />

      <div className="p-3">
        {/* 헤더 */}
        <div className="flex items-start justify-between mb-2">
          <div>
            <div className="text-[13px] font-bold text-gray-800 leading-tight">{machine.name}</div>
            <div className="text-[10px] text-gray-400 font-mono">{machine.machineCode}</div>
            <div className="text-[10px] text-gray-400">{machine.workCenter.name}</div>
          </div>
          <div className={cn(
            'w-8 h-8 rounded-full flex items-center justify-center shrink-0',
            status === 'RUNNING' ? 'bg-green-100' :
            status === 'DOWN'    ? 'bg-red-100'   :
            status === 'PM'      ? 'bg-amber-100' :
            'bg-gray-100'
          )}>
            <Icon className={cn('w-4 h-4', cfg.color)} />
          </div>
        </div>

        {/* 상태 */}
        <div className="flex items-center justify-between mb-3">
          <StatusBadge status={status} dot />
          {duration && (
            <span className="text-[10px] text-gray-400">{duration}</span>
          )}
        </div>

        {/* 사유 (DOWN/PM) */}
        {machine.currentStatus?.reason && (
          <div className="text-[11px] text-gray-500 bg-gray-50 rounded px-2 py-1 mb-2 truncate">
            {machine.currentStatus.reason}
          </div>
        )}

        {/* 설비 정보 */}
        {machine.model && (
          <div className="text-[10px] text-gray-400 mb-2">{machine.model}</div>
        )}

        {/* 상태 변경 버튼 */}
        <button
          disabled={DESIGN_DEMO_MODE} onClick={onChangeStatus}
          className="w-full text-[11px] py-1.5 border border-gray-200 rounded hover:border-blue-300 hover:text-blue-600 text-gray-500 transition-colors"
        >
          상태 변경
        </button>
      </div>
    </div>
  )
}

// ── 상태별 요약 카운터 ────────────────────────────────────────
function StatusSummary({ data }: { data: Machine[] }) {
  const counts = data.reduce((acc, m) => {
    const s = m.currentStatus?.status ?? 'IDLE'
    acc[s] = (acc[s] ?? 0) + 1
    return acc
  }, {} as Record<string, number>)

  return (
    <div className="flex gap-2">
      {(Object.entries(STATUS_CONFIG) as [MachineStatus, typeof STATUS_CONFIG[MachineStatus]][]).map(([s, cfg]) => {
        const count = counts[s] ?? 0
        if (count === 0) return null
        return (
          <div key={s} className={cn(
            'flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium',
            s === 'RUNNING' ? 'bg-green-50 text-green-700' :
            s === 'DOWN'    ? 'bg-red-50   text-red-600'   :
            s === 'PM'      ? 'bg-amber-50 text-amber-700' :
            'bg-gray-50 text-gray-500'
          )}>
            <span className={cn('w-1.5 h-1.5 rounded-full', cfg.bgColor)} />
            {cfg.label} <span className="font-bold">{count}</span>
          </div>
        )
      })}
    </div>
  )
}

// ── 메인 컴포넌트 ─────────────────────────────────────────────
export default function MachineScreen() {
  const [targetMachine, setTargetMachine] = useState<Machine | null>(null)

  const { data, loading, error, refresh, changeStatus } = useMachines()

  async function handleChangeStatus(status: MachineStatus, reason: string) {
    if (!targetMachine) return
    await changeStatus(targetMachine.id, status, reason || undefined)
    setTargetMachine(null)
  }

  return (
    <div className="flex flex-col h-full min-h-0">

      {/* 툴바 */}
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-gray-200 bg-white shrink-0">
        <h2 className="text-[13px] font-bold text-gray-800">설비 현황</h2>
        {!loading && <StatusSummary data={data} />}
        <div className="flex-1" />
        <span className="text-[11px] text-gray-400">전체 {data.length}대</span>
        <button
          onClick={refresh}
          className="p-1.5 rounded hover:bg-gray-100 text-gray-500"
          title="새로고침"
        >
          <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
        </button>
      </div>

      {/* 콘텐츠 */}
      <div className="flex-1 overflow-y-auto p-4">
        {error ? (
          <div className="flex items-center gap-2 text-[12px] text-red-600 bg-red-50 border border-red-200 rounded p-3">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center h-32 text-gray-400 text-[12px] gap-2">
            <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
            설비 데이터 불러오는 중…
          </div>
        ) : data.length === 0 ? (
          <div className="text-center text-gray-400 text-[12px] mt-16">등록된 설비가 없습니다.</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
            {data.map(m => (
              <MachineCard
                key={m.id}
                machine={m}
                onChangeStatus={() => setTargetMachine(m)}
              />
            ))}
          </div>
        )}
      </div>

      {/* 상태 변경 모달 */}
      <Modal
        open={!!targetMachine}
        onClose={() => setTargetMachine(null)}
        title="설비 상태 변경"
        size="sm"
      >
        {targetMachine && (
          <StatusChangeModal
            machine={targetMachine}
            onSubmit={handleChangeStatus}
            onClose={() => setTargetMachine(null)}
          />
        )}
      </Modal>
    </div>
  )
}
