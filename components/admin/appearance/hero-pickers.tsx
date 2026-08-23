import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'
import { Label } from '@/components/ui/label'
import {
  FONT_PRESET_VARS,
  HERO_ALIGNS,
  HERO_FONT_PRESETS,
  HERO_HEIGHTS,
  HERO_OVERLAYS,
  HERO_OVERLAY_OPACITY,
  HERO_TITLE_ACCENTS,
  HERO_VERTICAL_ALIGNS,
  type StoreTheme,
} from '@/types/settings'
import {
  Bar,
  PickerGroup,
  PickerOption,
  type PickerPalette,
} from './layout-picker-primitives'

/**
 * Pickers das alavancas FINAS do banner — as que ajustam um layout já
 * escolhido (alinhamento, altura, véu, tipografia) em vez de trocá-lo.
 *
 * Ficam separados de `layout-pickers.tsx` porque a seção do banner passou a ter
 * mais controles do que o resto da vitrine inteira, e misturar os dois deixava
 * o arquivo grande demais para achar qualquer coisa.
 *
 * A opção `auto` aparece primeiro em quase todos: é o default e significa "o
 * que este layout já faz". Sem ela, escolher qualquer valor concreto viraria
 * uma decisão obrigatória para uma loja que só queria trocar a foto.
 */

// ─────────────────────── Alinhamento horizontal ───────────────────────

function AlignPreview({
  align,
  palette,
}: {
  align: StoreTheme['heroAlign']
  palette: PickerPalette
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  const items =
    align === 'esquerda'
      ? 'items-start'
      : align === 'direita'
        ? 'items-end'
        : 'items-center'
  return (
    <span
      className={cn(
        'flex aspect-[16/9] flex-col justify-center gap-1 p-2.5',
        // `auto` desenha o layout indeciso: barras centradas com um traço de
        // referência, para não sugerir um alinhamento que ele não impõe.
        align === 'auto' ? 'items-center opacity-60' : items,
      )}
      style={{ background: palette.background }}
    >
      <Bar w="35%" color={palette.accent} h={2} />
      <Bar w="85%" color={palette.primary} h={5} />
      <Bar w="60%" color={palette.primary} h={2} />
    </span>
  )
}

export function HeroAlignPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['heroAlign']
  palette: PickerPalette
  onChange: (align: StoreTheme['heroAlign']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <PickerGroup
      label={ta('pickers.textAlign')}
      hint={ta('pickers.textAlignHint')}
      className="grid-cols-2 md:grid-cols-4"
    >
      {HERO_ALIGNS.map((align) => (
        <PickerOption
          key={align}
          selected={value === align}
          onSelect={() => onChange(align)}
          label={tt(`heroAlign.${align}`)}
          preview={<AlignPreview align={align} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

// ──────────────────────── Posição vertical ────────────────────────

function VerticalPreview({
  position,
  palette,
}: {
  position: StoreTheme['heroVerticalAlign']
  palette: PickerPalette
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  const justify =
    position === 'topo'
      ? 'justify-start'
      : position === 'base'
        ? 'justify-end'
        : 'justify-center'
  return (
    <span
      className={cn(
        'flex aspect-[16/9] flex-col items-center gap-1 p-2.5',
        position === 'auto' ? 'justify-center opacity-60' : justify,
      )}
      style={{ background: palette.primary }}
    >
      <Bar w="75%" color={palette.background} h={5} />
      <Bar w="50%" color={palette.accent} h={2} />
    </span>
  )
}

export function HeroVerticalAlignPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['heroVerticalAlign']
  palette: PickerPalette
  onChange: (position: StoreTheme['heroVerticalAlign']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <PickerGroup
      label={ta('pickers.textPosition')}
      hint={ta('pickers.textPositionHint')}
      className="grid-cols-2 md:grid-cols-4"
    >
      {HERO_VERTICAL_ALIGNS.map((position) => (
        <PickerOption
          key={position}
          selected={value === position}
          onSelect={() => onChange(position)}
          label={tt(`heroVerticalAlign.${position}`)}
          preview={<VerticalPreview position={position} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

// ──────────────────────────── Altura ────────────────────────────

/** Fração da moldura que o banner ocupa em cada opção — só ilustrativa. */
const HEIGHT_FILL: Record<StoreTheme['heroHeight'], string> = {
  auto: '55%',
  compacto: '35%',
  medio: '65%',
  cheio: '100%',
}

function HeightPreview({
  height,
  palette,
}: {
  height: StoreTheme['heroHeight']
  palette: PickerPalette
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <span
      className="flex aspect-[16/9] flex-col"
      style={{ background: palette.background }}
    >
      <span
        className={cn(
          'flex items-center justify-center',
          height === 'auto' && 'opacity-60',
        )}
        style={{ height: HEIGHT_FILL[height], background: palette.primary }}
      >
        <Bar w="60%" color={palette.background} h={4} />
      </span>
      {/* O que sobra abaixo é o catálogo — é o que a loja ganha ao encurtar. */}
      <span className="flex flex-1 items-center gap-1 px-2">
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            className="h-1.5 flex-1 rounded-[1px]"
            style={{ background: palette.primary, opacity: 0.3 }}
          />
        ))}
      </span>
    </span>
  )
}

export function HeroHeightPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['heroHeight']
  palette: PickerPalette
  onChange: (height: StoreTheme['heroHeight']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <PickerGroup
      label={ta('pickers.heroHeight')}
      hint={ta('pickers.heroHeightHint')}
      className="grid-cols-2 md:grid-cols-4"
    >
      {HERO_HEIGHTS.map((height) => (
        <PickerOption
          key={height}
          selected={value === height}
          onSelect={() => onChange(height)}
          label={tt(`heroHeight.${height}`)}
          preview={<HeightPreview height={height} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

// ───────────────────────────── Véu ─────────────────────────────

function OverlayPreview({
  overlay,
  palette,
}: {
  overlay: StoreTheme['heroOverlay']
  palette: PickerPalette
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <span
      className="relative flex aspect-[16/9] items-center justify-center"
      style={{ background: '#1c1512' }}
    >
      {/* A "foto" é a cor principal da loja com a MESMA opacidade que o
          banner vai aplicar — assim o painel mostra o efeito real, não um
          rótulo. */}
      <span
        className="absolute inset-0"
        style={{
          background: palette.primary,
          opacity: Number(HERO_OVERLAY_OPACITY[overlay]),
        }}
      />
      <span className="relative flex flex-col items-center gap-1">
        <Bar w="60px" color={palette.background} h={4} />
        <Bar w="36px" color={palette.accent} h={2} />
      </span>
    </span>
  )
}

export function HeroOverlayPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['heroOverlay']
  palette: PickerPalette
  onChange: (overlay: StoreTheme['heroOverlay']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <PickerGroup
      label={ta('pickers.overlay')}
      hint={ta('pickers.overlayHint')}
      className="grid-cols-2 md:grid-cols-4"
    >
      {HERO_OVERLAYS.map((overlay) => (
        <PickerOption
          key={overlay}
          selected={value === overlay}
          onSelect={() => onChange(overlay)}
          label={tt(`heroOverlay.${overlay}`)}
          preview={<OverlayPreview overlay={overlay} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

// ─────────────────────── Fonte própria do banner ───────────────────────

export function HeroFontPicker({
  value,
  siteFont,
  onChange,
}: {
  value: StoreTheme['heroFontPreset']
  /** Par escolhido para o site — é o que "Mesma do site" mostra. */
  siteFont: StoreTheme['fontPreset']
  onChange: (preset: StoreTheme['heroFontPreset']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <div>
      <Label>{ta('pickers.heroFont')}</Label>
      <p className="mb-2 mt-1 text-xs text-texto-suave">
        Deixe o banner com uma fonte diferente do resto do site — é o contraste
        que faz a primeira tela parecer outra loja.
      </p>
      <div
        className="mt-2 grid gap-2 sm:grid-cols-2"
        role="radiogroup"
        aria-label={ta('pickers.heroFont')}
      >
        {HERO_FONT_PRESETS.map((preset) => {
          const selected = value === preset
          // "Mesma do site" precisa mostrar a fonte que ela realmente usa,
          // senão a opção vira um rótulo sem informação nenhuma.
          const pair = FONT_PRESET_VARS[preset === 'herdar' ? siteFont : preset]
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
                className="block text-xl leading-tight text-foreground"
                style={{ fontFamily: pair.heading, fontWeight: pair.headingWeight }}
              >{ta('preview.sampleHero')}</span>
              <span className="mt-1.5 block text-[0.6875rem] text-texto-suave">
                {tt(`heroFontPreset.${preset}`)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ─────────────────────── Grifo do fim do título ───────────────────────

function AccentPreview({
  accent,
  palette,
}: {
  accent: StoreTheme['heroTitleAccent']
  palette: PickerPalette
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <span
      className="flex aspect-[16/9] flex-col items-center justify-center gap-1 p-2.5"
      style={{ background: palette.background }}
    >
      <span className="flex w-full items-center justify-center gap-1">
        <Bar w="40%" color={palette.primary} h={5} />
        <Bar
          w="30%"
          color={accent === 'on' ? palette.accent : palette.primary}
          h={5}
        />
      </span>
      <Bar w="55%" color={palette.primary} h={2} />
    </span>
  )
}

export function HeroTitleAccentPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['heroTitleAccent']
  palette: PickerPalette
  onChange: (accent: StoreTheme['heroTitleAccent']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <PickerGroup
      label={ta('pickers.titleAccent')}
      hint={ta('pickers.titleAccentHint')}
      className="grid-cols-2"
    >
      {HERO_TITLE_ACCENTS.map((accent) => (
        <PickerOption
          key={accent}
          selected={value === accent}
          onSelect={() => onChange(accent)}
          label={tt(`heroTitleAccent.${accent}`)}
          preview={<AccentPreview accent={accent} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}
