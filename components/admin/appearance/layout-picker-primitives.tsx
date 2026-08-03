import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Label } from '@/components/ui/label'
import type { StoreTheme } from '@/types/settings'

export interface PickerPalette {
  primary: string
  accent: string
  background: string
}

export function paletteOf(theme: StoreTheme): PickerPalette {
  return {
    primary: theme.primaryColor || '#5c1a2a',
    accent: theme.accentColor || '#b8956a',
    background: theme.backgroundColor || '#f3ede4',
  }
}

export function PickerGroup({ label, hint, children, className }: {
  label: string
  hint?: string
  children: ReactNode
  className?: string
}) {
  return <div>
    <Label>{label}</Label>
    {hint && <p className="mb-2 mt-1 text-xs text-texto-suave">{hint}</p>}
    <div className={cn('mt-2 grid gap-2', className)} role="radiogroup" aria-label={label}>
      {children}
    </div>
  </div>
}

export function PickerOption({ selected, onSelect, label, hint, preview }: {
  selected: boolean
  onSelect: () => void
  label: string
  hint?: string
  preview: ReactNode
}) {
  return <button type="button" role="radio" aria-checked={selected} onClick={onSelect}
    className={cn('flex flex-col gap-2 rounded-lg border p-2.5 text-left transition-colors',
      selected ? 'border-vinho bg-rosa-suave/40' : 'border-border hover:border-vinho/50')}>
    <span aria-hidden className="block overflow-hidden rounded-md border border-border/70">{preview}</span>
    <span className="text-xs font-medium leading-tight text-foreground">{label}</span>
    {hint && <span className="text-[0.6875rem] leading-snug text-texto-suave">{hint}</span>}
  </button>
}

export function Bar({ w, color, h = 3 }: { w: string; color: string; h?: number }) {
  return <span className="block rounded-[1px]" style={{ width: w, height: h, background: color }} />
}
