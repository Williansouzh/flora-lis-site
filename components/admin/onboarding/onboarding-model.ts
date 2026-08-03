import {
  PERSONALITY_TO_PRESET,
  THEME_PRESET_DEFINITIONS,
  homeSectionsForProfile,
  type StoreProfile,
  type StoreTheme,
  type ThemePreset,
} from '@/types/settings'

export const ONBOARDING_STEPS = [
  { phase: 'Descoberta', title: 'A personalidade da sua loja' },
  { phase: 'Descoberta', title: 'O que você mais vende' },
  { phase: 'Descoberta', title: 'Seu objetivo principal' },
  { phase: 'Descoberta', title: 'Onde e como você atende' },
  { phase: 'Personalização', title: 'Escolha o visual' },
  { phase: 'Personalização', title: 'Ajuste os detalhes' },
] as const

export const LAST_ONBOARDING_STEP = ONBOARDING_STEPS.length - 1

export function initialPresetFor(profile?: StoreProfile): ThemePreset {
  return profile?.personality ? PERSONALITY_TO_PRESET[profile.personality] : 'editorial'
}

export function themeFromPreset(
  preset: ThemePreset,
  keep: Partial<StoreTheme>,
): Partial<StoreTheme> {
  const definition = THEME_PRESET_DEFINITIONS[preset]
  return {
    ...definition.bundle,
    heroTitle: definition.seed.heroTitle,
    heroSubtitle: definition.seed.heroSubtitle,
    tagline: definition.seed.tagline,
    logoUrl: keep.logoUrl ?? '',
  }
}

export function onboardingSettingsPayload(
  profile: StoreProfile,
  theme: Partial<StoreTheme>,
  whatsapp: string,
) {
  const region = profile.region?.trim() ?? ''
  const number = whatsapp.trim()
  return {
    theme: region ? { ...theme, footerAddress: region } : theme,
    homeSections: homeSectionsForProfile(profile),
    ...(number ? { whatsappNumber: number } : {}),
  }
}
