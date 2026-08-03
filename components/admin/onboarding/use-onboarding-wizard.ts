import { useState } from 'react'
import { adminFetch } from '@/lib/api/admin-fetch'
import {
  PERSONALITY_TO_PRESET,
  type StoreGoal,
  type StoreOccasion,
  type StorePersonality,
  type StoreProfile,
  type StoreTheme,
  type ThemePreset,
} from '@/types/settings'
import {
  initialPresetFor,
  onboardingSettingsPayload,
  themeFromPreset,
} from './onboarding-model'

interface UseOnboardingWizardOptions {
  initialProfile?: StoreProfile
  navigate?: (path: string) => void
}

async function responseError(response: Response, fallback: string) {
  const body = await response.json().catch(() => ({})) as { error?: string }
  return body.error ?? fallback
}

export function useOnboardingWizard({ initialProfile, navigate }: UseOnboardingWizardOptions) {
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [generatingCopy, setGeneratingCopy] = useState(false)
  const [personality, setPersonality] = useState<StorePersonality | null>(
    initialProfile?.personality ?? null,
  )
  const [occasions, setOccasions] = useState<Set<StoreOccasion>>(
    new Set(initialProfile?.occasions ?? []),
  )
  const [goal, setGoal] = useState<StoreGoal | null>(initialProfile?.goal ?? null)
  const [region, setRegion] = useState(initialProfile?.region ?? '')
  const [whatsapp, setWhatsapp] = useState('')
  const initialPreset = initialPresetFor(initialProfile)
  const [preset, setPreset] = useState<ThemePreset>(initialPreset)
  const [theme, setTheme] = useState<Partial<StoreTheme>>(
    themeFromPreset(initialPreset, {}),
  )

  const redirect = navigate ?? ((path: string) => window.location.assign(path))

  function patchTheme(patch: Partial<StoreTheme>) {
    setTheme((current) => ({ ...current, ...patch }))
  }

  function choosePersonality(value: StorePersonality) {
    setPersonality(value)
    const suggested = PERSONALITY_TO_PRESET[value]
    setPreset(suggested)
    setTheme((current) => themeFromPreset(suggested, current))
  }

  function choosePreset(value: ThemePreset) {
    setPreset(value)
    setTheme((current) => themeFromPreset(value, current))
  }

  function toggleOccasion(value: StoreOccasion) {
    setOccasions((current) => {
      const next = new Set(current)
      if (next.has(value)) next.delete(value)
      else next.add(value)
      return next
    })
  }

  function profile(): StoreProfile {
    return {
      personality: personality ?? undefined,
      occasions: [...occasions],
      goal: goal ?? undefined,
      region: region.trim(),
    }
  }

  async function generateCopy() {
    setGeneratingCopy(true)
    setError(null)
    try {
      const response = await adminFetch('/api/admin/onboarding/copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile()),
      })
      const data = await response.json().catch(() => ({})) as Partial<StoreTheme> & { error?: string }
      if (!response.ok) throw new Error(data.error ?? 'Não foi possível gerar os textos.')
      patchTheme({
        heroTitle: data.heroTitle ?? theme.heroTitle,
        heroSubtitle: data.heroSubtitle ?? theme.heroSubtitle,
        tagline: data.tagline ?? theme.tagline,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Erro inesperado.')
    } finally {
      setGeneratingCopy(false)
    }
  }

  async function finish() {
    setSaving(true)
    setError(null)
    const currentProfile = profile()
    try {
      const settings = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(onboardingSettingsPayload(currentProfile, theme, whatsapp)),
      })
      if (!settings.ok) {
        throw new Error(await responseError(settings, 'Não foi possível salvar a aparência.'))
      }
      const tenant = await adminFetch('/api/admin/tenant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: currentProfile, onboardingCompleted: true }),
      })
      if (!tenant.ok) {
        throw new Error(await responseError(tenant, 'Não foi possível concluir a configuração.'))
      }
      redirect('/admin/dashboard')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Erro inesperado.')
      setSaving(false)
    }
  }

  async function skip() {
    setSaving(true)
    setError(null)
    try {
      const response = await adminFetch('/api/admin/tenant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onboardingCompleted: true }),
      })
      if (!response.ok) throw new Error('Não foi possível pular agora.')
      redirect('/admin/dashboard')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Erro inesperado.')
      setSaving(false)
    }
  }

  return {
    step, setStep, saving, error, generatingCopy,
    personality, occasions, goal, setGoal, region, setRegion,
    whatsapp, setWhatsapp, preset, theme,
    choosePersonality, choosePreset, toggleOccasion, patchTheme,
    generateCopy, finish, skip,
  }
}

export type OnboardingWizardState = ReturnType<typeof useOnboardingWizard>
