import { apiFetch, ApiError } from '@/lib/api/client'
import { cachedGet, campaignTag } from '@/lib/api/public-cache'
import type {
  ActiveCampaign,
  Campaign,
  CampaignCopy,
  CampaignInput,
} from '@/types/campaign'

/**
 * Acesso às campanhas via API NestJS. Leitura pública (`active`, `bySlug`) para
 * a vitrine; CRUD com `auth: 'admin'` para o painel.
 */
export class ApiCampaignRepository {
  /** Campanha que está no ar agora + produtos curados (storefront). */
  active(): Promise<ActiveCampaign> {
    return apiFetch<ActiveCampaign>('/campaigns/active')
  }

  /** Campanha ativa, cacheada por tenant (storefront). */
  activeCached(host: string): Promise<ActiveCampaign> {
    return cachedGet<ActiveCampaign>('/campaigns/active', host, campaignTag(host))
  }

  /** Landing pública por slug — 404 se não estiver ativa. */
  async bySlug(slug: string): Promise<ActiveCampaign | null> {
    try {
      return await apiFetch<ActiveCampaign>(`/campaigns/slug/${slug}`)
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null
      throw err
    }
  }

  async findAll(): Promise<Campaign[]> {
    const { campaigns } = await apiFetch<{ campaigns: Campaign[] }>('/campaigns', {
      auth: 'admin',
    })
    return campaigns
  }

  async findById(id: string): Promise<Campaign | null> {
    try {
      const { campaign } = await apiFetch<{ campaign: Campaign }>(`/campaigns/${id}`, {
        auth: 'admin',
      })
      return campaign
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null
      throw err
    }
  }

  async create(input: CampaignInput): Promise<Campaign> {
    const { campaign } = await apiFetch<{ campaign: Campaign }>('/campaigns', {
      method: 'POST',
      body: input,
      auth: 'admin',
    })
    return campaign
  }

  async update(id: string, input: CampaignInput): Promise<Campaign> {
    const { campaign } = await apiFetch<{ campaign: Campaign }>(`/campaigns/${id}`, {
      method: 'PUT',
      body: input,
      auth: 'admin',
    })
    return campaign
  }

  async delete(id: string): Promise<boolean> {
    await apiFetch(`/campaigns/${id}`, { method: 'DELETE', auth: 'admin' })
    return true
  }

  /** Gera os textos da campanha por IA a partir do nome/tema. */
  generateCopy(name: string): Promise<CampaignCopy> {
    return apiFetch<CampaignCopy>('/campaigns/copy', {
      method: 'POST',
      body: { name },
      auth: 'admin',
    })
  }
}
