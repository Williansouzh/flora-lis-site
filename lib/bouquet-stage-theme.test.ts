import { describe, expect, it } from 'vitest'
import { CUSTOM_ORDER_COLOR_PALETTES } from '@/types/custom-order'
import { contrastRatio, MIN_TEXT_CONTRAST } from '@/lib/flower-theme'
import {
  STAGE_ACCENTS,
  STAGE_DEFAULT_ACCENT,
  stageAccentFor,
  stageThemeFor,
} from './bouquet-stage-theme'

describe('bouquet-stage-theme', () => {
  it('has an accent for every palette the form offers', () => {
    for (const p of CUSTOM_ORDER_COLOR_PALETTES) {
      expect(STAGE_ACCENTS[p]).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })

  it('falls back to the brand accent before any choice', () => {
    expect(stageAccentFor([])).toBe(STAGE_DEFAULT_ACCENT)
    expect(stageAccentFor(undefined)).toBe(STAGE_DEFAULT_ACCENT)
  })

  it('follows the most recently chosen palette', () => {
    expect(stageAccentFor(['brancas', 'tons_outono'])).toBe(
      STAGE_ACCENTS.tons_outono,
    )
  })

  it('keeps the hint text readable on every palette', () => {
    for (const p of CUSTOM_ORDER_COLOR_PALETTES) {
      const t = stageThemeFor([p])
      expect(contrastRatio(t.ink, t.bg3)).toBeGreaterThanOrEqual(
        MIN_TEXT_CONTRAST,
      )
      expect(contrastRatio(t.ink, t.bg2)).toBeGreaterThanOrEqual(
        MIN_TEXT_CONTRAST,
      )
    }
  })
})
