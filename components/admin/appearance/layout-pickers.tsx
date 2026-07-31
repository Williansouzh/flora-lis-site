import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Label } from '@/components/ui/label'
import {
  CARD_HOVERS,
  CARD_HOVER_HINTS,
  CARD_HOVER_LABELS,
  COLLECTIONS_LAYOUTS,
  COLLECTIONS_LAYOUT_HINTS,
  COLLECTIONS_LAYOUT_LABELS,
  CONTENT_DENSITIES,
  CONTENT_DENSITY_HINTS,
  CONTENT_DENSITY_LABELS,
  STORIES_LAYOUTS,
  STORIES_LAYOUT_HINTS,
  STORIES_LAYOUT_LABELS,
  HEADER_LOGO_POSITIONS,
  HEADER_LOGO_POSITION_LABELS,
  HEADER_STYLES,
  HEADER_STYLE_LABELS,
  HERO_STYLES,
  HERO_STYLE_HINTS,
  HERO_STYLE_LABELS,
  PRODUCT_CARD_STYLES,
  PRODUCT_CARD_STYLE_HINTS,
  PRODUCT_CARD_STYLE_LABELS,
  PRODUCT_GRID_COLUMNS,
  PRODUCT_GRID_COLUMN_HINTS,
  PRODUCT_GRID_COLUMN_LABELS,
  PRODUCT_IMAGE_RATIOS,
  PRODUCT_IMAGE_RATIO_CSS,
  PRODUCT_IMAGE_RATIO_HINTS,
  PRODUCT_IMAGE_RATIO_LABELS,
  STICKY_HEADER_HINTS,
  STICKY_HEADER_LABELS,
  STICKY_HEADER_MODES,
  type StoreTheme,
} from '@/types/settings'

/**
 * Pickers das alavancas de LAYOUT da vitrine (hero, grade, cabeçalho, card).
 *
 * Todos seguem o mesmo contrato: radiogroup de botões com um wireframe
 * desenhado nas CORES DA LOJA. O wireframe é o ponto — "Lateral duplo" não
 * significa nada num dropdown; desenhado, a escolha se resolve num olhar.
 * São divs e não SVG/imagem para que troquem de cor junto com a paleta sem
 * custo de rede nem de bundle.
 */

/** Cores atuais do tema, usadas para colorir os wireframes. */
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

function PickerGroup({
  label,
  hint,
  children,
  className,
}: {
  label: string
  hint?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div>
      <Label>{label}</Label>
      {hint && <p className="mb-2 mt-1 text-xs text-texto-suave">{hint}</p>}
      <div
        className={cn('mt-2 grid gap-2', className)}
        role="radiogroup"
        aria-label={label}
      >
        {children}
      </div>
    </div>
  )
}

function PickerOption({
  selected,
  onSelect,
  label,
  hint,
  preview,
}: {
  selected: boolean
  onSelect: () => void
  label: string
  hint?: string
  preview: ReactNode
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'flex flex-col gap-2 rounded-lg border p-2.5 text-left transition-colors',
        selected
          ? 'border-vinho bg-rosa-suave/40'
          : 'border-border hover:border-vinho/50',
      )}
    >
      <span
        aria-hidden
        className="block overflow-hidden rounded-md border border-border/70"
      >
        {preview}
      </span>
      <span className="text-xs font-medium leading-tight text-foreground">
        {label}
      </span>
      {hint && (
        <span className="text-[0.6875rem] leading-snug text-texto-suave">{hint}</span>
      )}
    </button>
  )
}

/** Traço que representa uma linha de texto no wireframe. */
function Bar({
  w,
  color,
  h = 3,
}: {
  w: string
  color: string
  /** Altura em px — títulos usam 4/5, corpo usa 2/3. */
  h?: number
}) {
  return (
    <span
      className="block rounded-[1px]"
      style={{ width: w, height: h, background: color }}
    />
  )
}

// ─────────────────────────── Hero ───────────────────────────

function HeroPreview({
  style,
  palette,
}: {
  style: StoreTheme['heroStyle']
  palette: PickerPalette
}) {
  const surface: CSSProperties = { background: palette.background }
  const photo = { background: palette.primary, opacity: 0.35 }
  const text = palette.primary
  const onDark = palette.background

  if (style === 'padrao' || style === 'padrao_invertido') {
    const inverted = style === 'padrao_invertido'
    return (
      <span className="flex aspect-[16/10] items-center gap-1.5 p-2" style={surface}>
        <span
          className={cn(
            'flex flex-1 flex-col justify-center gap-1',
            inverted && 'order-2',
          )}
        >
          <Bar w="45%" color={palette.accent} h={2} />
          <Bar w="90%" color={text} h={5} />
          <Bar w="70%" color={text} h={2} />
          <Bar w="40%" color={palette.accent} h={4} />
        </span>
        <span
          className={cn('h-full flex-1 rounded-[2px]', inverted && 'order-1')}
          style={photo}
        />
      </span>
    )
  }

  if (style === 'imersivo') {
    return (
      <span
        className="relative flex aspect-[16/10] flex-col items-center justify-center gap-1"
        style={{ background: palette.primary }}
      >
        <Bar w="30%" color={palette.accent} h={2} />
        <Bar w="70%" color={onDark} h={5} />
        <Bar w="50%" color={onDark} h={2} />
      </span>
    )
  }

  if (style === 'minimal') {
    return (
      <span
        className="flex aspect-[16/10] flex-col items-center justify-center gap-1"
        style={{ background: palette.primary }}
      >
        <Bar w="65%" color={onDark} h={5} />
        <Bar w="45%" color={palette.accent} h={2} />
      </span>
    )
  }

  // lateral_duplo
  return (
    <span className="flex aspect-[16/10] items-stretch gap-1.5 p-2" style={surface}>
      <span className="w-[18%] rounded-[2px]" style={photo} />
      <span className="flex flex-1 flex-col items-center justify-center gap-1">
        <Bar w="80%" color={text} h={5} />
        <Bar w="30%" color={palette.accent} h={2} />
        <Bar w="60%" color={text} h={2} />
      </span>
      <span className="w-[18%] rounded-[2px]" style={photo} />
    </span>
  )
}

export function HeroStylePicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['heroStyle']
  palette: PickerPalette
  onChange: (style: StoreTheme['heroStyle']) => void
}) {
  return (
    <PickerGroup
      label="Estilo do banner"
      className="grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
    >
      {HERO_STYLES.map((style) => (
        <PickerOption
          key={style}
          selected={value === style}
          onSelect={() => onChange(style)}
          label={HERO_STYLE_LABELS[style]}
          hint={HERO_STYLE_HINTS[style]}
          preview={<HeroPreview style={style} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

// ─────────────────────── Grade de produtos ───────────────────────

function GridPreview({
  columns,
  palette,
}: {
  columns: StoreTheme['productGridColumns']
  palette: PickerPalette
}) {
  const count = Number(columns) * 2
  return (
    <span
      className="grid aspect-[16/10] gap-1 p-2"
      style={{
        background: palette.background,
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="rounded-[2px]"
          style={{ background: palette.primary, opacity: 0.3 }}
        />
      ))}
    </span>
  )
}

export function ProductGridDensityPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['productGridColumns']
  palette: PickerPalette
  onChange: (columns: StoreTheme['productGridColumns']) => void
}) {
  return (
    <PickerGroup
      label="Densidade da grade de produtos"
      hint="Vale no computador. No celular a grade se ajusta sozinha."
      className="grid-cols-3"
    >
      {PRODUCT_GRID_COLUMNS.map((columns) => (
        <PickerOption
          key={columns}
          selected={value === columns}
          onSelect={() => onChange(columns)}
          label={PRODUCT_GRID_COLUMN_LABELS[columns]}
          hint={PRODUCT_GRID_COLUMN_HINTS[columns]}
          preview={<GridPreview columns={columns} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

// ─────────────────────────── Cabeçalho ───────────────────────────

function HeaderPreview({
  position,
  transparent,
  palette,
}: {
  position: StoreTheme['headerLogoPosition']
  transparent: boolean
  palette: PickerPalette
}) {
  const centered = position === 'center'
  // Barra transparente é desenhada SOBRE a foto escura; a sólida, sobre o fundo.
  const barColor = transparent ? palette.background : palette.primary
  return (
    <span
      className="flex aspect-[16/10] flex-col"
      style={{ background: transparent ? palette.primary : palette.background }}
    >
      <span
        className={cn(
          'flex items-center gap-1 px-2 py-1.5',
          centered ? 'justify-between' : 'justify-start',
        )}
        style={
          transparent
            ? undefined
            : { background: palette.primary, opacity: 0.92 }
        }
      >
        {centered && <Bar w="20%" color={barColor} h={2} />}
        <Bar w="28%" color={transparent ? palette.accent : palette.background} h={4} />
        <span className={cn('flex gap-1', centered ? '' : 'ml-auto')}>
          <Bar w="10px" color={barColor} h={2} />
          <Bar w="10px" color={barColor} h={2} />
        </span>
      </span>
      <span className="flex flex-1 items-center justify-center">
        <Bar w="55%" color={transparent ? palette.background : palette.primary} h={4} />
      </span>
    </span>
  )
}

export function HeaderStylePicker({
  logoPosition,
  headerStyle,
  palette,
  onChangeLogoPosition,
  onChangeHeaderStyle,
}: {
  logoPosition: StoreTheme['headerLogoPosition']
  headerStyle: StoreTheme['headerStyle']
  palette: PickerPalette
  onChangeLogoPosition: (position: StoreTheme['headerLogoPosition']) => void
  onChangeHeaderStyle: (style: StoreTheme['headerStyle']) => void
}) {
  return (
    <div className="space-y-5">
      <PickerGroup label="Posição do logo" className="grid-cols-2 sm:max-w-md">
        {HEADER_LOGO_POSITIONS.map((position) => (
          <PickerOption
            key={position}
            selected={logoPosition === position}
            onSelect={() => onChangeLogoPosition(position)}
            label={HEADER_LOGO_POSITION_LABELS[position]}
            preview={
              <HeaderPreview
                position={position}
                transparent={headerStyle === 'transparent'}
                palette={palette}
              />
            }
          />
        ))}
      </PickerGroup>

      <PickerGroup
        label="Fundo do cabeçalho"
        hint="Transparente só vale no topo da home, sobre banner escuro (imersivo ou minimal). Nas demais páginas a barra é sempre sólida."
        className="grid-cols-2 sm:max-w-md"
      >
        {HEADER_STYLES.map((style) => (
          <PickerOption
            key={style}
            selected={headerStyle === style}
            onSelect={() => onChangeHeaderStyle(style)}
            label={HEADER_STYLE_LABELS[style]}
            preview={
              <HeaderPreview
                position={logoPosition}
                transparent={style === 'transparent'}
                palette={palette}
              />
            }
          />
        ))}
      </PickerGroup>
    </div>
  )
}

// ────────────────────── Cards de produto ──────────────────────

function CardPreview({
  style,
  palette,
}: {
  style: StoreTheme['productCardStyle']
  palette: PickerPalette
}) {
  const cardStyle: CSSProperties = {
    background: palette.background,
    ...(style === 'border'
      ? { border: `1px solid ${palette.primary}`, padding: 4 }
      : {}),
    ...(style === 'shadow'
      ? { boxShadow: `0 6px 14px -8px ${palette.primary}` }
      : {}),
    ...(style === 'editorial' ? { borderTop: `1px solid ${palette.primary}` } : {}),
  }

  return (
    <span
      className="flex aspect-[16/10] items-center justify-center p-2.5"
      style={{ background: palette.background }}
    >
      <span
        className="flex h-full w-[62%] flex-col gap-1 rounded-[2px] p-1"
        style={cardStyle}
      >
        <span
          className="flex-1 rounded-[1px]"
          style={{ background: palette.primary, opacity: 0.3 }}
        />
        <span
          className={cn(
            'flex flex-col gap-0.5',
            style === 'editorial' && 'pl-1.5',
          )}
          style={
            style === 'editorial'
              ? { borderLeft: `1px solid ${palette.accent}` }
              : undefined
          }
        >
          <Bar w="80%" color={palette.primary} h={2} />
          <Bar w="45%" color={palette.accent} h={2} />
        </span>
      </span>
    </span>
  )
}

export function CardStylePicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['productCardStyle']
  palette: PickerPalette
  onChange: (style: StoreTheme['productCardStyle']) => void
}) {
  return (
    <PickerGroup
      label="Estilo dos cards de produto"
      className="grid-cols-2 lg:grid-cols-4"
    >
      {PRODUCT_CARD_STYLES.map((style) => (
        <PickerOption
          key={style}
          selected={value === style}
          onSelect={() => onChange(style)}
          label={PRODUCT_CARD_STYLE_LABELS[style]}
          hint={PRODUCT_CARD_STYLE_HINTS[style]}
          preview={<CardPreview style={style} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

// ─────────────────────── Densidade de conteúdo ───────────────────────

/** Três traços empilhados com o espaçamento real de cada densidade. */
function DensityPreview({
  density,
  palette,
}: {
  density: StoreTheme['contentDensity']
  palette: PickerPalette
}) {
  const gap = density === 'compact' ? 3 : density === 'balanced' ? 7 : 11
  return (
    <span
      className="flex aspect-[16/10] flex-col items-center justify-center p-2"
      style={{ background: palette.background, gap }}
    >
      {[60, 75, 50].map((w, i) => (
        <span
          key={i}
          className="block rounded-[1px]"
          style={{ width: `${w}%`, height: 3, background: palette.primary, opacity: 0.4 }}
        />
      ))}
    </span>
  )
}

// ─────────────────── Proporção das imagens de produto ───────────────────

function ImageRatioPreview({
  ratio,
  palette,
}: {
  ratio: StoreTheme['productImageRatio']
  palette: PickerPalette
}) {
  return (
    <span
      className="flex aspect-[16/10] items-center justify-center p-2.5"
      style={{ background: palette.background }}
    >
      <span className="flex h-full w-[58%] flex-col gap-1">
        <span
          className="w-full rounded-[2px]"
          style={{
            aspectRatio: PRODUCT_IMAGE_RATIO_CSS[ratio],
            background: palette.primary,
            opacity: 0.32,
            // A foto manda no card; se for muito alta, respeita a altura do box.
            maxHeight: '78%',
          }}
        />
        <Bar w="75%" color={palette.primary} h={2} />
        <Bar w="40%" color={palette.accent} h={2} />
      </span>
    </span>
  )
}

export function ProductImageRatioPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['productImageRatio']
  palette: PickerPalette
  onChange: (ratio: StoreTheme['productImageRatio']) => void
}) {
  return (
    <PickerGroup
      label="Proporção das fotos de produto"
      hint="Vale para todos os cards da vitrine (destaques, coleções, busca)."
      className="grid-cols-2 lg:grid-cols-4"
    >
      {PRODUCT_IMAGE_RATIOS.map((ratio) => (
        <PickerOption
          key={ratio}
          selected={value === ratio}
          onSelect={() => onChange(ratio)}
          label={PRODUCT_IMAGE_RATIO_LABELS[ratio]}
          hint={PRODUCT_IMAGE_RATIO_HINTS[ratio]}
          preview={<ImageRatioPreview ratio={ratio} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

// ─────────────────────── Seção "Momentos" (layout) ───────────────────────

function StoriesLayoutPreview({
  layout,
  palette,
}: {
  layout: StoreTheme['storiesLayout']
  palette: PickerPalette
}) {
  const card = { background: palette.primary, opacity: 0.3 } as const
  // Carrossel: cards com um "corte" na borda (rolagem manual). Esteira: cards
  // fluindo para fora dos dois lados (loop contínuo).
  const widths = layout === 'marquee' ? ['30%', '30%', '30%', '30%'] : ['34%', '34%', '34%']
  return (
    <span
      className="flex aspect-[16/10] items-center gap-1.5 overflow-hidden p-2"
      style={{ background: palette.background, justifyContent: layout === 'marquee' ? 'center' : 'flex-start' }}
    >
      {widths.map((w, i) => (
        <span key={i} className="h-[70%] flex-none rounded-[2px]" style={{ ...card, width: w }} />
      ))}
    </span>
  )
}

export function StoriesLayoutPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['storiesLayout']
  palette: PickerPalette
  onChange: (layout: StoreTheme['storiesLayout']) => void
}) {
  return (
    <PickerGroup
      label="Seção “Momentos”"
      hint="Como as histórias de clientes aparecem na home."
      className="grid-cols-2 sm:max-w-md"
    >
      {STORIES_LAYOUTS.map((layout) => (
        <PickerOption
          key={layout}
          selected={value === layout}
          onSelect={() => onChange(layout)}
          label={STORIES_LAYOUT_LABELS[layout]}
          hint={STORIES_LAYOUT_HINTS[layout]}
          preview={<StoriesLayoutPreview layout={layout} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

// ─────────────────────── Seção "Coleções" (layout) ───────────────────────

function CollectionsLayoutPreview({
  layout,
  palette,
}: {
  layout: StoreTheme['collectionsLayout']
  palette: PickerPalette
}) {
  // Grade: 3 colunas iguais. Sanfona: a 1ª expandida, as outras recuadas.
  const widths = layout === 'accordion' ? ['52%', '24%', '24%'] : ['33.33%', '33.33%', '33.33%']
  return (
    <span className="flex aspect-[16/10] items-stretch gap-1 p-2" style={{ background: palette.background }}>
      {widths.map((w, i) => (
        <span
          key={i}
          className="rounded-[2px]"
          style={{ width: w, background: palette.primary, opacity: layout === 'accordion' && i === 0 ? 0.42 : 0.28 }}
        />
      ))}
    </span>
  )
}

export function CollectionsLayoutPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['collectionsLayout']
  palette: PickerPalette
  onChange: (layout: StoreTheme['collectionsLayout']) => void
}) {
  return (
    <PickerGroup
      label="Seção “Coleções”"
      hint="Grade fixa ou sanfona que expande a coluna sob o mouse (desktop)."
      className="grid-cols-2 sm:max-w-md"
    >
      {COLLECTIONS_LAYOUTS.map((layout) => (
        <PickerOption
          key={layout}
          selected={value === layout}
          onSelect={() => onChange(layout)}
          label={COLLECTIONS_LAYOUT_LABELS[layout]}
          hint={COLLECTIONS_LAYOUT_HINTS[layout]}
          preview={<CollectionsLayoutPreview layout={layout} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

// ─────────────────────── Interação do card (hover) ───────────────────────

function CardHoverPreview({
  mode,
  palette,
}: {
  mode: StoreTheme['cardHover']
  palette: PickerPalette
}) {
  const photo = { background: palette.primary, opacity: 0.32 } as const
  return (
    <span
      className="flex aspect-[16/10] items-center justify-center p-2.5"
      style={{ background: palette.background }}
    >
      <span className="relative flex h-full w-[52%] items-center justify-center">
        {/* 'swap' mostra uma 2ª foto deslocada atrás; os demais, uma foto só. */}
        {mode === 'swap' && (
          <span
            className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-[2px]"
            style={{ background: palette.accent, opacity: 0.4 }}
          />
        )}
        <span className="relative h-full w-full rounded-[2px]" style={photo}>
          {mode === 'zoom' && (
            <span
              className="absolute inset-[22%] rounded-[1px] border"
              style={{ borderColor: palette.background, opacity: 0.9 }}
            />
          )}
          {mode === 'overlay' && (
            <span
              className="absolute inset-0 flex items-center justify-center rounded-[2px]"
              style={{ background: `color-mix(in srgb, ${palette.primary} 55%, transparent)` }}
            >
              <Bar w="45%" color={palette.background} h={3} />
            </span>
          )}
        </span>
      </span>
    </span>
  )
}

export function CardHoverPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['cardHover']
  palette: PickerPalette
  onChange: (mode: StoreTheme['cardHover']) => void
}) {
  return (
    <PickerGroup
      label="Interação dos cards"
      hint="O que acontece ao passar o mouse (ou tocar) num produto."
      className="grid-cols-2 lg:grid-cols-4"
    >
      {CARD_HOVERS.map((mode) => (
        <PickerOption
          key={mode}
          selected={value === mode}
          onSelect={() => onChange(mode)}
          label={CARD_HOVER_LABELS[mode]}
          hint={CARD_HOVER_HINTS[mode]}
          preview={<CardHoverPreview mode={mode} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

// ─────────────────────── Cabeçalho fixo (sticky) ───────────────────────

function StickyHeaderPreview({
  mode,
  palette,
}: {
  mode: StoreTheme['stickyHeader']
  palette: PickerPalette
}) {
  const sticky = mode === 'on'
  return (
    <span
      className="relative flex aspect-[16/10] flex-col overflow-hidden"
      style={{ background: palette.background }}
    >
      {/* Conteúdo "rolado": duas seções que sobem. */}
      <span className="mt-5 flex flex-1 flex-col gap-1 px-2">
        <Bar w="70%" color={palette.primary} h={2} />
        <Bar w="50%" color={palette.accent} h={2} />
        <Bar w="60%" color={palette.primary} h={2} />
      </span>
      {/* A barra: `on` fica colada no topo (com sombra); `off` rolou para cima. */}
      <span
        className="absolute inset-x-0 flex items-center gap-1 px-2 py-1"
        style={{
          top: sticky ? 0 : -14,
          background: palette.primary,
          opacity: 0.95,
          boxShadow: sticky ? `0 3px 6px -3px ${palette.primary}` : 'none',
        }}
      >
        <Bar w="26%" color={palette.background} h={3} />
        <span className="ml-auto flex gap-1">
          <Bar w="8px" color={palette.background} h={2} />
          <Bar w="8px" color={palette.background} h={2} />
        </span>
      </span>
    </span>
  )
}

export function StickyHeaderPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['stickyHeader']
  palette: PickerPalette
  onChange: (mode: StoreTheme['stickyHeader']) => void
}) {
  return (
    <PickerGroup
      label="Cabeçalho ao rolar"
      hint="Fixo mantém a navegação sempre à mão; rolar libera a tela no celular."
      className="grid-cols-2 sm:max-w-md"
    >
      {STICKY_HEADER_MODES.map((mode) => (
        <PickerOption
          key={mode}
          selected={value === mode}
          onSelect={() => onChange(mode)}
          label={STICKY_HEADER_LABELS[mode]}
          hint={STICKY_HEADER_HINTS[mode]}
          preview={<StickyHeaderPreview mode={mode} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

export function ContentDensityPicker({
  value,
  palette,
  onChange,
}: {
  value: StoreTheme['contentDensity']
  palette: PickerPalette
  onChange: (density: StoreTheme['contentDensity']) => void
}) {
  return (
    <PickerGroup
      label="Densidade de conteúdo"
      hint="Respiro vertical entre as seções da home (manifesto, destaques, depoimentos…)."
      className="grid-cols-3"
    >
      {CONTENT_DENSITIES.map((density) => (
        <PickerOption
          key={density}
          selected={value === density}
          onSelect={() => onChange(density)}
          label={CONTENT_DENSITY_LABELS[density]}
          hint={CONTENT_DENSITY_HINTS[density]}
          preview={<DensityPreview density={density} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}
