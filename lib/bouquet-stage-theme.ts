import type { CustomOrderColorPalette } from '@/types/custom-order'
import { deriveFlowerTheme, type FlowerTheme } from '@/lib/flower-theme'

/**
 * Cor-base do palco do "montar buquê" para cada paleta que o cliente escolhe.
 * O palco veste a cor (mesma derivação do hero "em flor"), então escolher
 * "vermelhas" acende a cena num vinho profundo e "brancas" numa luz de marfim.
 */
export const STAGE_ACCENTS: Record<CustomOrderColorPalette, string> = {
  brancas: '#d8cdb8',
  rosa_pastel: '#f0c2d0',
  vermelhas_vibrantes: '#8a1534',
  tons_outono: '#b85a1a',
  mix_colorido: '#5d4391',
}

/** Antes de qualquer escolha o palco já é bonito: vinho da marca, nunca vazio. */
export const STAGE_DEFAULT_ACCENT = '#7a1f3d'

export function stageAccentFor(
  palettes: readonly CustomOrderColorPalette[] | undefined,
): string {
  const last = palettes?.[palettes.length - 1]
  return (last && STAGE_ACCENTS[last]) || STAGE_DEFAULT_ACCENT
}

export function stageThemeFor(
  palettes: readonly CustomOrderColorPalette[] | undefined,
): FlowerTheme {
  return deriveFlowerTheme(stageAccentFor(palettes))
}
