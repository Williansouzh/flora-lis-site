import {
  CORNER_STYLE_RADIUS,
  FONT_PRESET_VARS,
  HERO_OVERLAY_OPACITY,
  layoutValue,
  type StoreTheme,
} from '@/types/settings'
import { darken, isHexColor, isLight, lighten } from '@/lib/utils/color'
import { LOADER_SPEED_DURATION, loadingValue } from '@/types/loading'

/**
 * Injeta a identidade visual da loja como CSS variables sobre o design system.
 * A loja configura 3 cores; as variações (hover, fundos, bordas) são derivadas
 * para manter a harmonia. Sem tema (ou com os defaults), nada é sobrescrito e
 * vale a paleta original do globals.css.
 */
/** Emite as CSS vars do accent (dourado) a partir de uma cor hex. */
function accentVars(accent: string): string[] {
  return [
    `--dourado:${accent}`,
    `--dourado-claro:${lighten(accent, 0.6)}`,
    `--accent:${accent}`,
    `--ring:${accent}`,
  ]
}

/**
 * Vars de carregamento: cor do loader, ritmo e as duas cores do skeleton.
 *
 * A cor do skeleton é DERIVADA (e não escolhida solta) porque ela precisa
 * sumir no fundo da loja: um cinza genérico no meio de uma vitrine pergaminho
 * lê como erro de carregamento. O brilho que passa por cima é branco
 * translúcido sobre fundo claro e preto translúcido sobre fundo escuro —
 * senão o shimmer desaparece justamente nas lojas de paleta escura.
 */
function loaderVars(theme: StoreTheme): string[] {
  const vars: string[] = [`--loader-duration:${LOADER_SPEED_DURATION[loadingValue(theme, 'loaderSpeed')]}`]

  const source = loadingValue(theme, 'loaderColor')
  const custom = theme.loaderColorCustom
  const color =
    source === 'custom' && isHexColor(custom)
      ? custom
      : source === 'accent' && isHexColor(theme.accentColor)
        ? theme.accentColor
        : isHexColor(theme.primaryColor)
          ? theme.primaryColor
          : ''
  if (color) vars.push(`--loader-color:${color}`)

  const background = isHexColor(theme.backgroundColor) ? theme.backgroundColor : '#f3ede4'
  const tint = loadingValue(theme, 'skeletonTint')
  const base =
    tint === 'custom' && isHexColor(theme.skeletonColorCustom)
      ? theme.skeletonColorCustom
      : tint === 'primary' && isHexColor(theme.primaryColor)
        ? lighten(theme.primaryColor, 0.86)
        : darken(background, 0.06)
  vars.push(`--skeleton-base:${base}`)
  vars.push(
    `--skeleton-sheen:${isLight(base) ? 'rgb(255 255 255 / 0.55)' : 'rgb(255 255 255 / 0.14)'}`,
  )

  return vars
}

export function StoreThemeStyle({
  theme,
  accentOverride,
  nonce,
}: {
  theme?: StoreTheme
  /** Cor da campanha ativa — sobrepõe o accent do tema (emitida por último). */
  accentOverride?: string
  /** Nonce CSP emitido pelo proxy para permitir este style inline. */
  nonce?: string
}) {
  const hasOverride = isHexColor(accentOverride ?? '')
  if (!theme && !hasOverride) return null

  const vars: string[] = []

  if (theme && isHexColor(theme.primaryColor)) {
    const primary = theme.primaryColor
    vars.push(
      `--vinho:${primary}`,
      `--vinho-escuro:${darken(primary, 0.25)}`,
      `--primary:${primary}`,
      `--secondary-foreground:${primary}`,
      `--rosa:${lighten(primary, 0.55)}`,
      `--rosa-suave:${lighten(primary, 0.85)}`,
      // Superfícies editoriais também pertencem à identidade da loja. Sem
      // estes tokens, hero secundário, processo, CTA e rodapé permaneciam no
      // preto/musgo padrão e faziam todas as vitrines parecerem iguais.
      `--tinta:${darken(primary, 0.78)}`,
      `--tinta-suave:${darken(primary, 0.64)}`,
      `--musgo:${darken(primary, 0.38)}`,
      `--pedra:${lighten(primary, 0.28)}`,
      `--pedra-clara:${lighten(primary, 0.58)}`,
    )
  }

  if (theme && isHexColor(theme.accentColor)) {
    vars.push(...accentVars(theme.accentColor))
  }

  /*
   * Tipografia e cantos são emitidos para QUALQUER valor escolhido — inclusive
   * o primeiro da lista. Antes o primeiro valor era tratado como "não
   * sobrescrever", o que fazia a loja que escolhia "Arredondado" de propósito
   * herdar silenciosamente o default da plataforma quando esse default mudava.
   */
  if (theme && theme.fontPreset) {
    const pair = FONT_PRESET_VARS[theme.fontPreset]
    if (pair) {
      vars.push(
        `--font-heading-active:${pair.heading}, Georgia, serif`,
        `--font-sans-active:${pair.body}, system-ui, sans-serif`,
        `--font-heading-weight:${pair.headingWeight}`,
      )
    }
  }

  /*
   * Par de fontes exclusivo do BANNER. `herdar` (o default) não emite nada — o
   * hero então cai nas variáveis do site, que é o comportamento de sempre.
   * Emitir aqui, e não no componente, mantém o Hero como server component sem
   * precisar conhecer o mapa de fontes.
   */
  // Anotação explícita: `layoutValue` devolve o tipo LITERAL do default
  // ('herdar'), o que faria o `!== 'herdar'` abaixo estreitar para `never`.
  const heroFont: StoreTheme['heroFontPreset'] | undefined = theme
    ? layoutValue(theme, 'heroFontPreset')
    : undefined
  if (heroFont && heroFont !== 'herdar') {
    const pair = FONT_PRESET_VARS[heroFont]
    if (pair) {
      vars.push(
        `--font-hero-heading:${pair.heading}, Georgia, serif`,
        `--font-hero-body:${pair.body}, system-ui, sans-serif`,
        `--font-hero-weight:${pair.headingWeight}`,
      )
    }
  }

  // Véu do banner: a opacidade da FOTO sob o texto (menor = mais escuro).
  if (theme) {
    vars.push(
      `--hero-photo-opacity:${HERO_OVERLAY_OPACITY[layoutValue(theme, 'heroOverlay')]}`,
    )
  }

  // Cantos: um único token controla botões, cards e inputs.
  if (theme && theme.cornerStyle) {
    const radius = CORNER_STYLE_RADIUS[theme.cornerStyle]
    if (radius) vars.push(`--radius:${radius}`)
  }

  if (theme && isHexColor(theme.backgroundColor)) {
    const bg = theme.backgroundColor
    vars.push(
      `--creme:${bg}`,
      `--creme-escuro:${darken(bg, 0.05)}`,
      `--background:${bg}`,
      `--secondary:${darken(bg, 0.05)}`,
      `--muted:${darken(bg, 0.05)}`,
      `--border:${darken(bg, 0.12)}`,
      `--input:${darken(bg, 0.12)}`,
      `--texto:${isLight(bg) ? darken(bg, 0.86) : lighten(bg, 0.86)}`,
      `--texto-suave:${isLight(bg) ? darken(bg, 0.55) : lighten(bg, 0.55)}`,
      `--foreground:${isLight(bg) ? darken(bg, 0.86) : lighten(bg, 0.86)}`,
      `--card:${lighten(bg, 0.03)}`,
      `--card-foreground:${isLight(bg) ? darken(bg, 0.86) : lighten(bg, 0.86)}`,
      `--popover:${lighten(bg, 0.03)}`,
      `--popover-foreground:${isLight(bg) ? darken(bg, 0.86) : lighten(bg, 0.86)}`,
      `--primary-foreground:${bg}`,
    )
  }

  if (theme) vars.push(...loaderVars(theme))

  // Accent da campanha por último: mesma especificidade, a última declaração
  // no `:root{}` vence — então sobrepõe o accent do tema enquanto a campanha
  // está no ar.
  if (hasOverride && accentOverride) vars.push(...accentVars(accentOverride))

  if (vars.length === 0) return null

  return (
    <style nonce={nonce} suppressHydrationWarning>
      {`:root{${vars.join(';')}}`}
    </style>
  )
}
