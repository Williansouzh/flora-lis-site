'use client'

import * as React from 'react'
import { Switch as SwitchPrimitive } from '@base-ui/react/switch'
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
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <span>
        <span className="block text-sm font-medium text-foreground">{label}</span>
        {description && (
          <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>
        )}
      </span>
      <SwitchPrimitive.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className={cn(
          'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border border-input bg-muted transition-colors',
          'data-[checked]:border-vinho data-[checked]:bg-vinho',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2',
        )}
      >
        <SwitchPrimitive.Thumb
          className={cn(
            'block size-4 translate-x-1 rounded-full bg-background shadow transition-transform',
            'data-[checked]:translate-x-5',
          )}
        />
      </SwitchPrimitive.Root>
    </label>
  )
}
