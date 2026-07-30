import { apiFetch } from '@/lib/api/client'

export type CashMovementType = 'sangria' | 'suprimento'

export interface CashMovement {
  type: CashMovementType
  amount: number
  reason: string
  at: string
  by: string
}

export interface CashSession {
  id: string
  operatorId: string
  operatorName: string
  openingFloat: number
  movements: CashMovement[]
  status: 'open' | 'closed'
  openedAt: string
  closedAt: string | null
  countedCash: number | null
  expectedCash: number | null
  difference: number | null
  /** Presente nas respostas de sessão aberta: derivados ao vivo. */
  cashSales?: number
}

export interface ClosedCashSessions {
  items: CashSession[]
  total: number
}

/** Controle de caixa do PDV (leitura/escrita via API admin). */
export class ApiCashSessionRepository {
  async current(): Promise<CashSession | null> {
    const res = await apiFetch<CashSession | { session: null }>(
      '/cash-sessions/current',
      { auth: 'admin' },
    )
    return 'id' in res ? res : null
  }

  open(openingFloat: number): Promise<CashSession> {
    return apiFetch<CashSession>('/cash-sessions/open', {
      method: 'POST',
      body: { openingFloat },
      auth: 'admin',
    })
  }

  movement(body: {
    type: CashMovementType
    amount: number
    reason?: string
  }): Promise<CashSession> {
    return apiFetch<CashSession>('/cash-sessions/movement', {
      method: 'POST',
      body,
      auth: 'admin',
    })
  }

  close(countedCash: number): Promise<CashSession> {
    return apiFetch<CashSession>('/cash-sessions/close', {
      method: 'POST',
      body: { countedCash },
      auth: 'admin',
    })
  }

  listClosed(page = 1, limit = 20): Promise<ClosedCashSessions> {
    return apiFetch<ClosedCashSessions>('/cash-sessions', {
      auth: 'admin',
      query: { page: String(page), limit: String(limit) },
    })
  }
}
