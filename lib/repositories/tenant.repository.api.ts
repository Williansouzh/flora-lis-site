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
  /** Consumo atual do plano (para a barra de uso no dashboard). */
  usage: { products: number }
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

/** Tabela pública de planos (landing de vendas). */
export interface PublicPlans {
  proPlanPrice: number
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
  stats: { products: number; orders: number; admins: number }
}

export interface PlatformTenantUser {
  id: string
  name: string
  email: string
  role: 'superadmin' | 'master' | 'gerente'
  createdAt: string
}

export interface PlatformTenantPatch {
  name?: string
  status?: 'active' | 'suspended'
  plan?: TenantPlan
  customDomain?: string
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

  /** Planos e preços públicos — landing de vendas. */
  publicPlans(): Promise<PublicPlans> {
    return apiFetch<PublicPlans>('/billing/plans')
  }

  /** Inicia o upgrade: retorna a URL do checkout de assinatura do MP. */
  upgrade(): Promise<{ checkoutUrl: string }> {
    return apiFetch<{ checkoutUrl: string }>('/billing/upgrade', {
      method: 'POST',
      auth: 'admin',
    })
  }

  /** Cancela a assinatura Profissional (downgrade imediato). */
  async cancelSubscription(): Promise<void> {
    await apiFetch('/billing/cancel', { method: 'POST', auth: 'admin' })
  }

  // ——— Plataforma (superadmin) ———

  listAllTenants(): Promise<PlatformTenant[]> {
    return apiFetch<PlatformTenant[]>('/tenants', { auth: 'admin' })
  }

  updateTenant(id: string, patch: PlatformTenantPatch): Promise<PlatformTenant> {
    return apiFetch<PlatformTenant>(`/tenants/${id}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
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
  }): Promise<{ tenant: StoreInfo }> {
    return apiFetch<{ tenant: StoreInfo }>('/tenants/signup', {
      method: 'POST',
      body: data,
    })
  }
}
