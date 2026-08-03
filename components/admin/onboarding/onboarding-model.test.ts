import { describe, expect, it } from 'vitest'
import { THEME_PRESET_DEFINITIONS } from '@/types/settings'
import {
  initialPresetFor,
  onboardingSettingsPayload,
  themeFromPreset,
} from './onboarding-model'

describe('onboarding model', () => {
  it('selects the editorial default and maps a saved personality', () => {
    expect(initialPresetFor()).toBe('editorial')
    expect(initialPresetFor({ personality: 'natural', occasions: [] })).toBe('botanico')
  })

  it('applies preset content while preserving only the store logo', () => {
    const theme = themeFromPreset('moderno', {
      logoUrl: '/logo.png',
      heroTitle: 'Título antigo',
      footerAddress: 'Endereço antigo',
    })

    expect(theme.logoUrl).toBe('/logo.png')
    expect(theme.heroTitle).toBe(THEME_PRESET_DEFINITIONS.moderno.seed.heroTitle)
    expect(theme.footerAddress).toBeUndefined()
  })

  it('builds settings with normalized contact and region', () => {
    const payload = onboardingSettingsPayload(
      { personality: 'romantica', occasions: ['presentes'], region: '  Fortaleza  ' },
      { primaryColor: '#123456' },
      ' 85999999999 ',
    )

    expect(payload.theme).toMatchObject({ primaryColor: '#123456', footerAddress: 'Fortaleza' })
    expect(payload.whatsappNumber).toBe('85999999999')
    expect(payload.homeSections.length).toBeGreaterThan(0)
  })

  it('omits optional contact fields when blank', () => {
    const payload = onboardingSettingsPayload(
      { occasions: [], region: '   ' },
      { primaryColor: '#123456' },
      ' ',
    )

    expect(payload.theme).toEqual({ primaryColor: '#123456' })
    expect(payload).not.toHaveProperty('whatsappNumber')
  })
})
