'use client'

import { useMemo, useState } from 'react'
import {
  CalendarClock,
  LoaderCircle,
  Megaphone,
  Plus,
  Search,
  Sparkles,
  Trash2,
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
  CAMPAIGN_STATE_LABELS,
  CAMPAIGN_TEMPLATES,
  type Campaign,
  type CampaignInput,
  type CampaignState,
  type CampaignTemplate,
} from '@/types/campaign'
import type { Product } from '@/types/product'

const STATE_STYLES: Record<CampaignState, string> = {
  draft: 'bg-muted text-texto-suave',
  scheduled: 'bg-dourado/15 text-bordo',
  active: 'bg-green-100 text-green-800',
  ended: 'bg-muted text-texto-suave line-through',
}

/** ISO → valor de <input type="datetime-local"> no fuso local. */
function toLocalInput(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`
}

function fromLocalInput(local: string): string {
  return local ? new Date(local).toISOString() : ''
}

function formatRange(startsAt: string, endsAt: string): string {
  const fmt = (s: string) =>
    new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
  return `${fmt(startsAt)} — ${fmt(endsAt)}`
}

interface FormState {
  name: string
  slug: string
  published: boolean
  startsAt: string // datetime-local
  endsAt: string
  heroTitle: string
  heroSubtitle: string
  heroImage: string
  ctaLabel: string
  ctaHref: string
  accentColor: string
  announcementText: string
  showCountdown: boolean
  collectionTitle: string
  productIds: string[]
}

function emptyForm(): FormState {
  const now = new Date()
  const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
  return {
    name: '',
    slug: '',
    published: false,
    startsAt: toLocalInput(now.toISOString()),
    endsAt: toLocalInput(end.toISOString()),
    heroTitle: '',
    heroSubtitle: '',
    heroImage: '',
    ctaLabel: '',
    ctaHref: '',
    accentColor: '',
    announcementText: '',
    showCountdown: false,
    collectionTitle: '',
    productIds: [],
  }
}

function formFromCampaign(c: Campaign): FormState {
  return {
    name: c.name,
    slug: c.slug,
    published: c.published,
    startsAt: toLocalInput(c.startsAt),
    endsAt: toLocalInput(c.endsAt),
    heroTitle: c.heroTitle,
    heroSubtitle: c.heroSubtitle,
    heroImage: c.heroImage,
    ctaLabel: c.ctaLabel,
    ctaHref: c.ctaHref,
    accentColor: c.accentColor,
    announcementText: c.announcementText,
    showCountdown: c.showCountdown,
    collectionTitle: c.collectionTitle,
    productIds: c.productIds ?? [],
  }
}

export function CampaignsManager({
  initial,
  products,
  aiCopyEnabled = false,
}: {
  initial: Campaign[]
  products: Product[]
  aiCopyEnabled?: boolean
}) {
  const [campaigns, setCampaigns] = useState<Campaign[]>(initial)
  const [editing, setEditing] = useState<Campaign | 'new' | null>(null)

  function upsert(saved: Campaign) {
    setCampaigns((list) => {
      const idx = list.findIndex((c) => c.id === saved.id)
      if (idx === -1) return [saved, ...list]
      const next = [...list]
      next[idx] = saved
      return next
    })
  }

  async function remove(id: string) {
    if (!confirm('Remover esta campanha? Esta ação não pode ser desfeita.')) return
    const res = await adminFetch(`/api/admin/campaigns/${id}`, { method: 'DELETE' })
    if (res.ok) setCampaigns((list) => list.filter((c) => c.id !== id))
  }

  if (editing) {
    return (
      <CampaignForm
        campaign={editing === 'new' ? null : editing}
        products={products}
        aiCopyEnabled={aiCopyEnabled}
        onCancel={() => setEditing(null)}
        onSaved={(saved) => {
          upsert(saved)
          setEditing(null)
        }}
      />
    )
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Megaphone className="size-6 text-bordo" />
          <div>
            <h1 className="font-heading text-3xl text-bordo">Campanhas</h1>
            <p className="text-texto-suave">
              Vista sua vitrine para datas comemorativas — hero, faixa e coleção.
            </p>
          </div>
        </div>
        <Button onClick={() => setEditing('new')}>
          <Plus className="size-4" /> Nova campanha
        </Button>
      </header>

      {campaigns.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-texto-suave">
          Nenhuma campanha ainda. Crie a primeira para o próximo Dia das Mães,
          Namorados ou Natal.
        </div>
      ) : (
        <ul className="space-y-3">
          {campaigns.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-background p-4"
            >
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-xs font-medium',
                  STATE_STYLES[c.state],
                )}
              >
                {CAMPAIGN_STATE_LABELS[c.state]}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">{c.name}</p>
                <p className="flex items-center gap-1.5 text-xs text-texto-suave">
                  <CalendarClock className="size-3.5" />
                  {formatRange(c.startsAt, c.endsAt)} · {c.productIds.length} produto(s)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(c)}>
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => remove(c.id)}
                  aria-label={`Remover ${c.name}`}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function CampaignForm({
  campaign,
  products,
  aiCopyEnabled,
  onCancel,
  onSaved,
}: {
  campaign: Campaign | null
  products: Product[]
  aiCopyEnabled: boolean
  onCancel: () => void
  onSaved: (c: Campaign) => void
}) {
  const [form, setForm] = useState<FormState>(
    campaign ? formFromCampaign(campaign) : emptyForm(),
  )
  const [saving, setSaving] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function patch(p: Partial<FormState>) {
    setForm((f) => ({ ...f, ...p }))
  }

  async function generateCopy() {
    if (form.name.trim().length < 2) {
      setError('Dê um nome à campanha antes de gerar os textos.')
      return
    }
    setGenerating(true)
    setError(null)
    try {
      const res = await adminFetch('/api/admin/campaigns/copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Não foi possível gerar os textos.')
      patch({
        heroTitle: data.heroTitle ?? form.heroTitle,
        heroSubtitle: data.heroSubtitle ?? form.heroSubtitle,
        ctaLabel: data.ctaLabel ?? form.ctaLabel,
        announcementText: data.announcementText ?? form.announcementText,
        collectionTitle: data.collectionTitle ?? form.collectionTitle,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setGenerating(false)
    }
  }

  function applyTemplate(t: CampaignTemplate) {
    patch({
      name: form.name.trim() || t.label,
      accentColor: t.accentColor,
      heroTitle: t.heroTitle,
      heroSubtitle: t.heroSubtitle,
      ctaLabel: t.ctaLabel,
      announcementText: t.announcementText,
      collectionTitle: t.collectionTitle,
    })
  }

  async function save() {
    setError(null)
    if (!form.name.trim()) {
      setError('Dê um nome para a campanha.')
      return
    }
    if (new Date(form.endsAt).getTime() <= new Date(form.startsAt).getTime()) {
      setError('A data de término deve ser após o início.')
      return
    }
    const hexOk = /^#[0-9a-fA-F]{6}$/.test(form.accentColor)

    const payload: CampaignInput = {
      name: form.name.trim(),
      slug: form.slug.trim() || undefined,
      published: form.published,
      startsAt: fromLocalInput(form.startsAt),
      endsAt: fromLocalInput(form.endsAt),
      heroTitle: form.heroTitle,
      heroSubtitle: form.heroSubtitle,
      heroImage: form.heroImage,
      ctaLabel: form.ctaLabel,
      ctaHref: form.ctaHref,
      // '' não passa no IsHexColor da API — só envia quando é um hex válido.
      ...(hexOk ? { accentColor: form.accentColor } : {}),
      announcementText: form.announcementText,
      showCountdown: form.showCountdown,
      collectionTitle: form.collectionTitle,
      productIds: form.productIds,
    }

    setSaving(true)
    try {
      const url = campaign
        ? `/api/admin/campaigns/${campaign.id}`
        : '/api/admin/campaigns'
      const res = await adminFetch(url, {
        method: campaign ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Erro ao salvar a campanha.')
      onSaved(data.campaign as Campaign)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <Megaphone className="size-6 text-bordo" />
        <h1 className="font-heading text-3xl text-bordo">
          {campaign ? 'Editar campanha' : 'Nova campanha'}
        </h1>
      </header>

      {/* Templates */}
      {!campaign && (
        <section className="rounded-xl border border-dourado/40 bg-dourado/5 p-5">
          <p className="mb-3 flex items-center gap-2 text-sm font-medium text-bordo">
            <Sparkles className="size-4 text-dourado" /> Começar a partir de uma data comemorativa
          </p>
          <div className="flex flex-wrap gap-2">
            {CAMPAIGN_TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => applyTemplate(t)}
                className="flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-sm transition-colors hover:border-vinho/50"
              >
                <span
                  className="size-3 rounded-full"
                  style={{ backgroundColor: t.accentColor }}
                  aria-hidden
                />
                {t.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {aiCopyEnabled && (
        <button
          type="button"
          onClick={generateCopy}
          disabled={generating}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-dourado/50 bg-dourado/5 px-4 py-2.5 text-sm font-medium text-bordo transition-colors hover:bg-dourado/10 disabled:opacity-60"
        >
          {generating ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Wand2 className="size-4 text-dourado" />
          )}
          Gerar hero, faixa e coleção com IA a partir do nome da campanha
        </button>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Coluna 1 — básico + hero */}
        <section className="space-y-4 rounded-xl border border-border bg-background p-6">
          <h2 className="font-heading text-lg text-foreground">Identidade</h2>
          <div>
            <Label htmlFor="c-name">Nome da campanha</Label>
            <Input
              id="c-name"
              value={form.name}
              onChange={(e) => patch({ name: e.target.value })}
              placeholder="Dia das Mães 2026"
              maxLength={120}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="c-start">Início</Label>
              <Input
                id="c-start"
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => patch({ startsAt: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="c-end">Término</Label>
              <Input
                id="c-end"
                type="datetime-local"
                value={form.endsAt}
                onChange={(e) => patch({ endsAt: e.target.value })}
              />
            </div>
          </div>
          <ColorField
            id="c-accent"
            label="Cor de destaque"
            hint="Sobrepõe o accent do tema enquanto a campanha está no ar."
            value={form.accentColor || '#c67b6a'}
            onChange={(v) => patch({ accentColor: v })}
          />
          <div>
            <Label htmlFor="c-hero-title">Título do hero</Label>
            <Input
              id="c-hero-title"
              value={form.heroTitle}
              onChange={(e) => patch({ heroTitle: e.target.value })}
              maxLength={120}
            />
          </div>
          <div>
            <Label htmlFor="c-hero-sub">Subtítulo do hero</Label>
            <Textarea
              id="c-hero-sub"
              value={form.heroSubtitle}
              onChange={(e) => patch({ heroSubtitle: e.target.value })}
              rows={2}
              maxLength={200}
            />
          </div>
          <ImageUploadField
            label="Imagem do hero"
            hint="Foto de fundo do banner da campanha."
            value={form.heroImage}
            onChange={(url) => patch({ heroImage: url })}
          />
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="c-cta">Texto do botão</Label>
              <Input
                id="c-cta"
                value={form.ctaLabel}
                onChange={(e) => patch({ ctaLabel: e.target.value })}
                maxLength={60}
              />
            </div>
            <div>
              <Label htmlFor="c-cta-href">Link do botão (opcional)</Label>
              <Input
                id="c-cta-href"
                value={form.ctaHref}
                onChange={(e) => patch({ ctaHref: e.target.value })}
                placeholder="/produtos"
              />
            </div>
          </div>
        </section>

        {/* Coluna 2 — faixa + coleção + publicação */}
        <section className="space-y-4 rounded-xl border border-border bg-background p-6">
          <h2 className="font-heading text-lg text-foreground">Faixa e coleção</h2>
          <div>
            <Label htmlFor="c-announce">Faixa de anúncio</Label>
            <Input
              id="c-announce"
              value={form.announcementText}
              onChange={(e) => patch({ announcementText: e.target.value })}
              placeholder="Dia das Mães chegando 🌷 encomende com antecedência."
              maxLength={160}
            />
          </div>
          <ToggleRow
            label="Mostrar contagem regressiva até o término"
            checked={form.showCountdown}
            onChange={(v) => patch({ showCountdown: v })}
          />
          <div>
            <Label htmlFor="c-coll">Título da coleção na home</Label>
            <Input
              id="c-coll"
              value={form.collectionTitle}
              onChange={(e) => patch({ collectionTitle: e.target.value })}
              placeholder="Presentes para o Dia das Mães"
              maxLength={120}
            />
          </div>

          <ProductPicker
            products={products}
            selected={form.productIds}
            onChange={(ids) => patch({ productIds: ids })}
          />

          <div className="border-t border-border pt-4">
            <ToggleRow
              label="Publicar (fica no ar durante a janela de datas)"
              checked={form.published}
              onChange={(v) => patch({ published: v })}
            />
            <p className="mt-1 text-xs text-texto-suave">
              Rascunho nunca aparece na vitrine, mesmo dentro das datas.
            </p>
          </div>
        </section>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <footer className="flex items-center justify-end gap-3">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button onClick={save} disabled={saving}>
          {saving && <LoaderCircle className="size-4 animate-spin" />}
          {campaign ? 'Salvar alterações' : 'Criar campanha'}
        </Button>
      </footer>
    </div>
  )
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 text-sm text-foreground">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors',
          checked ? 'bg-vinho' : 'bg-border',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-5 rounded-full bg-white transition-transform',
            checked ? 'translate-x-[1.375rem]' : 'translate-x-0.5',
          )}
        />
      </button>
    </label>
  )
}

function ProductPicker({
  products,
  selected,
  onChange,
}: {
  products: Product[]
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  const [query, setQuery] = useState('')
  const selectedSet = useMemo(() => new Set(selected), [selected])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return products
    return products.filter((p) => p.name.toLowerCase().includes(q))
  }, [products, query])

  function toggle(id: string) {
    onChange(
      selectedSet.has(id) ? selected.filter((s) => s !== id) : [...selected, id],
    )
  }

  return (
    <div>
      <Label>Produtos da coleção ({selected.length} selecionado(s))</Label>
      <div className="relative mt-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-texto-suave" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar produto…"
          className="pl-9"
        />
      </div>
      <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
        {filtered.length === 0 ? (
          <p className="p-2 text-sm text-texto-suave">Nenhum produto encontrado.</p>
        ) : (
          filtered.map((p) => {
            const on = selectedSet.has(p.id)
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => toggle(p.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors',
                  on ? 'bg-rosa-suave/50' : 'hover:bg-muted',
                )}
              >
                <span
                  className={cn(
                    'grid size-4 shrink-0 place-items-center rounded border',
                    on ? 'border-vinho bg-vinho text-white' : 'border-border',
                  )}
                  aria-hidden
                >
                  {on && '✓'}
                </span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {!p.isActive && (
                  <span className="text-xs text-texto-suave">inativo</span>
                )}
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
