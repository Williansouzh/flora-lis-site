import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface RadioCardOption {
  value: string
  label: string
  description?: string
  icon?: LucideIcon
}

export interface RadioCardGroupProps {
  id?: string
  options: RadioCardOption[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  className?: string
}

/**
 * Alternativa visual ao `<select>`/radio nativo para 2–4 opções onde a
 * diferença importa ver, não só ler (ex.: tipo de desconto R$ vs %). Cada
 * opção é um card clicável, não uma bolinha minúscula.
 */
export function RadioCardGroup({
  id,
  options,
  value,
  onChange,
  disabled,
  className,
}: RadioCardGroupProps) {
  return (
    <div
      id={id}
      role="radiogroup"
      className={cn('grid grid-cols-2 gap-3', className)}
    >
      {options.map((option) => {
        const active = option.value === value
        const Icon = option.icon
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex items-start gap-3 rounded-lg border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              active
                ? 'border-vinho bg-rosa-suave/40 ring-1 ring-vinho'
                : 'border-input bg-card hover:border-vinho/40',
            )}
          >
            {Icon && (
              <Icon
                className={cn('mt-0.5 size-5 shrink-0', active ? 'text-vinho' : 'text-muted-foreground')}
                aria-hidden="true"
              />
            )}
            <span>
              <span className="block text-sm font-medium text-foreground">{option.label}</span>
              {option.description && (
                <span className="mt-0.5 block text-xs text-muted-foreground">{option.description}</span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}
