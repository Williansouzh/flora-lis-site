'use client'

import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  LoaderCircle,
  Palette,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { ImageUploadField } from '@/components/admin/image-upload-field'
import {
  CORNER_STYLES,
  CORNER_STYLE_LABELS,
  CORNER_STYLE_RADIUS,
  FONT_PRESETS,
  FONT_PRESET_LABELS,
  FONT_PRESET_VARS,
  HERO_STYLES,
  HERO_STYLE_LABELS,
  HOME_SECTION_KEYS,
  HOME_SECTION_LABELS,
  type AppSettings,
  type HomeSection,
  type StoreTheme,
} from '@/types/settings'

const DEFAULT_THEME: StoreTheme = {
  primaryColor: '#7a2e3d',
  accentColor: '#c9974d',
  backgroundColor: '#fbf6f2',
  logoUrl: '',
  tagline: '',
  heroTitle: '',
  heroSubtitle: '',
  heroImage: '',
  instagramUrl: '',
  facebookUrl: '',
  fontPreset: 'romantico',
  cornerStyle: 'romantico',
  heroStyle: 'padrao',
  announcementText: '',
  faviconUrl: '',
  footerHours: '',
  footerAddress: '',
}

function normalizeSections(sections?: HomeSection[]): HomeSection[] {
  if (sections?.length === HOME_SECTION_KEYS.length) return sections
  return HOME_SECTION_KEYS.map((key) => ({ key, enabled: true }))
}

interface ColorFieldProps {
  id: string
  label: string
  hint: string
  value: string
  onChange: (value: string) => void
}

function ColorField({ id, label, hint, value, onChange }: ColorFieldProps) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <p className="mb-2 text-xs text-texto-suave">{hint}</p>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="size-10 cursor-pointer rounded-md border border-border bg-background p-1"
        />
        <Input
          aria-label={`${label} (hex)`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#7a2e3d"
          className="w-32 font-mono text-sm"
          maxLength={7}
        />
      </div>
    </div>
  )
}

/**
 * Página "Aparência": identidade visual (cores, logo, hero, redes) e as seções
 * da home (liga/desliga + reordenação). Salva via PUT /api/admin/settings.
 */
export function AppearanceManager({ initial }: { initial: AppSettings }) {
  const [theme, setTheme] = useState<StoreTheme>({
    ...DEFAULT_THEME,
    ...initial.theme,
  })
  const [sections, setSections] = useState<HomeSection[]>(
    normalizeSections(initial.homeSections),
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

  async function handleSave() {
    const colors = [theme.primaryColor, theme.accentColor, theme.backgroundColor]
    if (colors.some((c) => !/^#[0-9a-fA-F]{6}$/.test(c))) {
      setError('Cores devem estar no formato #rrggbb.')
      return
    }

    setSaving(true)
    setError(null)
    setSuccess(false)
    try {
      const res = await fetch('/api/admin/settings', {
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

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <Palette className="size-6 text-bordo" />
        <div>
          <h1 className="font-heading text-3xl text-bordo">Aparência</h1>
          <p className="text-texto-suave">
            Personalize as cores, o logo e as seções da sua loja.
          </p>
        </div>
      </header>

      <div className="space-y-6">
        {/* ─── Cores ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Cores da loja</h2>
          <div className="grid gap-6 md:grid-cols-3">
            <ColorField
              id="primary-color"
              label="Cor principal"
              hint="Botões, títulos e links."
              value={theme.primaryColor}
              onChange={(v) => patchTheme({ primaryColor: v })}
            />
            <ColorField
              id="accent-color"
              label="Cor de destaque"
              hint="Detalhes e realces."
              value={theme.accentColor}
              onChange={(v) => patchTheme({ accentColor: v })}
            />
            <ColorField
              id="background-color"
              label="Cor de fundo"
              hint="Fundo geral do site."
              value={theme.backgroundColor}
              onChange={(v) => patchTheme({ backgroundColor: v })}
            />
          </div>
        </section>

        {/* ─── Tipografia e estilo ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-5">
          <h2 className="font-heading text-lg text-foreground">Tipografia e estilo</h2>
          <div>
            <Label>Par de fontes</Label>
            <div
              className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4"
              role="radiogroup"
              aria-label="Par de fontes"
            >
              {FONT_PRESETS.map((preset) => {
                const selected = theme.fontPreset === preset
                const pair = FONT_PRESET_VARS[preset]
                return (
                  <button
                    key={preset}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => patchTheme({ fontPreset: preset })}
                    className={cn(
                      'rounded-lg border p-3 text-left transition-colors',
                      selected
                        ? 'border-vinho bg-rosa-suave/50'
                        : 'border-border hover:border-vinho/50',
                    )}
                  >
                    <span
                      className="block text-2xl text-foreground"
                      style={{ fontFamily: pair.heading }}
                    >
                      Aa
                    </span>
                    <span
                      className="block text-sm font-medium text-foreground"
                      style={{ fontFamily: pair.body }}
                    >
                      {FONT_PRESET_LABELS[preset]}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          <div>
            <Label>Cantos</Label>
            <div
              className="mt-2 flex flex-wrap gap-2"
              role="radiogroup"
              aria-label="Estilo dos cantos"
            >
              {CORNER_STYLES.map((style) => {
                const selected = theme.cornerStyle === style
                return (
                  <button
                    key={style}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => patchTheme({ cornerStyle: style })}
                    className={cn(
                      'flex items-center gap-2 border px-4 py-2 text-sm font-medium transition-colors',
                      selected
                        ? 'border-vinho bg-rosa-suave/50 text-foreground'
                        : 'border-border text-texto-suave hover:border-vinho/50',
                    )}
                    style={{ borderRadius: CORNER_STYLE_RADIUS[style] }}
                  >
                    <span
                      className="size-4 border-2 border-current"
                      style={{ borderRadius: CORNER_STYLE_RADIUS[style] }}
                    />
                    {CORNER_STYLE_LABELS[style]}
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        {/* ─── Marca ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Marca</h2>
          <ImageUploadField
            label="Logo"
            hint="Exibido no topo do site no lugar do nome. PNG com fundo transparente fica melhor."
            value={theme.logoUrl}
            onChange={(url) => patchTheme({ logoUrl: url })}
          />
          <ImageUploadField
            label="Favicon (ícone da aba)"
            hint="Imagem quadrada, 64×64 px ou maior."
            value={theme.faviconUrl}
            onChange={(url) => patchTheme({ faviconUrl: url })}
          />
          <div>
            <Label htmlFor="tagline">Frase da loja</Label>
            <p className="mb-2 text-xs text-texto-suave">
              Aparece no rodapé, abaixo do nome.
            </p>
            <Input
              id="tagline"
              value={theme.tagline}
              onChange={(e) => patchTheme({ tagline: e.target.value })}
              placeholder="Flores que falam pelo coração."
              maxLength={160}
            />
          </div>
          <div>
            <Label htmlFor="announcement">Barra de anúncio</Label>
            <p className="mb-2 text-xs text-texto-suave">
              Faixa no topo do site para promoções e avisos. Vazio = oculta.
            </p>
            <Input
              id="announcement"
              value={theme.announcementText}
              onChange={(e) => patchTheme({ announcementText: e.target.value })}
              placeholder="🌸 Frete grátis nas entregas acima de R$ 150!"
              maxLength={160}
            />
          </div>
        </section>

        {/* ─── Banner principal ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Banner principal (hero)</h2>
          <div>
            <Label>Estilo do banner</Label>
            <div
              className="mt-2 flex flex-col gap-2 sm:flex-row"
              role="radiogroup"
              aria-label="Estilo do banner"
            >
              {HERO_STYLES.map((style) => {
                const selected = theme.heroStyle === style
                return (
                  <button
                    key={style}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => patchTheme({ heroStyle: style })}
                    className={cn(
                      'flex-1 rounded-lg border p-3 text-left text-sm transition-colors',
                      selected
                        ? 'border-vinho bg-rosa-suave/50 text-foreground'
                        : 'border-border text-texto-suave hover:border-vinho/50',
                    )}
                  >
                    {HERO_STYLE_LABELS[style]}
                  </button>
                )
              })}
            </div>
          </div>
          <div>
            <Label htmlFor="hero-title">Título</Label>
            <Input
              id="hero-title"
              value={theme.heroTitle}
              onChange={(e) => patchTheme({ heroTitle: e.target.value })}
              placeholder="Flores que traduzem o que as palavras não alcançam"
              maxLength={120}
            />
          </div>
          <div>
            <Label htmlFor="hero-subtitle">Subtítulo</Label>
            <Input
              id="hero-subtitle"
              value={theme.heroSubtitle}
              onChange={(e) => patchTheme({ heroSubtitle: e.target.value })}
              placeholder="Buquês, arranjos e presentes criados à mão…"
              maxLength={240}
            />
          </div>
          <ImageUploadField
            label="Imagem do banner"
            hint="Foto vertical (4:5) com boa iluminação."
            value={theme.heroImage}
            onChange={(url) => patchTheme({ heroImage: url })}
          />
        </section>

        {/* ─── Contato e rodapé ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Contato e rodapé</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="instagram-url">Instagram</Label>
              <Input
                id="instagram-url"
                value={theme.instagramUrl}
                onChange={(e) => patchTheme({ instagramUrl: e.target.value })}
                placeholder="https://instagram.com/sualoja"
              />
            </div>
            <div>
              <Label htmlFor="facebook-url">Facebook</Label>
              <Input
                id="facebook-url"
                value={theme.facebookUrl}
                onChange={(e) => patchTheme({ facebookUrl: e.target.value })}
                placeholder="https://facebook.com/sualoja"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="footer-address">Endereço da loja</Label>
            <Input
              id="footer-address"
              value={theme.footerAddress}
              onChange={(e) => patchTheme({ footerAddress: e.target.value })}
              placeholder="Rua das Flores, 123 — Centro, São Paulo/SP"
              maxLength={200}
            />
          </div>
          <div>
            <Label htmlFor="footer-hours">Horário de funcionamento</Label>
            <p className="mb-2 text-xs text-texto-suave">
              Uma linha por período (ex.: &ldquo;Seg a Sex: 8h às 19h&rdquo;).
            </p>
            <Textarea
              id="footer-hours"
              rows={2}
              value={theme.footerHours}
              onChange={(e) => patchTheme({ footerHours: e.target.value })}
              placeholder={'Seg a Sex: 8h às 19h\nSábado: 8h às 14h'}
              maxLength={160}
            />
          </div>
        </section>

        {/* ─── Seções da home ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Seções da página inicial</h2>
          <p className="text-sm text-texto-suave">
            Escolha o que aparece na home e em qual ordem.
          </p>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {sections.map((section, index) => (
              <li
                key={section.key}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <span
                  className={
                    section.enabled ? 'font-medium text-foreground' : 'text-texto-suave line-through'
                  }
                >
                  {HOME_SECTION_LABELS[section.key]}
                </span>
                <span className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => moveSection(index, -1)}
                    disabled={index === 0}
                    aria-label={`Mover ${HOME_SECTION_LABELS[section.key]} para cima`}
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => moveSection(index, 1)}
                    disabled={index === sections.length - 1}
                    aria-label={`Mover ${HOME_SECTION_LABELS[section.key]} para baixo`}
                  >
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => toggleSection(index)}
                    aria-label={
                      section.enabled
                        ? `Ocultar ${HOME_SECTION_LABELS[section.key]}`
                        : `Exibir ${HOME_SECTION_LABELS[section.key]}`
                    }
                  >
                    {section.enabled ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="flex items-center gap-4">
          <Button onClick={handleSave} disabled={saving}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            Salvar aparência
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {success && (
            <p className="text-sm text-green-700">
              Salvo. As mudanças já estão no ar na sua loja.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
