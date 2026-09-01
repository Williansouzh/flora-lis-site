import * as React from 'react'
import { cn } from '@/lib/utils'

export interface FormActionsProps {
  /** Texto pequeno à esquerda (ex.: "Rascunho salvo às 14:32"). */
  status?: React.ReactNode
  children: React.ReactNode
  className?: string
}

/**
 * Barra de ações fixa no rodapé do formulário. Fica grudada na base da
 * viewport (não do card) para que "Salvar" continue alcançável em
 * formulários longos sem precisar rolar até o fim.
 */
export function FormActions({ status, children, className }: FormActionsProps) {
  return (
    <div
      className={cn(
        'sticky bottom-0 -mx-4 flex flex-col-reverse items-stretch justify-between gap-3 border-t border-border bg-background/95 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:flex-row sm:items-center md:-mx-8 md:px-8',
        className,
      )}
    >
      <span className="text-xs text-muted-foreground">{status}</span>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">{children}</div>
    </div>
  )
}
