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
export function StoreThemeStyle({ theme }: { theme?: StoreTheme }) {
  if (!theme) return null

  const vars: string[] = []

  if (isHexColor(theme.primaryColor)) {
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

  if (isHexColor(theme.accentColor)) {
    const accent = theme.accentColor
    vars.push(
      `--dourado:${accent}`,
      `--dourado-claro:${lighten(accent, 0.6)}`,
      `--accent:${accent}`,
      `--ring:${accent}`,
    )
  }

  // Tipografia: o par escolhido troca as fontes ativas do design system.
  if (theme.fontPreset && theme.fontPreset !== 'romantico') {
    const pair = FONT_PRESET_VARS[theme.fontPreset]
    if (pair) {
      vars.push(
        `--font-heading-active:${pair.heading}, Georgia, serif`,
        `--font-sans-active:${pair.body}, system-ui, sans-serif`,
      )
    }
  }

  // Cantos: um único token controla botões, cards e inputs.
  if (theme.cornerStyle && theme.cornerStyle !== 'romantico') {
    const radius = CORNER_STYLE_RADIUS[theme.cornerStyle]
    if (radius) vars.push(`--radius:${radius}`)
  }

  if (isHexColor(theme.backgroundColor)) {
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

  if (vars.length === 0) return null

  return <style>{`:root{${vars.join(';')}}`}</style>
}
