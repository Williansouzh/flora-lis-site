'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

export interface InputCurrencyProps {
  id?: string
  name?: string
  /** Valor em centavos. `undefined`/`null` renderiza o campo vazio. */
  value: number | null | undefined
  onChange: (cents: number | undefined) => void
  onBlur?: () => void
  disabled?: boolean
  placeholder?: string
  className?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

function centsToDisplay(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/**
 * Input de moeda estilo "calculadora": o usuário digita só números e eles
 * entram pela direita — 15900 vira R$ 159,00 progressivamente, sem precisar
 * digitar vírgula. Valor exposto sempre em centavos (mesma unidade do resto
 * do sistema — preço, custo, desconto).
 */
export const InputCurrency = React.forwardRef<HTMLInputElement, InputCurrencyProps>(
  function InputCurrency(
    { value, onChange, onBlur, disabled, placeholder = '0,00', className, ...aria },
    ref,
  ) {
    const display = value != null ? centsToDisplay(value) : ''

    function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
      const digits = event.target.value.replace(/\D/g, '')
      if (!digits) {
        onChange(undefined)
        return
      }
      onChange(Number(digits))
    }

    return (
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          R$
        </span>
        <input
          ref={ref}
          type="text"
          inputMode="decimal"
          data-slot="input"
          value={display}
          onChange={handleChange}
          onBlur={onBlur}
          disabled={disabled}
          placeholder={placeholder}
          className={cn(
            'flex h-11 w-full rounded-lg border border-input bg-card py-2 pl-10 pr-4 text-right text-base sm:text-sm tabular-nums text-foreground shadow-sm transition-colors',
            'placeholder:text-muted-foreground',
            'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none',
            'disabled:cursor-not-allowed disabled:opacity-50',
            'aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/20',
            className,
          )}
          {...aria}
        />
      </div>
    )
  },
)
