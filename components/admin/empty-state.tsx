import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Estado vazio do painel.
 *
 * Uma linha de texto cinza ("Nenhum cupom cadastrado ainda.") deixa o lojista
 * sem saber se aquilo está quebrado, se falta configurar ou se é normal. Um
 * estado vazio útil responde três coisas: o que é isso, por que está vazio e
 * qual o próximo passo.
 *
 * O `action` é opcional de propósito: em telas onde o vazio é apenas um fato
 * (nenhum pedido recebido ainda), inventar um botão seria pior — não há ação
 * que o lojista possa tomar ali.
 */
interface EmptyStateProps {
  icon: LucideIcon
  title: string
  /** Por que está vazio e/ou o que acontece enquanto estiver. */
  description?: string
  action?: React.ReactNode
  className?: string
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 border border-dashed border-border px-6 py-14 text-center',
        className,
      )}
    >
      <span
        aria-hidden
        className="flex size-11 items-center justify-center rounded-full bg-vinho/8 text-vinho"
      >
        <Icon className="size-5" strokeWidth={1.5} />
      </span>
      <p className="font-heading text-lg text-foreground">{title}</p>
      {description && (
        <p className="max-w-sm text-sm leading-relaxed text-texto-suave">
          {description}
        </p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
