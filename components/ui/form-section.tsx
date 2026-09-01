import * as React from 'react'
import { cn } from '@/lib/utils'

export interface FormSectionProps {
  title: string
  description?: React.ReactNode
  /** Ações no canto superior direito da seção (ex.: botão "Adicionar"). */
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
}

/**
 * Card de seção lógica do formulário ("Informações básicas", "Preços e
 * estoque"...). Título + descrição auxiliar ficam sempre no mesmo lugar, e o
 * conteúdo é livre — geralmente uma grid de `FormField`s.
 */
export function FormSection({
  title,
  description,
  action,
  className,
  children,
}: FormSectionProps) {
  return (
    <section className={cn('rounded-xl border border-border bg-card p-4 sm:p-6', className)}>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-foreground">{title}</h3>
          {description && (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

/**
 * Grid de 12 colunas para campos dentro de uma `FormSection`. Cada `FormField`
 * filho recebe `span` (1 a 12) para controlar sua largura — campos curtos
 * (CEP, preço) ocupam poucas colunas, campos longos (descrição) a linha toda.
 */
export function FormGrid({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('grid grid-cols-1 gap-4 sm:grid-cols-12 sm:gap-6', className)}>
      {children}
    </div>
  )
}

const SPAN_CLASS: Record<number, string> = {
  2: 'sm:col-span-2', 3: 'sm:col-span-3', 4: 'sm:col-span-4', 6: 'sm:col-span-6',
  8: 'sm:col-span-8', 9: 'sm:col-span-9', 12: 'sm:col-span-12',
}

/** Célula da `FormGrid`. `span` é a largura em colunas de 12 a partir de `sm`. */
export function FormGridItem({
  span = 12,
  className,
  children,
}: {
  span?: 2 | 3 | 4 | 6 | 8 | 9 | 12
  className?: string
  children: React.ReactNode
}) {
  return <div className={cn(SPAN_CLASS[span], className)}>{children}</div>
}
