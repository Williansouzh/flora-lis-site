'use client'

import * as React from 'react'
import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox'
import { Check, ChevronsUpDown, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ComboboxOption {
  value: string
  label: string
}

export interface ComboboxProps {
  id?: string
  options: ComboboxOption[]
  value: string | null | undefined
  onChange: (value: string | null) => void
  placeholder?: string
  emptyText?: string
  disabled?: boolean
  className?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/**
 * Select com busca — para listas longas (clientes, produtos, bairros,
 * categorias com muitos itens) onde um `<select>` nativo obriga a rolar uma
 * lista enorme. Filtro por texto embutido no Base UI Combobox; o valor
 * exposto ao formulário é sempre a string `value`, não o objeto da opção.
 */
export function Combobox({
  id,
  options,
  value,
  onChange,
  placeholder = 'Buscar...',
  emptyText = 'Nenhum resultado.',
  disabled,
  className,
  ...aria
}: ComboboxProps) {
  const selected = options.find((option) => option.value === value) ?? null

  return (
    <ComboboxPrimitive.Root
      items={options}
      value={selected}
      onValueChange={(item) => onChange(item ? item.value : null)}
      disabled={disabled}
    >
      <div className="relative">
        <ComboboxPrimitive.Input
          id={id}
          placeholder={placeholder}
          disabled={disabled}
          className={cn(
            'flex h-11 w-full rounded-lg border border-input bg-card py-2 pl-4 pr-16 text-base sm:text-sm text-foreground shadow-sm transition-colors',
            'placeholder:text-muted-foreground',
            'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none',
            'disabled:cursor-not-allowed disabled:opacity-50',
            'aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/20',
            className,
          )}
          {...aria}
        />
        <ComboboxPrimitive.Clear
          aria-label="Limpar seleção"
          className="absolute right-8 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" />
        </ComboboxPrimitive.Clear>
        <ComboboxPrimitive.Icon className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
          <ChevronsUpDown className="size-4" />
        </ComboboxPrimitive.Icon>
      </div>
      <ComboboxPrimitive.Portal>
        <ComboboxPrimitive.Positioner sideOffset={4} className="z-50 w-[var(--anchor-width)]">
          <ComboboxPrimitive.Popup className="max-h-64 overflow-auto rounded-lg border border-border bg-background p-1 shadow-lg">
            <ComboboxPrimitive.Empty className="px-3 py-6 text-center text-sm text-muted-foreground">
              {emptyText}
            </ComboboxPrimitive.Empty>
            <ComboboxPrimitive.List>
              {(item: ComboboxOption) => (
                <ComboboxPrimitive.Item
                  key={item.value}
                  value={item}
                  className="group flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-sm text-foreground data-[highlighted]:bg-muted"
                >
                  {item.label}
                  <Check className="size-4 shrink-0 opacity-0 group-data-[selected]:opacity-100" aria-hidden="true" />
                </ComboboxPrimitive.Item>
              )}
            </ComboboxPrimitive.List>
          </ComboboxPrimitive.Popup>
        </ComboboxPrimitive.Positioner>
      </ComboboxPrimitive.Portal>
    </ComboboxPrimitive.Root>
  )
}
