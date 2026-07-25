'use client'

import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  LoaderCircle,
  Sparkles,
  Wand2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { adminFetch } from '@/lib/api/admin-fetch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ImageUploadField } from '@/components/admin/image-upload-field'
import { ColorField } from '@/components/admin/appearance/color-field'
import {
  FONT_PRESET_VARS,
  PERSONALITY_TO_PRESET,
  STORE_GOALS,
  STORE_GOAL_LABELS,
  STORE_OCCASIONS,
  STORE_OCCASION_LABELS,
  STORE_PERSONALITIES,
  STORE_PERSONALITY_LABELS,
  THEME_PRESET_DEFINITIONS,
  THEME_PRESETS,
  homeSectionsForProfile,
  type StoreGoal,
  type StoreOccasion,
  type StorePersonality,
  type StoreProfile,
  type StoreTheme,
  type ThemePreset,
} from '@/types/settings'

/** Passos do wizard, agrupados nas duas fases (descoberta → personalização). */
const STEPS = [
  { phase: 'Descoberta', title: 'A personalidade da sua loja' },
  { phase: 'Descoberta', title: 'O que você mais vende' },
  { phase: 'Descoberta', title: 'Seu objetivo principal' },
  { phase: 'Descoberta', title: 'Onde e como você atende' },
  { phase: 'Personalização', title: 'Escolha o visual' },
  { phase: 'Personalização', title: 'Ajuste os detalhes' },
] as const

const LAST_STEP = STEPS.length - 1

/** Descrição curta de cada personalidade (mostrada no card). */
const PERSONALITY_HINTS: Record<StorePersonality, string> = {
  romantica: 'Delicada e afetuosa, para casamentos e presentes.',
  sofisticada: 'Elegante e atemporal, como uma revista.',
  natural: 'Orgânica e serena, com plantas e verdes.',
  moderna: 'Clean e urbana, com contraste forte.',
  vibrante: 'Jovem e festiva, com cores quentes.',
}

const OCCASION_HINTS: Record<StoreOccasion, string> = {
  diaADia: 'Arranjos e buquês para presentear no dia a dia.',
  casamentos: 'Decoração e flores para festas e cerimônias.',
  presentes: 'Datas comemorativas: Dia das Mães, Namorados…',
  corporativo: 'Empresas, recorrência e assinaturas.',
}

const GOAL_HINTS: Record<StoreGoal, string> = {
  venderEntregar: 'Receber pedidos e pagamentos pelo site.',
  vitrineWhatsapp: 'Mostrar o catálogo e combinar no WhatsApp.',
  agendaEventos: 'Divulgar workshops e eventos da loja.',
}

/** Deriva o tema (cores/fonte/cantos/hero + textos) de um preset. */
function themeFromPreset(preset: ThemePreset, keep: Partial<StoreTheme>): Partial<StoreTheme> {
  const def = THEME_PRESET_DEFINITIONS[preset]
  return {
    ...def.bundle,
    heroTitle: def.seed.heroTitle,
    heroSubtitle: def.seed.heroSubtitle,
    tagline: def.seed.tagline,
    // Preserva o que é da loja, não do preset.
    logoUrl: keep.logoUrl ?? '',
  }
}

interface OnboardingWizardProps {
  storeName: string
  /** Perfil já salvo (reexecução) — normalmente vazio no 1º acesso. */
  initialProfile?: StoreProfile
  /** A plataforma pode gerar os textos do banner por IA. */
  aiCopyEnabled?: boolean
}

/**
 * Wizard de primeiro acesso. Duas fases: descoberta (entende a loja) e
 * personalização (aplica um preset visual distinto + ajustes). Ao concluir,
 * grava tema + seções + contato e marca `onboardingCompleted`, de modo que
 * cada loja nasça com uma cara própria em vez do default único.
 */
export function OnboardingWizard({
  storeName,
  initialProfile,
  aiCopyEnabled,
}: OnboardingWizardProps) {
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [generatingCopy, setGeneratingCopy] = useState(false)

  // Descoberta.
  const [personality, setPersonality] = useState<StorePersonality | null>(
    initialProfile?.personality ?? null,
  )
  const [occasions, setOccasions] = useState<Set<StoreOccasion>>(
    new Set(initialProfile?.occasions ?? []),
  )
  const [goal, setGoal] = useState<StoreGoal | null>(initialProfile?.goal ?? null)
  const [region, setRegion] = useState(initialProfile?.region ?? '')
  const [whatsapp, setWhatsapp] = useState('')

  // Personalização — se a personalidade veio do cadastro, já abre no preset dela.
  const initialPreset = initialProfile?.personality
    ? PERSONALITY_TO_PRESET[initialProfile.personality]
    : 'editorial'
  const [preset, setPreset] = useState<ThemePreset>(initialPreset)
  const [theme, setTheme] = useState<Partial<StoreTheme>>(
    themeFromPreset(initialPreset, {}),
  )

  function choosePersonality(p: StorePersonality) {
    setPersonality(p)
    // A personalidade pré-seleciona o preset e carrega seu tema (a loja ainda
    // pode trocar na fase de personalização).
    const suggested = PERSONALITY_TO_PRESET[p]
    setPreset(suggested)
    setTheme((t) => themeFromPreset(suggested, t))
  }

  function choosePreset(p: ThemePreset) {
    setPreset(p)
    setTheme((t) => themeFromPreset(p, t))
  }

  function toggleOccasion(o: StoreOccasion) {
    setOccasions((prev) => {
      const next = new Set(prev)
      if (next.has(o)) next.delete(o)
      else next.add(o)
      return next
    })
  }

  function patchTheme(patch: Partial<StoreTheme>) {
    setTheme((t) => ({ ...t, ...patch }))
  }

  async function generateCopy() {
    setGeneratingCopy(true)
    setError(null)
    try {
      const res = await adminFetch('/api/admin/onboarding/copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personality: personality ?? undefined,
          occasions: [...occasions],
          goal: goal ?? undefined,
          region: region.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error ?? 'Não foi possível gerar os textos.')
      }
      patchTheme({
        heroTitle: data.heroTitle ?? theme.heroTitle,
        heroSubtitle: data.heroSubtitle ?? theme.heroSubtitle,
        tagline: data.tagline ?? theme.tagline,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setGeneratingCopy(false)
    }
  }

  const canAdvance = step !== 0 || personality !== null

  async function finish() {
    setSaving(true)
    setError(null)
    const profile: StoreProfile = {
      personality: personality ?? undefined,
      occasions: [...occasions],
      goal: goal ?? undefined,
      region: region.trim(),
    }
    try {
      // 1) Aparência: tema do preset + ajustes, seções derivadas do perfil e
      //    o WhatsApp de contato.
      const settingsRes = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // A região informada vira o endereço do rodapé (é o que o passo de
          // atendimento promete ao lojista).
          theme: region.trim() ? { ...theme, footerAddress: region.trim() } : theme,
          homeSections: homeSectionsForProfile(profile),
          ...(whatsapp.trim() ? { whatsappNumber: whatsapp.trim() } : {}),
        }),
      })
      if (!settingsRes.ok) {
        const body = await settingsRes.json().catch(() => ({}))
        throw new Error(body.error ?? 'Não foi possível salvar a aparência.')
      }

      // 2) Perfil + conclusão do onboarding.
      const tenantRes = await adminFetch('/api/admin/tenant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile, onboardingCompleted: true }),
      })
      if (!tenantRes.ok) {
        const body = await tenantRes.json().catch(() => ({}))
        throw new Error(body.error ?? 'Não foi possível concluir a configuração.')
      }

      // Navegação "dura": a página /comecar é um server component que também
      // redireciona quando o onboarding conclui — um router.push aqui corre com
      // esse redirect. Recarregar garante que o guard rode com o estado novo.
      window.location.assign('/admin/dashboard')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
      setSaving(false)
    }
  }

  async function skip() {
    setSaving(true)
    setError(null)
    try {
      const res = await adminFetch('/api/admin/tenant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onboardingCompleted: true }),
      })
      if (!res.ok) throw new Error('Não foi possível pular agora.')
      // Navegação "dura": a página /comecar é um server component que também
      // redireciona quando o onboarding conclui — um router.push aqui corre com
      // esse redirect. Recarregar garante que o guard rode com o estado novo.
      window.location.assign('/admin/dashboard')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
      setSaving(false)
    }
  }

  const current = STEPS[step]

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 py-8">
      {/* Cabeçalho + progresso */}
      <header className="mb-8">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-sm font-medium text-dourado">
            <Sparkles className="size-4" /> {current.phase}
          </span>
          <button
            type="button"
            onClick={skip}
            disabled={saving}
            className="text-xs text-texto-suave underline underline-offset-4 hover:text-foreground disabled:opacity-50"
          >
            Pular por agora
          </button>
        </div>
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors',
                i <= step ? 'bg-vinho' : 'bg-border',
              )}
            />
          ))}
        </div>
        <h1 className="mt-6 font-heading text-3xl text-vinho">{current.title}</h1>
        <p className="mt-1 text-sm text-texto-suave">
          Passo {step + 1} de {STEPS.length} · configurando <strong>{storeName}</strong>
        </p>
      </header>

      {/* Corpo do passo */}
      <div className="flex-1">
        {step === 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {STORE_PERSONALITIES.map((p) => (
              <OptionCard
                key={p}
                selected={personality === p}
                onClick={() => choosePersonality(p)}
                title={STORE_PERSONALITY_LABELS[p]}
                hint={PERSONALITY_HINTS[p]}
                swatch={THEME_PRESET_DEFINITIONS[PERSONALITY_TO_PRESET[p]].bundle}
              />
            ))}
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {STORE_OCCASIONS.map((o) => (
              <OptionCard
                key={o}
                multi
                selected={occasions.has(o)}
                onClick={() => toggleOccasion(o)}
                title={STORE_OCCASION_LABELS[o]}
                hint={OCCASION_HINTS[o]}
              />
            ))}
            <p className="col-span-full text-xs text-texto-suave">
              Escolha quantas quiser. Isso ajusta as seções que aparecem na home.
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-3">
            {STORE_GOALS.map((g) => (
              <OptionCard
                key={g}
                selected={goal === g}
                onClick={() => setGoal(g)}
                title={STORE_GOAL_LABELS[g]}
                hint={GOAL_HINTS[g]}
              />
            ))}
          </div>
        )}

        {step === 3 && (
          <div className="max-w-md space-y-5">
            <div>
              <Label htmlFor="region">Região de atendimento</Label>
              <Input
                id="region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="Ex.: São Paulo — Zona Sul"
                maxLength={120}
              />
              <p className="mt-1 text-xs text-texto-suave">
                Aparece no rodapé da sua loja. Pode ajustar depois.
              </p>
            </div>
            <div>
              <Label htmlFor="whatsapp">WhatsApp da loja</Label>
              <Input
                id="whatsapp"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Ex.: 11987654321"
                inputMode="numeric"
              />
              <p className="mt-1 text-xs text-texto-suave">
                Usado no botão de contato. Deixe em branco se preferir configurar depois.
              </p>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {THEME_PRESETS.map((p) => {
              const def = THEME_PRESET_DEFINITIONS[p]
              return (
                <OptionCard
                  key={p}
                  selected={preset === p}
                  onClick={() => choosePreset(p)}
                  title={def.label}
                  hint={def.description}
                  swatch={def.bundle}
                />
              )
            })}
          </div>
        )}

        {step === 5 && (
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <ColorField
                  id="ob-primary"
                  label="Principal"
                  hint="Botões e títulos."
                  value={theme.primaryColor ?? '#000000'}
                  onChange={(v) => patchTheme({ primaryColor: v })}
                />
                <ColorField
                  id="ob-accent"
                  label="Destaque"
                  hint="Detalhes."
                  value={theme.accentColor ?? '#000000'}
                  onChange={(v) => patchTheme({ accentColor: v })}
                />
                <ColorField
                  id="ob-bg"
                  label="Fundo"
                  hint="Fundo do site."
                  value={theme.backgroundColor ?? '#ffffff'}
                  onChange={(v) => patchTheme({ backgroundColor: v })}
                />
              </div>
              <ImageUploadField
                label="Logo (opcional)"
                hint="Sem logo, usamos o nome da loja em texto."
                value={theme.logoUrl ?? ''}
                onChange={(url) => patchTheme({ logoUrl: url })}
              />
              {aiCopyEnabled && (
                <button
                  type="button"
                  onClick={generateCopy}
                  disabled={generatingCopy}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-dourado/50 bg-dourado/5 px-4 py-2 text-sm font-medium text-bordo transition-colors hover:bg-dourado/10 disabled:opacity-60"
                >
                  {generatingCopy ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Wand2 className="size-4 text-dourado" />
                  )}
                  Gerar textos com IA a partir do meu perfil
                </button>
              )}
              <div>
                <Label htmlFor="ob-tagline">Frase da marca</Label>
                <Input
                  id="ob-tagline"
                  value={theme.tagline ?? ''}
                  onChange={(e) => patchTheme({ tagline: e.target.value })}
                  maxLength={80}
                />
              </div>
              <div>
                <Label htmlFor="ob-hero-title">Título do banner</Label>
                <Input
                  id="ob-hero-title"
                  value={theme.heroTitle ?? ''}
                  onChange={(e) => patchTheme({ heroTitle: e.target.value })}
                  maxLength={80}
                />
              </div>
              <div>
                <Label htmlFor="ob-hero-sub">Subtítulo do banner</Label>
                <Textarea
                  id="ob-hero-sub"
                  value={theme.heroSubtitle ?? ''}
                  onChange={(e) => patchTheme({ heroSubtitle: e.target.value })}
                  rows={2}
                  maxLength={160}
                />
              </div>
            </div>
            <ThemePreview theme={theme} storeName={storeName} />
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {error}
        </p>
      )}

      {/* Navegação */}
      <footer className="mt-8 flex items-center justify-between gap-4 border-t border-border pt-6">
        <Button
          type="button"
          variant="ghost"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0 || saving}
        >
          <ArrowLeft className="size-4" /> Voltar
        </Button>
        {step < LAST_STEP ? (
          <Button
            type="button"
            onClick={() => setStep((s) => Math.min(LAST_STEP, s + 1))}
            disabled={!canAdvance}
          >
            Continuar <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button type="button" onClick={finish} disabled={saving}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            <Check className="size-4" /> Concluir e ver minha loja
          </Button>
        )}
      </footer>
    </div>
  )
}

/** Card selecionável (rádio ou checkbox) com paleta opcional. */
function OptionCard({
  title,
  hint,
  selected,
  onClick,
  multi,
  swatch,
}: {
  title: string
  hint: string
  selected: boolean
  onClick: () => void
  multi?: boolean
  swatch?: { primaryColor: string; accentColor: string; backgroundColor: string }
}) {
  return (
    <button
      type="button"
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        'flex items-start gap-3 rounded-xl border p-4 text-left transition-colors',
        selected ? 'border-vinho bg-rosa-suave/40' : 'border-border hover:border-vinho/50',
      )}
    >
      {swatch && (
        <span className="mt-0.5 flex shrink-0 gap-1" aria-hidden>
          {[swatch.backgroundColor, swatch.primaryColor, swatch.accentColor].map((c, i) => (
            <span
              key={i}
              className="size-5 rounded-full border border-black/10"
              style={{ backgroundColor: c }}
            />
          ))}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground">{title}</span>
        <span className="mt-0.5 block text-xs text-texto-suave">{hint}</span>
      </span>
      <span
        className={cn(
          'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border',
          selected ? 'border-vinho bg-vinho text-white' : 'border-border',
        )}
        aria-hidden
      >
        {selected && <Check className="size-3.5" />}
      </span>
    </button>
  )
}

/** Mini prévia da vitrine com as cores e a fonte escolhidas. */
function ThemePreview({
  theme,
  storeName,
}: {
  theme: Partial<StoreTheme>
  storeName: string
}) {
  const headingFont = theme.fontPreset
    ? FONT_PRESET_VARS[theme.fontPreset].heading
    : undefined
  return (
    <div className="lg:sticky lg:top-8">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-texto-suave">
        Prévia
      </p>
      <div
        className="overflow-hidden rounded-xl border border-border shadow-sm"
        style={{ backgroundColor: theme.backgroundColor }}
      >
        <div
          className="flex items-center justify-between px-4 py-3"
          style={{ color: theme.primaryColor }}
        >
          <span className="text-sm font-medium" style={{ fontFamily: headingFont }}>
            {theme.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={theme.logoUrl} alt={storeName} className="h-6 w-auto" />
            ) : (
              storeName
            )}
          </span>
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: theme.accentColor }}
          />
        </div>
        <div className="px-4 pb-6 pt-2">
          <h3
            className="text-2xl leading-tight"
            style={{ color: theme.primaryColor, fontFamily: headingFont }}
          >
            {theme.heroTitle || 'Título do banner'}
          </h3>
          <p className="mt-2 text-sm" style={{ color: theme.primaryColor, opacity: 0.75 }}>
            {theme.heroSubtitle || 'Subtítulo do banner da sua loja.'}
          </p>
          <span
            className="mt-4 inline-block px-4 py-2 text-xs font-medium text-white"
            style={{
              backgroundColor: theme.primaryColor,
              borderRadius: theme.cornerStyle === 'reto' ? 2 : theme.cornerStyle === 'suave' ? 8 : 16,
            }}
          >
            Comprar agora
          </span>
        </div>
      </div>
    </div>
  )
}
