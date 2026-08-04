'use client'

import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface TagMultiSelectOption {
  value: string
  label: string
}

export interface TagMultiSelectProps {
  id?: string
  options: TagMultiSelectOption[]
  value: string[]
  onChange: (value: string[]) => void
  disabled?: boolean
  className?: string
}

/**
 * Multi-seleção com chips removíveis (tags, ocasiões, categorias múltiplas).
 * Pensado para listas curtas e estáveis (até ~15 opções) onde todas cabem
 * visíveis de uma vez — para listas longas, combine `Combobox` com seleção
 * múltipla em vez deste componente.
 */
export function TagMultiSelect({
  id,
  options,
  value,
  onChange,
  disabled,
  className,
}: TagMultiSelectProps) {
  function toggle(optionValue: string) {
    if (disabled) return
    onChange(
      value.includes(optionValue)
        ? value.filter((v) => v !== optionValue)
        : [...value, optionValue],
    )
  }

  return (
    <div id={id} role="group" className={cn('flex flex-wrap gap-2', className)}>
      {options.map((option) => {
        const active = value.includes(option.value)
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => toggle(option.value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              active
                ? 'border-vinho bg-vinho text-primary-foreground'
                : 'border-input bg-card text-foreground hover:border-vinho/40',
            )}
          >
            {option.label}
            {active && <X className="size-3.5" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}
