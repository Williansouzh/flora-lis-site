import type { ProductCategory } from './product'

/**
 * Contratos do programa de fidelidade na vitrine. Todo valor monetário está em
 * CENTAVOS, como no resto do sistema.
 */

export interface LoyaltyTier {
  key: string
  name: string
  minOrders: number
  minFlowerKinds: number
  minSpent: number
  discountPercent: number
  freeShipping: boolean
}

export interface LoyaltyAccountSummary {
  id: string
  email: string
  name: string
  optInAt: string | null
  pointsBalance: number
  cashbackBalance: number
  totalSpent: number
  ordersCount: number
  /** Categorias distintas já compradas — as flores do jardim. */
  flowerKinds: string[]
  referralCode: string
}

export interface LoyaltyWallet {
  enabled: boolean
  participating: boolean
  account: LoyaltyAccountSummary
  tier: {
    current: LoyaltyTier | null
    next: LoyaltyTier | null
    /** 0–1: fração do caminho até o próximo nível. */
    progress: number
    missing: { orders: number; flowerKinds: number; spent: number }
  }
  redeemable: {
    cashbackCents: number
    cashbackMinRedemption: number
    maxCashbackPercentOfOrder: number
    pointsMinRedemption: number
    pointCentsValue: number
  }
  expiring: {
    cashback: { amount: number; expiresAt: string } | null
    points: { amount: number; expiresAt: string } | null
  }
}

export interface LoyaltyEntry {
  id: string
  kind: 'points' | 'cashback'
  amount: number
  reason:
    | 'order_earned'
    | 'review_approved'
    | 'referral'
    | 'signup_bonus'
    | 'redeemed'
    | 'reversed'
    | 'expired'
    | 'admin_adjustment'
  description: string
  expiresAt: string | null
  createdAt: string
}

export const LOYALTY_REASON_LABELS: Record<LoyaltyEntry['reason'], string> = {
  order_earned: 'Compra',
  review_approved: 'Avaliação',
  referral: 'Indicação',
  signup_bonus: 'Boas-vindas',
  redeemed: 'Usado no pedido',
  reversed: 'Estorno',
  expired: 'Expirado',
  admin_adjustment: 'Ajuste da loja',
}

/**
 * A flor que representa cada categoria no jardim.
 *
 * O mapeamento vive no FRONTEND e a API guarda só o id da categoria: assim a
 * loja pode renomear "Buquês" sem que o jardim de ninguém mude de desenho, e
 * uma categoria nova aparece como flor genérica em vez de quebrar a tela.
 */
export type FlowerKind =
  | 'rosa'
  | 'girassol'
  | 'orquidea'
  | 'lavanda'
  | 'lirio'
  | 'suculenta'

export const CATEGORY_FLOWERS: Record<ProductCategory | string, FlowerKind> = {
  romance: 'rosa',
  buques: 'girassol',
  eventos: 'orquidea',
  presentes: 'lavanda',
  cartoes: 'suculenta',
}

export const FLOWER_LABELS: Record<FlowerKind, string> = {
  rosa: 'Rosa',
  girassol: 'Girassol',
  orquidea: 'Orquídea',
  lavanda: 'Lavanda',
  lirio: 'Lírio',
  suculenta: 'Suculenta',
}

export function flowerFor(categoryId: string): FlowerKind {
  return CATEGORY_FLOWERS[categoryId] ?? 'lavanda'
}
