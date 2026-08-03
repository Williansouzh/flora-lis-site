'use client'

import { useState } from 'react'
import { CalendarClock, Megaphone, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { adminFetch } from '@/lib/api/admin-fetch'
import { Button } from '@/components/ui/button'
import {
  CAMPAIGN_STATE_LABELS,
  type Campaign,
  type CampaignState,
} from '@/types/campaign'
import type { Product } from '@/types/product'
import { formatCampaignRange, upsertCampaign } from './campaigns/campaign-model'
import { CampaignForm } from './campaigns/campaign-form'

const STATE_STYLES: Record<CampaignState, string> = {
  draft: 'bg-muted text-texto-suave',
  scheduled: 'bg-dourado/15 text-bordo',
  active: 'bg-green-100 text-green-800',
  ended: 'bg-muted text-texto-suave line-through',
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
      return upsertCampaign(list, saved)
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
                  {formatCampaignRange(c.startsAt, c.endsAt)} · {c.productIds.length} produto(s)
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
