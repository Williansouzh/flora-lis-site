import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'
import { Label } from '@/components/ui/label'
import {
  CORNER_STYLES,
  CORNER_STYLE_RADIUS,
  FONT_PRESETS,
  FONT_PRESET_VARS,
  type StoreTheme,
} from '@/types/settings'

/**
 * Amostra de texto dos pares de fonte. Uma frase real da loja, e não "Aa": o
 * que decide entre dois pares é como eles tratam acentos, números e uma linha
 * inteira de texto corrido — nada disso aparece em duas letras.
 */
const SAMPLE_TITLE = 'Arranjos Especiais'
const SAMPLE_BODY =
  'Buquês montados à mão no dia da entrega, com flores da estação.'

/** Radiogroup dos pares de fonte, com amostra renderizada na própria fonte. */
export function FontPresetPicker({
  value,
  onChange,
}: {
  value: StoreTheme['fontPreset']
  onChange: (preset: StoreTheme['fontPreset']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <div>
      <Label>{ta('pickers.fontPair')}</Label>
      <p className="mb-2 mt-1 text-xs text-texto-suave">{ta('pickers.fontPairHint')}</p>
      <div
        className="mt-2 grid gap-2 sm:grid-cols-2"
        role="radiogroup"
        aria-label={ta('pickers.fontPair')}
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
                'rounded-lg border p-4 text-left transition-colors',
                selected
                  ? 'border-vinho bg-rosa-suave/40'
                  : 'border-border hover:border-vinho/50',
              )}
            >
              <span
                className="block text-2xl leading-tight text-foreground"
                style={{
                  fontFamily: pair.heading,
                  fontWeight: pair.headingWeight,
                }}
              >
                {SAMPLE_TITLE}
              </span>
              <span
                className="mt-2 block text-xs leading-relaxed text-texto-suave"
                style={{ fontFamily: pair.body }}
              >
                {SAMPLE_BODY}
              </span>
              <span className="mt-3 block text-[0.6875rem] font-medium uppercase tracking-wider text-bordo">
                {tt(`fontPreset.${preset}`)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Radiogroup do estilo de cantos, com um botão e um card de verdade
 * desenhados no raio da opção — o raio é sutil demais para se julgar por nome.
 */
export function CornerStylePicker({
  value,
  onChange,
  /** Cor principal da loja, para o botão da amostra. */
  primaryColor,
}: {
  value: StoreTheme['cornerStyle']
  onChange: (style: StoreTheme['cornerStyle']) => void
  primaryColor: string
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <div>
      <Label>{ta('pickers.corners')}</Label>
      <p className="mb-2 mt-1 text-xs text-texto-suave">{ta('pickers.cornersHint')}</p>
      <div
        className="mt-2 grid gap-2 sm:grid-cols-3"
        role="radiogroup"
        aria-label={ta('pickers.cornerStyle')}
      >
        {CORNER_STYLES.map((style) => {
          const selected = value === style
          const radius = CORNER_STYLE_RADIUS[style]
          return (
            <button
              key={style}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(style)}
              className={cn(
                'flex flex-col gap-3 border p-3 text-left transition-colors',
                selected
                  ? 'border-vinho bg-rosa-suave/40 text-foreground'
                  : 'border-border text-texto-suave hover:border-vinho/50',
              )}
              style={{ borderRadius: radius }}
            >
              <span
                aria-hidden
                className="flex items-center gap-2 bg-creme p-2"
                style={{ borderRadius: radius }}
              >
                <span
                  className="px-2.5 py-1 text-[0.5625rem] uppercase tracking-[0.12em] text-white"
                  style={{ background: primaryColor, borderRadius: radius }}
                >{ta('preview.sampleBuy')}</span>
                <span
                  className="h-6 flex-1 border border-border bg-background"
                  style={{ borderRadius: radius }}
                />
              </span>
              <span className="text-xs font-medium text-foreground">
                {tt(`cornerStyle.${style}`)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
