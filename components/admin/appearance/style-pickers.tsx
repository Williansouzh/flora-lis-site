import { cn } from '@/lib/utils'
import { Label } from '@/components/ui/label'
import {
  CORNER_STYLES,
  CORNER_STYLE_LABELS,
  CORNER_STYLE_RADIUS,
  FONT_PRESETS,
  FONT_PRESET_LABELS,
  FONT_PRESET_VARS,
  HERO_STYLES,
  HERO_STYLE_LABELS,
  type StoreTheme,
} from '@/types/settings'

/** Radiogroup dos pares de fonte, com amostra renderizada na própria fonte. */
export function FontPresetPicker({
  value,
  onChange,
}: {
  value: StoreTheme['fontPreset']
  onChange: (preset: StoreTheme['fontPreset']) => void
}) {
  return (
    <div>
      <Label>Par de fontes</Label>
      <div
        className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4"
        role="radiogroup"
        aria-label="Par de fontes"
      >
        {FONT_PRESETS.map((preset) => {
          const selected = value === preset
          const pair = FONT_PRESET_VARS[preset]
          return (
            <button
              key={preset}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(preset)}
              className={cn(
                'rounded-lg border p-3 text-left transition-colors',
                selected
                  ? 'border-vinho bg-rosa-suave/50'
                  : 'border-border hover:border-vinho/50',
              )}
            >
              <span
                className="block text-2xl text-foreground"
                style={{ fontFamily: pair.heading }}
              >
                Aa
              </span>
              <span
                className="block text-sm font-medium text-foreground"
                style={{ fontFamily: pair.body }}
              >
                {FONT_PRESET_LABELS[preset]}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Radiogroup do estilo de cantos, com o raio aplicado no próprio botão. */
export function CornerStylePicker({
  value,
  onChange,
}: {
  value: StoreTheme['cornerStyle']
  onChange: (style: StoreTheme['cornerStyle']) => void
}) {
  return (
    <div>
      <Label>Cantos</Label>
      <div
        className="mt-2 flex flex-wrap gap-2"
        role="radiogroup"
        aria-label="Estilo dos cantos"
      >
        {CORNER_STYLES.map((style) => {
          const selected = value === style
          return (
            <button
              key={style}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(style)}
              className={cn(
                'flex items-center gap-2 border px-4 py-2 text-sm font-medium transition-colors',
                selected
                  ? 'border-vinho bg-rosa-suave/50 text-foreground'
                  : 'border-border text-texto-suave hover:border-vinho/50',
              )}
              style={{ borderRadius: CORNER_STYLE_RADIUS[style] }}
            >
              <span
                className="size-4 border-2 border-current"
                style={{ borderRadius: CORNER_STYLE_RADIUS[style] }}
              />
              {CORNER_STYLE_LABELS[style]}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Radiogroup do estilo do banner principal da home. */
export function HeroStylePicker({
  value,
  onChange,
}: {
  value: StoreTheme['heroStyle']
  onChange: (style: StoreTheme['heroStyle']) => void
}) {
  return (
    <div>
      <Label>Estilo do banner</Label>
      <div
        className="mt-2 flex flex-col gap-2 sm:flex-row"
        role="radiogroup"
        aria-label="Estilo do banner"
      >
        {HERO_STYLES.map((style) => {
          const selected = value === style
          return (
            <button
              key={style}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(style)}
              className={cn(
                'flex-1 rounded-lg border p-3 text-left text-sm transition-colors',
                selected
                  ? 'border-vinho bg-rosa-suave/50 text-foreground'
                  : 'border-border text-texto-suave hover:border-vinho/50',
              )}
            >
              {HERO_STYLE_LABELS[style]}
            </button>
          )
        })}
      </div>
    </div>
  )
}
