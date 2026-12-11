import { useState } from 'react'
import { adminFetch } from '@/lib/api/admin-fetch'
import {
  brandTonePatch,
  brandToneOf,
  BRAND_TONE_DEFINITIONS,
  type BrandTone,
  type BrandTonePart,
} from '@/types/brand-tone'
import {
  mergeOrderFields,
  type OrderFieldConfig,
  type OrderFieldKey,
} from '@/types/order-fields'
import {
  MESSAGE_TEMPLATE_KEYS,
  type MessageTemplate,
  type MessageTemplateKey,
} from '@/types/message-templates'
import { LOADING_DEFAULTS } from '@/types/loading'
import {
  nicheHomeSections,
  nicheOrderFields,
  nicheThemePatch,
  type NicheThemeDefinition,
} from '@/lib/store-themes'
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

/** Tema de fábrica. Exportado para o painel oferecer "restaurar padrão". */
export const DEFAULT_THEME: StoreTheme = {
  primaryColor: '#5c1a2a',
  accentColor: '#b8956a',
  backgroundColor: '#f3ede4',
  logoUrl: '',
  headerBrand: 'auto',
  tagline: '',
  heroTitle: '',
  heroSubtitle: '',
  heroImage: '',
  heroEyebrow: '',
  heroCtaLabel: '',
  heroCtaHref: '',
  heroSecondaryCtaLabel: '',
  heroSecondaryCtaHref: '',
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
  collectionImages: [],
  storyImages: [],
  brandTone: '',
  loaderColorCustom: '',
  loaderText: '',
  skeletonColorCustom: '',
  ...LAYOUT_DEFAULTS,
  ...LOADING_DEFAULTS,
}

/**
 * Resultado de uma escrita. As telas avisam por toast, disparado no próprio
 * handler — por isso o hook devolve o erro em vez de guardá-lo em estado: um
 * `error` observado por efeito reapareceria a cada re-render.
 */
export interface SaveResult {
  ok: boolean
  error?: string
}

/** Retrato do que já está no servidor, para detectar alterações pendentes. */
function snapshotOf(
  theme: StoreTheme,
  sections: HomeSection[],
  fields: OrderFieldConfig[],
  templates: MessageTemplate[],
): string {
  return JSON.stringify({ theme, sections, fields, templates })
}

/**
 * Lista completa de templates, na ordem canônica. Guardar as quatro chaves
 * (mesmo em branco) mantém o snapshot estável: sem isso, digitar e apagar um
 * texto deixaria a tela "suja" para sempre, porque o array mudaria de tamanho.
 */
function mergeMessageTemplates(saved?: MessageTemplate[]): MessageTemplate[] {
  const byKey = new Map(saved?.map((template) => [template.key, template]))
  return MESSAGE_TEMPLATE_KEYS.map((key) => ({
    key,
    body: byKey.get(key)?.body ?? '',
  }))
}

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : 'Erro inesperado.'
}

/**
 * Estado da página Aparência: tema, seções da home e o salvamento via
 * PUT /api/admin/settings. A apresentação (campos, pickers, lista) fica nos
 * componentes de `appearance/`.
 */
export function useAppearance(initial: AppSettings) {
  const initialTheme = withLayoutDefaults({ ...DEFAULT_THEME, ...initial.theme })
  const initialSections = mergeHomeSections(initial.homeSections)
  const initialFields = mergeOrderFields(initial.orderFields)
  const initialTemplates = mergeMessageTemplates(initial.messageTemplates)

  const [theme, setTheme] = useState<StoreTheme>(initialTheme)
  const [sections, setSections] = useState<HomeSection[]>(initialSections)
  const [orderFields, setOrderFields] = useState<OrderFieldConfig[]>(initialFields)
  const [messageTemplates, setMessageTemplates] =
    useState<MessageTemplate[]>(initialTemplates)
  const [savedThemes, setSavedThemes] = useState<SavedTheme[]>(
    initial.savedThemes ?? [],
  )
  const [saving, setSaving] = useState(false)
  /*
   * Estado persistido, como string. Comparar contra ele no render dá o "há
   * alterações não salvas" sem efeito e sem duplicar o estado do formulário —
   * o `mergeHomeSections`/`withLayoutDefaults` da carga entram nos dois lados,
   * então abrir a tela nunca aparece como alteração pendente.
   */
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    snapshotOf(initialTheme, initialSections, initialFields, initialTemplates),
  )

  const dirty =
    snapshotOf(theme, sections, orderFields, messageTemplates) !== savedSnapshot

  function patchTheme(patch: Partial<StoreTheme>) {
    setTheme((t) => ({ ...t, ...patch }))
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
  }

  /**
   * Aplica um TOM DA MARCA, restrito às partes que o lojista aceitou. Não
   * mexe nos campos extras nem nos textos de comunicação: o tom SUGERE campos
   * (`activateSuggestedFields`) e serve de fallback para os textos, mas ligar
   * um campo muda o formulário do cliente final — precisa de um clique
   * próprio.
   */
  function applyBrandTone(tone: BrandTone, parts: readonly BrandTonePart[]) {
    setTheme((t) => ({ ...t, ...brandTonePatch(tone, parts) }))
  }

  /** Liga os campos que o tom sugere, preservando o que já estava ligado. */
  function activateSuggestedFields(tone: BrandTone) {
    const suggested = new Set<OrderFieldKey>(
      BRAND_TONE_DEFINITIONS[tone].suggestedFields,
    )
    setOrderFields((fields) =>
      fields.map((field) =>
        suggested.has(field.key) ? { ...field, enabled: true } : field,
      ),
    )
  }

  /** Aplica um tema por nicho: estilo + tom + textos + seções + campos. */
  function applyNicheTheme(niche: NicheThemeDefinition) {
    setTheme((t) => ({ ...t, ...nicheThemePatch(niche) }))
    setSections(nicheHomeSections(niche))
    setOrderFields(nicheOrderFields(niche))
  }

  function toggleOrderField(key: OrderFieldKey) {
    setOrderFields((fields) =>
      fields.map((field) =>
        field.key === key
          ? {
              ...field,
              enabled: !field.enabled,
              // Desligar o campo desliga a obrigatoriedade junto: um grupo
              // invisível marcado como obrigatório voltaria a travar o
              // checkout na próxima vez que alguém o reativasse.
              required: field.enabled ? false : field.required,
            }
          : field,
      ),
    )
  }

  function toggleOrderFieldRequired(key: OrderFieldKey) {
    setOrderFields((fields) =>
      fields.map((field) =>
        field.key === key && field.enabled
          ? { ...field, required: !field.required }
          : field,
      ),
    )
  }

  function setMessageTemplate(key: MessageTemplateKey, body: string) {
    setMessageTemplates((templates) =>
      templates.map((template) =>
        template.key === key ? { ...template, body } : template,
      ),
    )
  }

  /** Persiste a lista de temas salvos (imediato, não espera o "Salvar"). */
  async function persistSavedThemes(next: SavedTheme[]): Promise<SaveResult> {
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
      return { ok: true }
    } catch (e) {
      return { ok: false, error: messageOf(e) }
    }
  }

  /** Salva o estilo ATUAL como um tema nomeado. */
  function saveCurrentTheme(name: string): Promise<SaveResult> {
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

  function deleteTheme(id: string): Promise<SaveResult> {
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
  }

  /** Move uma seção para uma posição específica (arrastar-e-soltar). */
  function reorderSection(from: number, to: number) {
    setSections((list) => {
      if (from === to) return list
      if (from < 0 || to < 0 || from >= list.length || to >= list.length) return list
      const next = [...list]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }

  function toggleSection(index: number) {
    setSections((list) =>
      list.map((s, i) => (i === index ? { ...s, enabled: !s.enabled } : s)),
    )
  }

  async function save(): Promise<SaveResult> {
    const colors = [theme.primaryColor, theme.accentColor, theme.backgroundColor]
    if (colors.some((c) => !/^#[0-9a-fA-F]{6}$/.test(c))) {
      return { ok: false, error: 'Cores devem estar no formato #rrggbb.' }
    }

    setSaving(true)
    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme,
          homeSections: sections,
          orderFields,
          messageTemplates,
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar a aparência.')
      }
      // O que acabou de subir passa a ser a referência do "tudo salvo".
      setSavedSnapshot(snapshotOf(theme, sections, orderFields, messageTemplates))
      return { ok: true }
    } catch (e) {
      return { ok: false, error: messageOf(e) }
    } finally {
      setSaving(false)
    }
  }

  return {
    theme,
    /** Tom válido guardado no tema (ou `undefined` — loja sem tom). */
    brandTone: brandToneOf(theme),
    patchTheme,
    sections,
    moveSection,
    reorderSection,
    toggleSection,
    savedThemes,
    applyStyle,
    applyTemplate,
    applyBrandTone,
    applyNicheTheme,
    activateSuggestedFields,
    orderFields,
    toggleOrderField,
    toggleOrderFieldRequired,
    messageTemplates,
    setMessageTemplate,
    saveCurrentTheme,
    deleteTheme,
    saving,
    dirty,
    save,
  }
}
