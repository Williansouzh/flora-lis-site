import { describe, expect, it } from 'vitest'
import { CAMPAIGN_TEMPLATES, type Campaign } from '@/types/campaign'
import {
  applyCampaignTemplate, campaignPayload, campaignToForm, emptyCampaignForm,
  toLocalInput, upsertCampaign, validateCampaignForm,
} from './campaign-model'

export const campaign: Campaign = {
  id: 'c1', name: 'Natal', slug: 'natal', published: true,
  startsAt: '2026-12-01T10:00:00.000Z', endsAt: '2026-12-25T10:00:00.000Z',
  heroTitle: 'Natal', heroSubtitle: 'Flores', heroImage: '', ctaLabel: 'Comprar',
  ctaHref: '/produtos', accentColor: '#123456', announcementText: 'Chegou',
  showCountdown: true, collectionTitle: 'Presentes', productIds: ['p1'],
  state: 'scheduled', isActiveNow: false,
}

describe('campaign model', () => {
  it('handles local dates and deterministic seven-day defaults', () => {
    expect(toLocalInput('invalid')).toBe('')
    expect(toLocalInput()).toBe('')
    const form = emptyCampaignForm(new Date('2026-08-03T12:00:00'))
    expect(new Date(form.endsAt).getTime() - new Date(form.startsAt).getTime()).toBe(7 * 86400000)
  })

  it('maps campaigns and applies templates without replacing a custom name', () => {
    const form = campaignToForm(campaign)
    expect(form.productIds).toEqual(['p1'])
    expect(applyCampaignTemplate(form, CAMPAIGN_TEMPLATES[0]).name).toBe('Natal')
    expect(applyCampaignTemplate({ ...form, name: ' ' }, CAMPAIGN_TEMPLATES[0]).name).toBe('Dia das Mães')
  })

  it('validates required name and chronological range', () => {
    const form = campaignToForm(campaign)
    expect(validateCampaignForm({ ...form, name: ' ' })).toMatch(/nome/)
    expect(validateCampaignForm({ ...form, endsAt: form.startsAt })).toMatch(/término/)
    expect(validateCampaignForm(form)).toBeNull()
  })

  it('keeps the banner layout: old campaigns open as padrao and em_flor goes to the API', () => {
    // A API antiga não devolve `layout`: a campanha continua com o banner de sempre.
    expect(campaignToForm(campaign).layout).toBe('padrao')
    expect(emptyCampaignForm().layout).toBe('padrao')

    const form = campaignToForm({ ...campaign, layout: 'em_flor' })
    expect(form.layout).toBe('em_flor')
    expect(campaignPayload(form)).toMatchObject({ layout: 'em_flor' })
    expect(campaignPayload({ ...form, layout: 'padrao' })).toMatchObject({ layout: 'padrao' })
  })

  it('normalizes payload and conditionally includes a valid accent', () => {
    const form = campaignToForm(campaign)
    expect(campaignPayload({ ...form, name: ' Natal ', slug: ' ', accentColor: 'red' }))
      .not.toHaveProperty('accentColor')
    expect(campaignPayload(form)).toMatchObject({ name: 'Natal', slug: 'natal', accentColor: '#123456' })
  })

  it('inserts new campaigns first and replaces existing ones immutably', () => {
    const added = { ...campaign, id: 'c2' }
    expect(upsertCampaign([campaign], added)).toEqual([added, campaign])
    const changed = { ...campaign, name: 'Novo Natal' }
    expect(upsertCampaign([campaign], changed)).toEqual([changed])
  })
})
