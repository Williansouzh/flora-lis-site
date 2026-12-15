import { apiFetch } from '@/lib/api/client'
import { cachedGet, storeTag } from '@/lib/api/public-cache'
import type { StoreProfile } from '@/types/settings'
import {
  normalizeStoreLocales,
  type Locale,
  type StoreLocales,
} from '@/types/i18n'

/** Textos do banner gerados pela IA no onboarding. */
export interface StoreCopy {
  heroTitle: string
  heroSubtitle: string
  tagline: string
}

/** Dados públicos da loja atual (resolvida pelo host da request). */
export interface StoreInfo {
  name: string
  slug: string
  /** Vitrine publicada? `false` = rascunho → o storefront mostra "em preparação". */
  live: boolean
  /** Domínio próprio comprovado, loja publicada e recebimento ativo. */
  verified: boolean
  /** Idiomas EM QUE ESTA LOJA responde — ver `StoreLocales`. */
  locales: StoreLocales
}

import type { TenantPlan } from '@/types/plan'
export type { TenantPlan }

export interface PlanLimits {
  maxProducts: number | null
  maxImagesPerProduct: number
  maxOrdersPerMonth: number | null
  allowPaymentGateway: boolean
  allowFiscal: boolean
  allowCustomDomain: boolean
  maxStorageBytes: number
  maxUsers: number
  allowPdv: boolean
  allowFinance: boolean
  allowCrm: boolean
  allowCommercial: boolean
  allowIntegrations: boolean
  /** Frete nacional (Melhor Envio). Ausente em API antiga: trate como liberado e deixe a API recusar. */
  allowShipping?: boolean
  allowAdvancedReports: boolean
}

/** Um item do pré-voo de go-live (espelha o `GoLiveItem` da API). */
export interface GoLiveItem {
  key: 'identity' | 'product' | 'payment' | 'contact'
  label: string
  hint: string
  href: string
  done: boolean
  required: boolean
}

export interface GoLiveStatus {
  live: boolean
  goLiveAt: string | null
  ready: boolean
  items: GoLiveItem[]
}

/** Visão do próprio tenant no painel admin. */
export type CustomDomainStatus = 'pending' | 'verified'

export interface TenantMe {
  id: string
  name: string
  slug: string
  customDomain: string | null
  customDomainStatus: CustomDomainStatus
  status: 'active' | 'suspended'
  /** Plano CONTRATADO (o que foi pago). */
  plan: TenantPlan
  /** Plano que VALE AGORA — inclui teste gratuito e período de graça. */
  effectivePlan: TenantPlan
  inTrial: boolean
  trialEndsAt: string | null
  pastDueSince: string | null
  planLabel: string
  onboardingCompleted: boolean
  /** Quando a loja foi publicada (null = ainda em rascunho). */
  goLiveAt: string | null
  /** Vitrine pública no ar (loja ativa + publicada). */
  live: boolean
  /** Respostas da descoberta do onboarding (para prefill/reexecução). */
  profile: StoreProfile
  /**
   * Idiomas da vitrine, para a tela de Configurações marcar as caixas.
   *
   * Diferente de `/tenants/current`, que serve o visitante: aqui vale a lista
   * como ela está para EDIÇÃO — com o idioma padrão sempre presente, porque é
   * ele que a URL sem prefixo responde.
   */
  locales: StoreLocales
  /** A plataforma tem credencial de IA para gerar textos da vitrine. */
  aiCopyEnabled: boolean
  limits: PlanLimits
  /** Consumo atual do plano (para a barra de uso no dashboard). */
  usage: { products: number; ordersThisMonth: number }
  referral: { code: string; referrals: number }
}

export interface BillingStatus {
  plan: TenantPlan
  effectivePlan: TenantPlan
  planLabel: string
  planActivatedAt: string | null
  limits: PlanLimits
  proPlanPrice: number
  prices: Record<TenantPlan, number>
  billingEnabled: boolean
  hasActiveSubscription: boolean
  /** Teste gratuito em andamento. */
  inTrial: boolean
  trialEndsAt: string | null
  /** Dias restantes do teste — calculado no servidor (render puro no cliente). */
  trialDaysLeft: number | null
  /** Cobrança falhando: dias restantes até o rebaixamento automático. */
  pastDueSince: string | null
  graceDaysLeft: number | null
}

export type BillingEventType =
  | 'subscription_activated'
  | 'payment_recovered'
  | 'payment_failed'
  | 'subscription_canceled'
  | 'downgraded'

/** Linha do histórico de cobrança da loja. */
export interface BillingEvent {
  id: string
  type: BillingEventType
  amountCents: number | null
  createdAt: string
}

/** Instruções de DNS para ativar o domínio próprio. */
export interface DomainInstructions {
  domain: string | null
  status?: CustomDomainStatus
  txt?: { name: string; value: string }
  cname?: { name: string; value: string }
  verifiedAt?: string | null
}

/** Tabela pública de planos (landing de vendas). */
export interface PublicPlans {
  proPlanPrice: number
  prices: Record<TenantPlan, number>
  plans: Record<TenantPlan, PlanLimits>
  labels: Record<TenantPlan, string>
}

// ——— Gestão de plataforma (superadmin) ———

export interface PlatformTenant {
  id: string
  name: string
  slug: string
  customDomain: string | null
  status: 'active' | 'suspended'
  plan: TenantPlan
  planActivatedAt: string | null
  onboardingCompleted: boolean
  createdAt: string
  stats: {
    products: number
    orders: number
    admins: number
    ordersThisMonth: number
  }
}

export interface PaginatedPlatformTenants {
  tenants: PlatformTenant[]
  total: number
  page: number
  limit: number
  pages: number
  summary: {
    tenants: number
    proTenants: number
    orders: number
    ordersThisMonth: number
    trials: number
    pastDue: number
    newLast30d: number
    mrrCents: number
  }
}

export interface PlatformTenantUser {
  id: string
  name: string
  email: string
  role: 'superadmin' | 'master' | 'gerente'
  createdAt: string
}

export interface TenantPurgeResult {
  tenantId: string
  slug: string
  /** Documentos removidos por coleção. */
  deleted: Record<string, number>
}

export interface PlatformTenantPatch {
  name?: string
  status?: 'active' | 'suspended'
  plan?: TenantPlan
  customDomain?: string
}

export interface ImpersonateResult {
  code: string
  storeUrl: string
}

/*
 * A normalização acontece na BORDA, uma vez, e não em cada tela que lê a loja.
 * Espalhada, bastaria um consumidor esquecer o fallback para a vitrine quebrar
 * por uma questão de idioma.
 */
function withLocales(store: StoreInfo): StoreInfo {
  return { ...store, locales: normalizeStoreLocales(store.locales) }
}

export class ApiTenantRepository {
  publicStats(): Promise<{ liveStores: number }> {
    return apiFetch('/tenants/public-stats')
  }
  /** Loja atual pelo host — usado pelo storefront (nome, slug). */
  async current(): Promise<StoreInfo> {
    return withLocales(await apiFetch<StoreInfo>('/tenants/current'))
  }

  /** Loja atual, cacheada por tenant (storefront). */
  async currentCached(host: string): Promise<StoreInfo> {
    return withLocales(
      await cachedGet<StoreInfo>('/tenants/current', host, storeTag(host)),
    )
  }

  /** Superadmin: obtém um token de suporte para entrar como uma loja. */
  impersonate(tenantId: string): Promise<ImpersonateResult> {
    return apiFetch<ImpersonateResult>(`/auth/admin/impersonate/${tenantId}`, {
      method: 'POST',
      auth: 'admin',
    })
  }

  /** Loja atual com plano e limites — painel admin. */
  me(): Promise<TenantMe> {
    return apiFetch<TenantMe>('/tenants/me', { auth: 'admin' })
  }

  updateMe(patch: {
    name?: string
    onboardingCompleted?: boolean
    profile?: StoreProfile
    /** Idiomas em que a vitrine responde — ver `StoreLocales`. */
    supportedLocales?: Locale[]
  }): Promise<TenantMe> {
    return apiFetch<TenantMe>('/tenants/me', {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    })
  }

  // ——— Go-live (gate de publicação da vitrine) ———

  /** Checklist de pré-voo + estado de publicação da loja. */
  goLiveStatus(): Promise<GoLiveStatus> {
    return apiFetch<GoLiveStatus>('/tenants/me/go-live', { auth: 'admin' })
  }

  /** Publica a loja (só passa quando o pré-voo obrigatório está cumprido). */
  publish(): Promise<GoLiveStatus> {
    return apiFetch<GoLiveStatus>('/tenants/me/go-live', {
      method: 'POST',
      auth: 'admin',
    })
  }

  /** Despublica a loja (volta a rascunho). */
  unpublish(): Promise<GoLiveStatus> {
    return apiFetch<GoLiveStatus>('/tenants/me/go-live', {
      method: 'DELETE',
      auth: 'admin',
    })
  }

  /** Gera título/subtítulo/tagline da vitrine por IA a partir do perfil. */
  generateOnboardingCopy(profile: StoreProfile): Promise<StoreCopy> {
    return apiFetch<StoreCopy>('/tenants/me/onboarding/copy', {
      method: 'POST',
      body: profile,
      auth: 'admin',
    })
  }

  // ——— Domínio próprio (posse comprovada por DNS) ———

  domainStatus(): Promise<DomainInstructions> {
    return apiFetch<DomainInstructions>('/tenants/me/domain', { auth: 'admin' })
  }

  requestDomain(domain: string): Promise<DomainInstructions> {
    return apiFetch<DomainInstructions>('/tenants/me/domain', {
      method: 'POST',
      body: { domain },
      auth: 'admin',
    })
  }

  verifyDomain(): Promise<DomainInstructions> {
    return apiFetch<DomainInstructions>('/tenants/me/domain/verify', {
      method: 'POST',
      auth: 'admin',
    })
  }

  async removeDomain(): Promise<void> {
    await apiFetch('/tenants/me/domain', { method: 'DELETE', auth: 'admin' })
  }

  async billingHistory(): Promise<BillingEvent[]> {
    const { events } = await apiFetch<{ events: BillingEvent[] }>(
      '/billing/history',
      { auth: 'admin' },
    )
    return events
  }

  billingStatus(): Promise<BillingStatus> {
    return apiFetch<BillingStatus>('/billing/status', { auth: 'admin' })
  }

  /** Planos e preços públicos — landing de vendas. */
  publicPlans(): Promise<PublicPlans> {
    return apiFetch<PublicPlans>('/billing/plans')
  }

  /** Inicia o upgrade: retorna a URL do checkout de assinatura do MP. */
  upgrade(
    plan: Exclude<TenantPlan, 'free'>,
  ): Promise<{ checkoutUrl?: string; changed?: boolean }> {
    return apiFetch<{ checkoutUrl?: string; changed?: boolean }>(
      '/billing/upgrade',
      {
        method: 'POST',
        body: { plan },
        auth: 'admin',
      },
    )
  }

  /** Cancela a assinatura Profissional (downgrade imediato). */
  async cancelSubscription(): Promise<void> {
    await apiFetch('/billing/cancel', { method: 'POST', auth: 'admin' })
  }

  // ——— Plataforma (superadmin) ———

  listTenantsPaginated(
    page = 1,
    limit = 20,
  ): Promise<PaginatedPlatformTenants> {
    return apiFetch<PaginatedPlatformTenants>('/tenants', {
      auth: 'admin',
      query: { page, limit },
    })
  }

  updateTenant(
    id: string,
    patch: PlatformTenantPatch,
  ): Promise<PlatformTenant> {
    return apiFetch<PlatformTenant>(`/tenants/${id}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    })
  }

  /**
   * Exclusão definitiva de uma loja e todos os seus dados no banco. A API
   * exige a loja suspensa e o slug exato em `confirm`. Devolve as contagens
   * removidas por coleção. NÃO remove os uploads — a orquestração (rota de
   * plataforma) faz isso em seguida via storage.
   */
  purgeTenant(id: string, confirm: string): Promise<TenantPurgeResult> {
    return apiFetch<TenantPurgeResult>(`/tenants/${id}`, {
      method: 'DELETE',
      auth: 'admin',
      query: { confirm },
    })
  }

  async listTenantUsers(id: string): Promise<PlatformTenantUser[]> {
    const { users } = await apiFetch<{ users: PlatformTenantUser[] }>(
      `/tenants/${id}/users`,
      { auth: 'admin' },
    )
    return users
  }

  async resetTenantUserPassword(
    tenantId: string,
    userId: string,
    password: string,
  ): Promise<void> {
    await apiFetch(`/tenants/${tenantId}/users/${userId}/password`, {
      method: 'PATCH',
      body: { password },
      auth: 'admin',
    })
  }

  signup(data: {
    storeName: string
    slug: string
    adminName: string
    email: string
    password: string
    personality?: StoreProfile['personality']
    referralCode?: string
  }): Promise<{ tenant: StoreInfo; loginCode: string | null }> {
    return apiFetch<{ tenant: StoreInfo; loginCode: string | null }>('/tenants/signup', {
      method: 'POST',
      body: data,
    })
  }
}
