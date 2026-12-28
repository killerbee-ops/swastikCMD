import React, { useEffect } from 'react'
import { X } from 'lucide-react'
import { STATUS_DOT } from '../utils/helpers'

export function StatusText({ status, label, className = '' }) {
  const dot = STATUS_DOT[status] || 'bg-stone-400'
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium text-stone-700 ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label || status}
    </span>
  )
}

export function Modal({ open, onClose, title, subtitle, children, size = 'md' }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const sizeClass =
    size === 'lg' ? 'max-w-xl' : size === 'sm' ? 'max-w-sm' : 'max-w-md'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#161816]/35" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={`relative z-10 flex max-h-[88vh] w-full ${sizeClass} flex-col overflow-hidden rounded-md border border-[#d6d3c9] bg-white shadow-xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#e2e0d8] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[#161816]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-stone-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  )
}

export function Drawer({ open, onClose, title, subtitle, children }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-[#161816]/25" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[#d6d3c9] bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#e2e0d8] px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-[#161816]">{title}</h2>
            {subtitle && <p className="mt-0.5 truncate text-xs text-stone-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  )
}

export function ToastStack({ toasts, onDismiss }) {
  if (!toasts.length) return null
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center gap-3 rounded-md border border-[#1f2920] bg-[#1c231d] px-3.5 py-2.5 text-xs font-medium text-white shadow-md"
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="text-stone-400 hover:text-white"
            aria-label="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}

export const inputCls =
  'w-full rounded-md border border-[#d8d5cc] bg-white px-3 py-2 text-sm text-[#161816] placeholder:text-stone-400 focus:border-[#2d3a2e] focus:outline-none'

export const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-md bg-[#2d3a2e] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#222c23] disabled:cursor-not-allowed disabled:opacity-40'

export const btnSecondary =
  'inline-flex items-center justify-center gap-1.5 rounded-md border border-[#d8d5cc] bg-white px-3 py-2 text-xs font-medium text-stone-700 transition hover:border-stone-400 hover:bg-stone-50'
