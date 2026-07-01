import { apiFetch } from '@/lib/api/client'

export interface Coupon {
  id: string
  code: string
  type: 'percent' | 'fixed'
  value: number
  minOrder: number
  maxUses: number | null
  usedCount: number
  expiresAt: string | null
  isActive: boolean
}

export interface CreateCouponInput {
  code: string
  type: 'percent' | 'fixed'
  value: number
  minOrder?: number
  maxUses?: number | null
  expiresAt?: string | null
}

export interface UpdateCouponInput {
  value?: number
  isActive?: boolean
  minOrder?: number
  maxUses?: number | null
  expiresAt?: string | null
}

export interface PaginatedCoupons {
  coupons: Coupon[]
  total: number
  page: number
  limit: number
  pages: number
}

export class ApiCouponRepository {
  async findAll(): Promise<Coupon[]> {
    const { coupons } = await apiFetch<{ coupons: Coupon[] }>('/coupons', { auth: 'admin' })
    return coupons
  }

  /** Página de cupons (admin). */
  async findAllPaginated(page = 1, limit = 20): Promise<PaginatedCoupons> {
    return apiFetch<PaginatedCoupons>('/coupons', {
      auth: 'admin',
      query: { page, limit },
    })
  }

  async create(data: CreateCouponInput): Promise<Coupon> {
    const { coupon } = await apiFetch<{ coupon: Coupon }>('/coupons', {
      method: 'POST',
      body: data,
      auth: 'admin',
    })
    return coupon
  }

  async update(id: string, data: UpdateCouponInput): Promise<Coupon> {
    const { coupon } = await apiFetch<{ coupon: Coupon }>(`/coupons/${id}`, {
      method: 'PUT',
      body: data,
      auth: 'admin',
    })
    return coupon
  }

  async remove(id: string): Promise<void> {
    await apiFetch(`/coupons/${id}`, { method: 'DELETE', auth: 'admin' })
  }

  async validate(code: string, subtotal: number): Promise<{ coupon: Pick<Coupon, 'code' | 'type' | 'value'>; discountAmount: number }> {
    return apiFetch(`/coupons/validate?code=${encodeURIComponent(code)}&subtotal=${subtotal}`)
  }
}
