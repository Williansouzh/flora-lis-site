'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

export interface InputPercentProps {
  id?: string
  name?: string
  value: number | null | undefined
  onChange: (value: number | undefined) => void
  onBlur?: () => void
  min?: number
  max?: number
  disabled?: boolean
  placeholder?: string
  className?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/** Input numérico com sufixo "%" fixo — para taxas e descontos percentuais. */
export const InputPercent = React.forwardRef<HTMLInputElement, InputPercentProps>(
  function InputPercent(
    { value, onChange, onBlur, min = 0, max = 100, disabled, placeholder = '0', className, ...aria },
    ref,
  ) {
    return (
      <div className="relative">
        <input
          ref={ref}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          data-slot="input"
          value={value ?? ''}
          onChange={(event) => {
            const raw = event.target.value
            onChange(raw === '' ? undefined : Number(raw))
          }}
          onBlur={onBlur}
          disabled={disabled}
          placeholder={placeholder}
          className={cn(
            'flex h-11 w-full rounded-lg border border-input bg-card py-2 pl-4 pr-9 text-right text-base sm:text-sm tabular-nums text-foreground shadow-sm transition-colors',
            'placeholder:text-muted-foreground',
            'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none',
            'disabled:cursor-not-allowed disabled:opacity-50',
            'aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/20',
            className,
          )}
          {...aria}
        />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          %
        </span>
      </div>
    )
  },
)
