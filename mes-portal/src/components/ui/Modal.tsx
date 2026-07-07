// ─────────────────────────────────────────────
// Modal – 공통 모달 래퍼
// ─────────────────────────────────────────────
'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ModalProps {
  open:       boolean
  onClose:    () => void
  title?:     string
  size?:      'sm' | 'md' | 'lg' | 'xl'
  children:   React.ReactNode
  footer?:    React.ReactNode
  className?: string
}

const SIZE_CLASS = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
}

export default function Modal({
  open, onClose, title, size = 'md', children, footer, className,
}: ModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null)

  // ESC 키로 닫기
  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  // 바디 스크롤 잠금
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [open])

  if (!open) return null

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={e => { if (e.target === overlayRef.current) onClose() }}
    >
      {/* 오버레이 */}
      <div className="absolute inset-0 bg-black/40" />

      {/* 모달 패널 */}
      <div className={cn(
        'relative w-full bg-white rounded-lg shadow-xl flex flex-col',
        'max-h-[90vh]',
        SIZE_CLASS[size],
        className,
      )}>
        {/* 헤더 */}
        {title && (
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 shrink-0">
            <h2 className="text-[14px] font-semibold text-gray-800">{title}</h2>
            <button
              onClick={onClose}
              className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 본문 */}
        <div className="flex-1 overflow-y-auto p-4">
          {children}
        </div>

        {/* 푸터 */}
        {footer && (
          <div className="px-4 py-3 border-t border-gray-200 flex justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

// ── 공통 버튼 스타일 ─────────────────────────────
export function Btn({
  children, onClick, variant = 'primary', size = 'sm', disabled = false, type = 'button', className,
}: {
  children: React.ReactNode
  onClick?:  () => void
  variant?:  'primary' | 'secondary' | 'danger' | 'ghost'
  size?:     'xs' | 'sm' | 'md'
  disabled?: boolean
  type?:     'button' | 'submit' | 'reset'
  className?: string
}) {
  const base = 'inline-flex items-center gap-1.5 rounded font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
  const sizeClass = size === 'xs' ? 'text-[11px] px-2 py-1' : size === 'md' ? 'text-[13px] px-4 py-2' : 'text-[12px] px-3 py-1.5'
  const variantClass = {
    primary:   'bg-blue-600 text-white hover:bg-blue-700',
    secondary: 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50',
    danger:    'bg-red-600 text-white hover:bg-red-700',
    ghost:     'text-gray-600 hover:bg-gray-100',
  }[variant]

  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cn(base, sizeClass, variantClass, className)}>
      {children}
    </button>
  )
}
