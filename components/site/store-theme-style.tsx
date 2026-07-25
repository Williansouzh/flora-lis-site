import {
  CORNER_STYLE_RADIUS,
  FONT_PRESET_VARS,
  type StoreTheme,
} from '@/types/settings'
import { darken, isHexColor, lighten } from '@/lib/utils/color'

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

export function StoreThemeStyle({
  theme,
  accentOverride,
}: {
  theme?: StoreTheme
  /** Cor da campanha ativa — sobrepõe o accent do tema (emitida por último). */
  accentOverride?: string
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
      `--primary-foreground:${bg}`,
    )
  }

  // Accent da campanha por último: mesma especificidade, a última declaração
  // no `:root{}` vence — então sobrepõe o accent do tema enquanto a campanha
  // está no ar.
  if (hasOverride && accentOverride) vars.push(...accentVars(accentOverride))

  if (vars.length === 0) return null

  return <style>{`:root{${vars.join(';')}}`}</style>
}
