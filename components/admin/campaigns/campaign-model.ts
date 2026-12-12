import type { Campaign, CampaignInput, CampaignLayout, CampaignTemplate } from '@/types/campaign'

export interface CampaignFormState {
  name: string
  slug: string
  published: boolean
  startsAt: string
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
  layout: CampaignLayout
}

export function toLocalInput(iso?: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function emptyCampaignForm(now = new Date()): CampaignFormState {
  const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
  return {
    name: '', slug: '', published: false,
    startsAt: toLocalInput(now.toISOString()), endsAt: toLocalInput(end.toISOString()),
    heroTitle: '', heroSubtitle: '', heroImage: '', ctaLabel: '', ctaHref: '',
    accentColor: '', announcementText: '', showCountdown: false,
    collectionTitle: '', productIds: [], layout: 'padrao',
  }
}

export function campaignToForm(campaign: Campaign): CampaignFormState {
  return {
    name: campaign.name, slug: campaign.slug, published: campaign.published,
    startsAt: toLocalInput(campaign.startsAt), endsAt: toLocalInput(campaign.endsAt),
    heroTitle: campaign.heroTitle, heroSubtitle: campaign.heroSubtitle,
    heroImage: campaign.heroImage, ctaLabel: campaign.ctaLabel, ctaHref: campaign.ctaHref,
    accentColor: campaign.accentColor, announcementText: campaign.announcementText,
    showCountdown: campaign.showCountdown, collectionTitle: campaign.collectionTitle,
    productIds: campaign.productIds ?? [],
    layout: campaign.layout ?? 'padrao',
  }
}

export function applyCampaignTemplate(form: CampaignFormState, template: CampaignTemplate): CampaignFormState {
  return {
    ...form,
    name: form.name.trim() || template.label,
    accentColor: template.accentColor,
    heroTitle: template.heroTitle,
    heroSubtitle: template.heroSubtitle,
    ctaLabel: template.ctaLabel,
    announcementText: template.announcementText,
    collectionTitle: template.collectionTitle,
  }
}

export function validateCampaignForm(form: CampaignFormState): string | null {
  if (!form.name.trim()) return 'Dê um nome para a campanha.'
  if (new Date(form.endsAt).getTime() <= new Date(form.startsAt).getTime()) {
    return 'A data de término deve ser após o início.'
  }
  return null
}

export function campaignPayload(form: CampaignFormState): CampaignInput {
  const accentColor = /^#[0-9a-fA-F]{6}$/.test(form.accentColor)
    ? { accentColor: form.accentColor }
    : {}
  return {
    name: form.name.trim(), slug: form.slug.trim() || undefined,
    published: form.published,
    startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : '',
    endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : '',
    heroTitle: form.heroTitle, heroSubtitle: form.heroSubtitle, heroImage: form.heroImage,
    ctaLabel: form.ctaLabel, ctaHref: form.ctaHref, ...accentColor,
    announcementText: form.announcementText, showCountdown: form.showCountdown,
    collectionTitle: form.collectionTitle, productIds: form.productIds,
    layout: form.layout,
  }
}

export function upsertCampaign(campaigns: Campaign[], saved: Campaign): Campaign[] {
  const index = campaigns.findIndex((campaign) => campaign.id === saved.id)
  if (index === -1) return [saved, ...campaigns]
  return campaigns.map((campaign, current) => current === index ? saved : campaign)
}

export function formatCampaignRange(startsAt: string, endsAt: string): string {
  const format = (value: string) => new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
  return `${format(startsAt)} — ${format(endsAt)}`
}
