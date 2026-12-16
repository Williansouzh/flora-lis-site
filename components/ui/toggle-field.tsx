'use client'

import { cn } from '@/lib/utils'

export interface ToggleFieldProps {
  id?: string
  label: string
  description?: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
}

/**
 * Switch para estados binários (Ativo/Inativo, Destaque, Entrega/Retirada)
 * no lugar de checkbox — o rótulo fica ao lado, clicável, com a mesma altura
 * de toque dos outros campos.
 *
 * `role="switch"` num `<button>` em vez do Switch do Base UI: o primitivo
 * arrastava o core do Base UI para o bundle do painel (~14 KB gzip, estourando
 * o budget) para entregar o mesmo contrato de acessibilidade que estes ~10
 * atributos já dão. Mesmo padrão do `ToggleRow` de campanhas, que é anterior.
 */
export function ToggleField({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
  className,
}: ToggleFieldProps) {
  const descriptionId = description && id ? `${id}-description` : undefined
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3',
        disabled && 'opacity-50',
        className,
      )}
    >
      <span>
        <label
          htmlFor={id}
          className={cn(
            'block text-sm font-medium text-foreground',
            disabled ? 'cursor-not-allowed' : 'cursor-pointer',
          )}
        >
          {label}
        </label>
        {description && (
          <span id={descriptionId} className="mt-0.5 block text-xs text-muted-foreground">
            {description}
          </span>
        )}
      </span>
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        aria-describedby={descriptionId}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors',
          // Área de toque de 48×44 sem mudar o desenho do interruptor.
          "before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-['']",
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2',
          checked ? 'border-vinho bg-vinho' : 'border-input bg-muted',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        )}
      >
        <span
          className={cn(
            'block size-4 rounded-full bg-background shadow transition-transform',
            checked ? 'translate-x-5' : 'translate-x-1',
          )}
        />
      </button>
    </div>
  )
}
