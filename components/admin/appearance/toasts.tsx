'use client'

import { useCallback, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, TriangleAlert, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Toasts do painel, ~1 KB e sem dependência.
 *
 * Uma biblioteca de toast (sonner e afins) traz portal, fila, swipe, stacking
 * animado e temas — nada disso é usado aqui, e o projeto tem gate de bundle.
 * Isto cobre o caso real: avisar que salvou, que aplicou, ou que falhou.
 *
 * Os toasts são disparados NO EVENTO (`await save()` → `push(...)`), nunca a
 * partir de um efeito observando estado — é o que mantém o React Compiler e o
 * `--max-warnings=0` felizes, e evita toast duplicado em re-render.
 */

export type ToastTone = 'success' | 'error'

export interface Toast {
  id: number
  tone: ToastTone
  message: string
}

/** Tempo em tela. Erro fica mais: costuma trazer texto para ler. */
const DURATION: Record<ToastTone, number> = { success: 3200, error: 6000 }

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(0)

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id))
  }, [])

  const push = useCallback(
    (tone: ToastTone, message: string) => {
      const id = (nextId.current += 1)
      setToasts((list) => [...list, { id, tone, message }])
      // O timer é do toast, não de um efeito: some sozinho sem sincronizar
      // ciclo de vida de componente com estado.
      setTimeout(() => dismiss(id), DURATION[tone])
    },
    [dismiss],
  )

  const success = useCallback((message: string) => push('success', message), [push])
  const error = useCallback((message: string) => push('error', message), [push])

  return { toasts, success, error, dismiss }
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: Toast[]
  onDismiss: (id: number) => void
}) {
  const ta = useTranslations('admin.appearance')
  if (toasts.length === 0) return null

  return (
    /*
      `aria-live="polite"`: o leitor de tela anuncia sem interromper. Fica acima
      da barra de salvar fixa do mobile (z-50 contra z-40).
    */
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex flex-col items-center gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:items-end"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            'animate-fade-up pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-lg border px-3.5 py-3 shadow-lg',
            toast.tone === 'success'
              ? 'border-green-200 bg-green-50 text-green-900'
              : 'border-destructive/30 bg-red-50 text-red-900',
          )}
        >
          {toast.tone === 'success' ? (
            <Check className="mt-px size-4 shrink-0" aria-hidden />
          ) : (
            <TriangleAlert className="mt-px size-4 shrink-0" aria-hidden />
          )}
          <p className="flex-1 text-sm leading-snug">{toast.message}</p>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label={ta('toasts.dismiss')}
            className="rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}
