// ─────────────────────────────────────────────
// ConfirmDialog – 확인/취소 다이얼로그
// ─────────────────────────────────────────────
'use client'

import Modal, { Btn } from './Modal'
import { AlertTriangle, Info } from 'lucide-react'

interface ConfirmDialogProps {
  open:       boolean
  onClose:    () => void
  onConfirm:  () => void
  title?:     string
  message:    React.ReactNode
  confirmLabel?: string
  cancelLabel?:  string
  variant?:   'danger' | 'info'
  loading?:   boolean
}

export default function ConfirmDialog({
  open, onClose, onConfirm,
  title = '확인',
  message,
  confirmLabel = '확인',
  cancelLabel  = '취소',
  variant = 'info',
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} size="sm">
      <div className="flex gap-3">
        <div className={`shrink-0 mt-0.5 ${variant === 'danger' ? 'text-red-500' : 'text-blue-500'}`}>
          {variant === 'danger'
            ? <AlertTriangle className="w-5 h-5" />
            : <Info className="w-5 h-5" />
          }
        </div>
        <div>
          <p className="text-[13px] font-semibold text-gray-800 mb-1">{title}</p>
          <p className="text-[12px] text-gray-600 leading-relaxed">{message}</p>
        </div>
      </div>

      <div className="flex justify-end gap-2 mt-5">
        <Btn variant="secondary" onClick={onClose} disabled={loading}>
          {cancelLabel}
        </Btn>
        <Btn
          variant={variant === 'danger' ? 'danger' : 'primary'}
          onClick={onConfirm}
          disabled={loading}
        >
          {loading ? (
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
              처리 중…
            </span>
          ) : confirmLabel}
        </Btn>
      </div>
    </Modal>
  )
}
