'use client'

import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import {
  CORNER_STYLE_RADIUS,
  FONT_PRESET_VARS,
  type ThemeStyle,
} from '@/types/settings'

/**
 * Mini-vitrine renderizada de um tema (preset ou salvo): fundo, título na fonte
 * e cor certas, botão com o canto do tema e um ponto de destaque. Não usa
 * imagem — é sempre fiel ao estilo, sem precisar subir print.
 */
export function ThemePreviewCard({
  style,
  label,
  selected,
  onClick,
}: {
  style: ThemeStyle
  label: string
  selected?: boolean
  onClick?: () => void
}) {
  const ta = useTranslations('admin.appearance')
  const font = FONT_PRESET_VARS[style.fontPreset]?.heading
  const radius = CORNER_STYLE_RADIUS[style.cornerStyle] ?? '0.25rem'

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl border text-left transition-colors',
        selected ? 'border-vinho ring-2 ring-vinho/30' : 'border-border hover:border-vinho/50',
      )}
    >
      {/* Prévia */}
      <span
        className="relative block h-28 w-full px-3 py-3"
        style={{ backgroundColor: style.backgroundColor || '#f3ede4' }}
      >
        <span
          className="block truncate text-sm"
          style={{ color: style.primaryColor || '#5c1a2a', fontFamily: font }}
        >{ta('preview.sampleTitle')}</span>
        <span
          className="mt-3 inline-block px-3 py-1 text-[0.65rem] text-white"
          style={{ backgroundColor: style.primaryColor || '#5c1a2a', borderRadius: radius }}
        >{ta('preview.sampleBuy')}</span>
        <span
          className="absolute bottom-3 right-3 size-4 rounded-full border border-black/10"
          style={{ backgroundColor: style.accentColor || '#b8956a' }}
          aria-hidden
        />
        {selected && (
          <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-vinho text-white">
            <Check className="size-3.5" />
          </span>
        )}
      </span>
      {/* Rótulo */}
      <span className="flex items-center justify-between gap-2 border-t border-border bg-background px-3 py-2">
        <span className="truncate text-xs font-medium text-foreground">{label}</span>
        <span className="flex shrink-0 gap-1" aria-hidden>
          {[style.backgroundColor, style.primaryColor, style.accentColor].map((c, i) => (
            <span
              key={i}
              className="size-3 rounded-full border border-black/10"
              style={{ backgroundColor: c || '#ccc' }}
            />
          ))}
        </span>
      </span>
    </button>
  )
}
