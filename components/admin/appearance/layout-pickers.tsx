import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import {
  HEADER_BRAND_DISPLAYS,
  HEADER_LOGO_POSITIONS,
  HEADER_STYLES,
  HERO_STYLES,
  PRODUCT_CARD_STYLES,
  PRODUCT_GRID_COLUMNS,
  type StoreTheme,
} from '@/types/settings'
import {
  Bar,
  PickerGroup,
  PickerOption,
  paletteOf,
  type PickerPalette,
} from './layout-picker-primitives'

export { paletteOf, type PickerPalette } from './layout-picker-primitives'

/**
 * Pickers das alavancas de LAYOUT da vitrine (hero, grade, cabeçalho, card).
 *
 * Todos seguem o mesmo contrato: radiogroup de botões com um wireframe
 * desenhado nas CORES DA LOJA. O wireframe é o ponto — "Lateral duplo" não
 * significa nada num dropdown; desenhado, a escolha se resolve num olhar.
 * São divs e não SVG/imagem para que troquem de cor junto com a paleta sem
 * custo de rede nem de bundle.
 */

// ─────────────────────────── Hero ───────────────────────────

function HeroPreview({
  style,
  palette,
}: {
  style: StoreTheme['heroStyle']
  palette: PickerPalette
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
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

  if (style === 'lateral_duplo') {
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

  // Split sangrado: como o padrão, mas SEM respiro — a foto encosta na borda.
  // O wireframe precisa mostrar isso, senão não se distingue do `padrao`.
  if (style === 'split_sangrado') {
    return (
      <span className="flex aspect-[16/10] items-stretch" style={surface}>
        <span className="flex flex-1 flex-col justify-center gap-1 p-2">
          <Bar w="50%" color={palette.accent} h={2} />
          <Bar w="95%" color={text} h={5} />
          <Bar w="75%" color={text} h={2} />
          <Bar w="45%" color={palette.accent} h={4} />
        </span>
        <span className="flex-1" style={{ background: palette.primary, opacity: 0.5 }} />
      </span>
    )
  }

  // Faixa compacta: o ponto é o que aparece ABAIXO dela — por isso o wireframe
  // desenha a fileira de produtos que sobe para a primeira tela.
  if (style === 'faixa_compacta') {
    return (
      <span className="flex aspect-[16/10] flex-col" style={surface}>
        <span
          className="flex items-center justify-between gap-2 px-2 py-2"
          style={{ background: palette.primary }}
        >
          <span className="flex flex-1 flex-col gap-1">
            <Bar w="70%" color={onDark} h={4} />
            <Bar w="45%" color={palette.accent} h={2} />
          </span>
          <Bar w="22%" color={onDark} h={6} />
        </span>
        <span className="flex flex-1 items-center gap-1.5 p-2">
          {[0, 1, 2, 3].map((index) => (
            <span key={index} className="h-full flex-1 rounded-[2px]" style={photo} />
          ))}
        </span>
      </span>
    )
  }

  // Em flor: gradiente da cor principal, texto à esquerda e o buquê (a bolinha
  // grande) à direita, com pétalas soltas — é o que distingue do `padrao`.
  if (style === 'em_flor') {
    return (
      <span
        className="relative flex aspect-[16/10] items-center gap-1.5 overflow-hidden p-2"
        style={{
          background: `linear-gradient(155deg, ${palette.accent}, ${palette.primary} 70%)`,
        }}
      >
        <span className="flex flex-1 flex-col justify-center gap-1">
          <Bar w="45%" color={palette.accent} h={2} />
          <Bar w="90%" color={onDark} h={5} />
          <Bar w="65%" color={onDark} h={2} />
        </span>
        <span className="flex flex-1 items-center justify-center">
          <span
            className="size-[62%] rounded-full"
            style={{ background: onDark, opacity: 0.85 }}
          />
        </span>
        {[
          'left-[48%] top-[12%]',
          'left-[86%] top-[22%]',
          'left-[58%] top-[74%]',
        ].map((pos) => (
          <span
            key={pos}
            aria-hidden
            className={cn('absolute size-1.5 rounded-full', pos)}
            style={{ background: onDark, opacity: 0.7 }}
          />
        ))}
      </span>
    )
  }

  // Família "em flor": gradiente da cor + buquê (a bolinha) + pétalas soltas. O desenho de cada
  // composição precisa ser diferente o bastante para o lojista escolher só olhando.
  if (
    style === 'flor_centro' ||
    style === 'flor_cheia' ||
    style === 'flor_editorial' ||
    style === 'flor_slides'
  ) {
    const bg = `linear-gradient(155deg, ${palette.accent}, ${palette.primary} 70%)`
    const ball = (size: string, extra = '') => (
      <span
        className={cn('shrink-0 rounded-full', size, extra)}
        style={{ background: onDark, opacity: 0.88 }}
      />
    )
    const petals = ['left-[12%] top-[14%]', 'left-[84%] top-[24%]', 'left-[70%] top-[78%]'].map((pos) => (
      <span
        key={pos}
        aria-hidden
        className={cn('absolute size-1.5 rounded-full', pos)}
        style={{ background: onDark, opacity: 0.65 }}
      />
    ))

    if (style === 'flor_centro') {
      return (
        <span
          className="relative flex aspect-[16/10] flex-col items-center justify-center gap-1 overflow-hidden p-2"
          style={{ background: bg }}
        >
          {ball('size-[38%]')}
          <Bar w="62%" color={onDark} h={4} />
          <Bar w="40%" color={onDark} h={2} />
          <Bar w="26%" color={palette.accent} h={4} />
          {petals}
        </span>
      )
    }

    if (style === 'flor_cheia') {
      // Buquê enorme, sangrando para fora do quadro, e o texto colado na base.
      return (
        <span className="relative block aspect-[16/10] overflow-hidden" style={{ background: bg }}>
          <span
            className="absolute -right-[6%] -top-[10%] size-[88%] rounded-full"
            style={{ background: onDark, opacity: 0.88 }}
          />
          <span className="absolute bottom-2 left-2 flex w-[48%] flex-col gap-1">
            <Bar w="85%" color={onDark} h={5} />
            <Bar w="55%" color={onDark} h={2} />
          </span>
          {petals}
        </span>
      )
    }

    if (style === 'flor_editorial') {
      // O título gigante ATRÁS do buquê.
      return (
        <span className="relative block aspect-[16/10] overflow-hidden" style={{ background: bg }}>
          <span className="absolute inset-x-[6%] top-[14%] block h-[26%] rounded-sm" style={{ background: onDark, opacity: 0.42 }} />
          <span className="absolute left-1/2 top-[18%] size-[58%] -translate-x-1/2 rounded-full" style={{ background: onDark, opacity: 0.9 }} />
          <span className="absolute inset-x-0 bottom-1.5 flex flex-col items-center gap-1">
            <Bar w="36%" color={onDark} h={2} />
            <Bar w="18%" color={palette.accent} h={3} />
          </span>
          {petals}
        </span>
      )
    }

    // flor_slides: um buquê por vez, com preço e a fileira de progresso/setas.
    return (
      <span className="relative flex aspect-[16/10] flex-col overflow-hidden p-2" style={{ background: bg }}>
        <span className="flex flex-1 items-center gap-1.5">
          <span className="flex flex-1 flex-col gap-1">
            <Bar w="30%" color={palette.accent} h={2} />
            <Bar w="85%" color={onDark} h={5} />
            <Bar w="60%" color={onDark} h={2} />
            <Bar w="34%" color={palette.accent} h={4} />
          </span>
          <span className="flex flex-1 items-center justify-center">{ball('size-[70%]')}</span>
        </span>
        <span className="flex items-center justify-between">
          <span className="flex gap-1">
            <Bar w="14px" color={onDark} h={2} />
            <span className="block h-0.5 w-3 opacity-40" style={{ background: onDark }} />
            <span className="block h-0.5 w-3 opacity-40" style={{ background: onDark }} />
          </span>
          <span className="flex gap-1">
            <span className="size-2.5 rounded-full ring-1 ring-inset" style={{ boxShadow: `inset 0 0 0 1px ${onDark}` }} />
            <span className="size-2.5 rounded-full ring-1 ring-inset" style={{ boxShadow: `inset 0 0 0 1px ${onDark}` }} />
          </span>
        </span>
        {petals}
      </span>
    )
  }

  // moldura
  return (
    <span
      className="flex aspect-[16/10] items-center justify-center p-2"
      style={{ background: palette.primary }}
    >
      <span
        className="flex w-[70%] flex-col items-center gap-1 border p-2"
        style={{ borderColor: palette.accent }}
      >
        <Bar w="40%" color={palette.accent} h={2} />
        <Bar w="80%" color={onDark} h={4} />
        <Bar w="55%" color={onDark} h={2} />
      </span>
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
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <PickerGroup
      label={ta('pickers.heroStyle')}
      className="grid-cols-2 md:grid-cols-4"
    >
      {HERO_STYLES.map((style) => (
        <PickerOption
          key={style}
          selected={value === style}
          onSelect={() => onChange(style)}
          label={tt(`heroStyle.${style}`)}
          hint={tt(`heroStyleHint.${style}`)}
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
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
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
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <PickerGroup
      label={ta('pickers.gridDensity')}
      hint={ta('pickers.gridDensityHint')}
      className="grid-cols-3"
    >
      {PRODUCT_GRID_COLUMNS.map((columns) => (
        <PickerOption
          key={columns}
          selected={value === columns}
          onSelect={() => onChange(columns)}
          label={tt(`productGridColumn.${columns}`)}
          hint={tt(`productGridColumnHint.${columns}`)}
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
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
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

/** Wireframe da marca: quadrado = logo, barra = nome da loja. */
function HeaderBrandPreview({
  display,
  palette,
}: {
  display: NonNullable<StoreTheme['headerBrand']>
  palette: PickerPalette
}) {
  const showLogo = display !== 'name'
  const showName = display !== 'logo'
  return (
    <span
      className="flex aspect-[16/10] flex-col"
      style={{ background: palette.background }}
    >
      <span
        className="flex items-center gap-1.5 px-2 py-2"
        style={{ background: palette.primary, opacity: 0.92 }}
      >
        {showLogo && (
          <span
            className="size-3.5 rounded-[3px]"
            style={{ background: palette.accent }}
          />
        )}
        {showName && <Bar w="30%" color={palette.background} h={4} />}
        <span className="ml-auto flex gap-1">
          <Bar w="10px" color={palette.background} h={2} />
          <Bar w="10px" color={palette.background} h={2} />
        </span>
      </span>
    </span>
  )
}

export function HeaderStylePicker({
  logoPosition,
  headerStyle,
  brandDisplay,
  palette,
  onChangeLogoPosition,
  onChangeHeaderStyle,
  onChangeBrandDisplay,
}: {
  logoPosition: StoreTheme['headerLogoPosition']
  headerStyle: StoreTheme['headerStyle']
  brandDisplay: NonNullable<StoreTheme['headerBrand']>
  palette: PickerPalette
  onChangeLogoPosition: (position: StoreTheme['headerLogoPosition']) => void
  onChangeHeaderStyle: (style: StoreTheme['headerStyle']) => void
  onChangeBrandDisplay: (display: NonNullable<StoreTheme['headerBrand']>) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <div className="space-y-5">
      <PickerGroup
        label={ta('pickers.headerBrand')}
        hint={ta('pickers.headerBrandHint')}
        className="grid-cols-2 sm:max-w-xl sm:grid-cols-4"
      >
        {HEADER_BRAND_DISPLAYS.map((display) => (
          <PickerOption
            key={display}
            selected={brandDisplay === display}
            onSelect={() => onChangeBrandDisplay(display)}
            label={tt(`headerBrand.${display}`)}
            preview={<HeaderBrandPreview display={display} palette={palette} />}
          />
        ))}
      </PickerGroup>

      <PickerGroup label={ta('pickers.logoPosition')} className="grid-cols-2 sm:max-w-md">
        {HEADER_LOGO_POSITIONS.map((position) => (
          <PickerOption
            key={position}
            selected={logoPosition === position}
            onSelect={() => onChangeLogoPosition(position)}
            label={tt(`headerLogoPosition.${position}`)}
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
        label={ta('pickers.headerBackground')}
        hint={ta('pickers.headerBackgroundHint')}
        className="grid-cols-2 sm:max-w-md"
      >
        {HEADER_STYLES.map((style) => (
          <PickerOption
            key={style}
            selected={headerStyle === style}
            onSelect={() => onChangeHeaderStyle(style)}
            label={tt(`headerStyle.${style}`)}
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
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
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
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <PickerGroup
      label={ta('pickers.cardStyle')}
      className="grid-cols-2 lg:grid-cols-4"
    >
      {PRODUCT_CARD_STYLES.map((style) => (
        <PickerOption
          key={style}
          selected={value === style}
          onSelect={() => onChange(style)}
          label={tt(`productCardStyle.${style}`)}
          hint={tt(`productCardStyleHint.${style}`)}
          preview={<CardPreview style={style} palette={palette} />}
        />
      ))}
    </PickerGroup>
  )
}

export {
  CardHoverPicker,
  CollectionsLayoutPicker,
  ContentDensityPicker,
  ProductImageRatioPicker,
  StickyHeaderPicker,
  StoriesLayoutPicker,
} from './layout-content-pickers'
