import { useState } from 'react'
import { adminFetch } from '@/lib/api/admin-fetch'
import {
  LAYOUT_DEFAULTS,
  mergeHomeSections,
  templateHomeSections,
  templateThemePatch,
  themeStyleOf,
  withLayoutDefaults,
  type AppSettings,
  type HomeSection,
  type SavedTheme,
  type StoreTheme,
  type ThemePreset,
  type ThemeStyle,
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
  ...LAYOUT_DEFAULTS,
}

/**
 * Estado da página Aparência: tema, seções da home e o salvamento via
 * PUT /api/admin/settings. A apresentação (campos, pickers, lista) fica nos
 * componentes de `appearance/`.
 */
export function useAppearance(initial: AppSettings) {
  const [theme, setTheme] = useState<StoreTheme>(() =>
    withLayoutDefaults({ ...DEFAULT_THEME, ...initial.theme }),
  )
  const [sections, setSections] = useState<HomeSection[]>(
    mergeHomeSections(initial.homeSections),
  )
  const [savedThemes, setSavedThemes] = useState<SavedTheme[]>(
    initial.savedThemes ?? [],
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  function patchTheme(patch: Partial<StoreTheme>) {
    setTheme((t) => ({ ...t, ...patch }))
    setSuccess(false)
  }

  /**
   * Aplica um estilo (preset ou tema salvo) sem tocar no conteúdo da loja.
   * Temas gravados antes das alavancas de layout trazem esses campos vazios —
   * `withLayoutDefaults` os resolve para o default, e não para `''`.
   */
  function applyStyle(style: ThemeStyle) {
    patchTheme(withLayoutDefaults(style))
  }

  /**
   * Aplica um TEMPLATE completo: estilo + textos da home + foto de hero
   * embutida + layout de seções. Preserva logo, favicon, redes e contato (a
   * identidade própria da loja). Não persiste sozinho — o lojista revê e clica
   * em "Salvar aparência".
   */
  function applyTemplate(id: ThemePreset) {
    setTheme((t) => ({ ...t, ...templateThemePatch(id) }))
    setSections(templateHomeSections(id))
    setSuccess(false)
  }

  /** Persiste a lista de temas salvos (imediato, não espera o "Salvar"). */
  async function persistSavedThemes(next: SavedTheme[]): Promise<boolean> {
    setError(null)
    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ savedThemes: next }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar o tema.')
      }
      setSavedThemes(next)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
      return false
    }
  }

  /** Salva o estilo ATUAL como um tema nomeado. */
  function saveCurrentTheme(name: string): Promise<boolean> {
    const entry: SavedTheme = {
      id:
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : String(Date.now()),
      name: name.trim().slice(0, 60),
      style: themeStyleOf(theme),
    }
    return persistSavedThemes([...savedThemes, entry])
  }

  function deleteTheme(id: string): Promise<boolean> {
    return persistSavedThemes(savedThemes.filter((t) => t.id !== id))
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
    savedThemes,
    applyStyle,
    applyTemplate,
    saveCurrentTheme,
    deleteTheme,
    saving,
    error,
    success,
    save,
  }
}
