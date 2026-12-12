import * as React from 'react'
import { cn } from '@/lib/utils'

export interface FormActionsProps {
  /** Texto pequeno à esquerda (ex.: "Rascunho salvo às 14:32"). */
  status?: React.ReactNode
  /** Quando dentro de um Modal, evita margens negativas que extrapolam o dialog. */
  contained?: boolean
  children: React.ReactNode
  className?: string
}

/**
 * Barra de ações fixa no rodapé do formulário. Fica grudada na base da
 * viewport (não do card) para que "Salvar" continue alcançável em
 * formulários longos sem precisar rolar até o fim.
 */
export function FormActions({ status, contained = false, children, className }: FormActionsProps) {
  return (
    <div
      className={cn(
        'sticky bottom-0 flex flex-col-reverse items-stretch justify-between gap-3 border-t border-border bg-background/95 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:flex-row sm:items-center',
        contained ? 'px-0' : '-mx-4 px-4 md:-mx-8 md:px-8',
        className,
      )}
    >
      {status ? <span className="text-xs text-muted-foreground">{status}</span> : <span />}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">{children}</div>
    </div>
  )
}
