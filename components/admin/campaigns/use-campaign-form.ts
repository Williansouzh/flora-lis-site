import { useState } from 'react'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { Campaign, CampaignTemplate } from '@/types/campaign'
import {
  applyCampaignTemplate,
  campaignPayload,
  campaignToForm,
  emptyCampaignForm,
  validateCampaignForm,
  type CampaignFormState,
} from './campaign-model'

export function useCampaignForm(campaign: Campaign | null, onSaved: (campaign: Campaign) => void) {
  const [form, setForm] = useState<CampaignFormState>(() => campaign ? campaignToForm(campaign) : emptyCampaignForm())
  const [saving, setSaving] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const patch = (value: Partial<CampaignFormState>) => setForm((current) => ({ ...current, ...value }))

  function applyTemplate(template: CampaignTemplate) {
    setForm((current) => applyCampaignTemplate(current, template))
  }

  async function generateCopy() {
    if (form.name.trim().length < 2) {
      setError('Dê um nome à campanha antes de gerar os textos.')
      return
    }
    setGenerating(true)
    setError(null)
    try {
      const response = await adminFetch('/api/admin/campaigns/copy', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name.trim() }),
      })
      const data = await response.json().catch(() => ({})) as Partial<CampaignFormState> & { error?: string }
      if (!response.ok) throw new Error(data.error ?? 'Não foi possível gerar os textos.')
      patch({
        heroTitle: data.heroTitle ?? form.heroTitle,
        heroSubtitle: data.heroSubtitle ?? form.heroSubtitle,
        ctaLabel: data.ctaLabel ?? form.ctaLabel,
        announcementText: data.announcementText ?? form.announcementText,
        collectionTitle: data.collectionTitle ?? form.collectionTitle,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Erro inesperado.')
    } finally {
      setGenerating(false)
    }
  }

  async function save() {
    setError(null)
    const validationError = validateCampaignForm(form)
    if (validationError) {
      setError(validationError)
      return
    }
    setSaving(true)
    try {
      const response = await adminFetch(campaign ? `/api/admin/campaigns/${campaign.id}` : '/api/admin/campaigns', {
        method: campaign ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(campaignPayload(form)),
      })
      const data = await response.json().catch(() => ({})) as { campaign?: Campaign; error?: string }
      if (!response.ok || !data.campaign) throw new Error(data.error ?? 'Erro ao salvar a campanha.')
      onSaved(data.campaign)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Erro inesperado.')
    } finally {
      setSaving(false)
    }
  }

  return { form, patch, saving, generating, error, applyTemplate, generateCopy, save }
}
