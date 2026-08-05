import { apiFetch } from '@/lib/api/client'
import type { LoyaltyEntry, LoyaltyWallet } from '@/types/loyalty'

/**
 * Acesso à carteira do cliente. Todas as rotas exigem sessão de CLIENTE — a
 * API não expõe saldo por e-mail de propósito (seria enumeração de clientes da
 * loja, e com o resgate viraria gasto do saldo alheio).
 */
export class ApiLoyaltyRepository {
  /** Carteira, nível e jardim. `null` quando a loja não usa o programa. */
  async me(): Promise<LoyaltyWallet | null> {
    try {
      return await apiFetch<LoyaltyWallet>('/loyalty/me', { auth: 'customer' })
    } catch {
      // Programa fora do plano, loja sem fidelidade ou sessão expirada: a
      // área do cliente segue funcionando sem a seção.
      return null
    }
  }

  async statement(page = 1, limit = 20): Promise<LoyaltyEntry[]> {
    try {
      const { entries } = await apiFetch<{ entries: LoyaltyEntry[] }>(
        `/loyalty/me/statement?page=${page}&limit=${limit}`,
        { auth: 'customer' },
      )
      return entries
    } catch {
      return []
    }
  }

  async optIn(): Promise<void> {
    await apiFetch('/loyalty/me/opt-in', { method: 'POST', auth: 'customer' })
  }

  async optOut(): Promise<void> {
    await apiFetch('/loyalty/me/opt-out', { method: 'POST', auth: 'customer' })
  }
}

export const loyaltyRepository = new ApiLoyaltyRepository()
