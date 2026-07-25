import { useState } from 'react'
import { adminFetch } from '@/lib/api/admin-fetch'
import {
  mergeHomeSections,
  type AppSettings,
  type HomeSection,
  type StoreTheme,
} from '@/types/settings'

const DEFAULT_THEME: StoreTheme = {
  primaryColor: '#5c1a2a',
  accentColor: '#b8956a',
  backgroundColor: '#f3ede4',
  logoUrl: '',
  tagline: '',
  heroTitle: '',
  heroSubtitle: '',
  heroImage: '',
  instagramUrl: '',
  facebookUrl: '',
  fontPreset: 'romantico',
  cornerStyle: 'reto',
  heroStyle: 'imersivo',
  announcementText: '',
  faviconUrl: '',
  footerHours: '',
  footerAddress: '',
  announcementBg: '',
  manifestoText: '',
  ctaTitle: '',
  ctaSubtitle: '',
}

/**
 * Estado da página Aparência: tema, seções da home e o salvamento via
 * PUT /api/admin/settings. A apresentação (campos, pickers, lista) fica nos
 * componentes de `appearance/`.
 */
export function useAppearance(initial: AppSettings) {
  const [theme, setTheme] = useState<StoreTheme>({
    ...DEFAULT_THEME,
    ...initial.theme,
  })
  const [sections, setSections] = useState<HomeSection[]>(
    mergeHomeSections(initial.homeSections),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  function patchTheme(patch: Partial<StoreTheme>) {
    setTheme((t) => ({ ...t, ...patch }))
    setSuccess(false)
  }

  function moveSection(index: number, delta: -1 | 1) {
    setSections((list) => {
      const target = index + delta
      if (target < 0 || target >= list.length) return list
      const next = [...list]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
    setSuccess(false)
  }

  function toggleSection(index: number) {
    setSections((list) =>
      list.map((s, i) => (i === index ? { ...s, enabled: !s.enabled } : s)),
    )
    setSuccess(false)
  }

  async function save() {
    const colors = [theme.primaryColor, theme.accentColor, theme.backgroundColor]
    if (colors.some((c) => !/^#[0-9a-fA-F]{6}$/.test(c))) {
      setError('Cores devem estar no formato #rrggbb.')
      return
    }

    setSaving(true)
    setError(null)
    setSuccess(false)
    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme, homeSections: sections }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar a aparência.')
      }
      setSuccess(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setSaving(false)
    }
  }

  return {
    theme,
    patchTheme,
    sections,
    moveSection,
    toggleSection,
    saving,
    error,
    success,
    save,
  }
}
