import { apiFetch } from '@/lib/api/client'

/** Dados públicos da loja atual (resolvida pelo host da request). */
export interface StoreInfo {
  name: string
  slug: string
}

export type TenantPlan = 'free' | 'pro'

export interface PlanLimits {
  maxProducts: number | null
  maxImagesPerProduct: number
  allowPaymentGateway: boolean
  allowCustomDomain: boolean
}

/** Visão do próprio tenant no painel admin. */
export interface TenantMe {
  id: string
  name: string
  slug: string
  customDomain: string | null
  status: 'active' | 'suspended'
  plan: TenantPlan
  planLabel: string
  onboardingCompleted: boolean
  limits: PlanLimits
}

export interface BillingStatus {
  plan: TenantPlan
  planLabel: string
  planActivatedAt: string | null
  limits: PlanLimits
  proPlanPrice: number
  billingEnabled: boolean
  hasActiveSubscription: boolean
}

export class ApiTenantRepository {
  /** Loja atual pelo host — usado pelo storefront (nome, slug). */
  current(): Promise<StoreInfo> {
    return apiFetch<StoreInfo>('/tenants/current')
  }

  /** Loja atual com plano e limites — painel admin. */
  me(): Promise<TenantMe> {
    return apiFetch<TenantMe>('/tenants/me', { auth: 'admin' })
  }

  updateMe(patch: {
    name?: string
    customDomain?: string
    onboardingCompleted?: boolean
  }): Promise<TenantMe> {
    return apiFetch<TenantMe>('/tenants/me', {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    })
  }

  billingStatus(): Promise<BillingStatus> {
    return apiFetch<BillingStatus>('/billing/status', { auth: 'admin' })
  }

  /** Inicia o upgrade: retorna a URL do checkout de assinatura do MP. */
  upgrade(): Promise<{ checkoutUrl: string }> {
    return apiFetch<{ checkoutUrl: string }>('/billing/upgrade', {
      method: 'POST',
      auth: 'admin',
    })
  }

  signup(data: {
    storeName: string
    slug: string
    adminName: string
    email: string
    password: string
  }): Promise<{ tenant: StoreInfo }> {
    return apiFetch<{ tenant: StoreInfo }>('/tenants/signup', {
      method: 'POST',
      body: data,
    })
  }
}
