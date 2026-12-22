import type { GiftCardTemplateSnapshot } from './gift-card'
import type { OrderExtraField } from './order-fields'

export interface OrderItem {
  productId: string
  name: string
  /** Variação escolhida (ex.: "M"). null/ausente = produto sem variação. */
  variantLabel?: string | null
  variantId?: string | null
  sku?: string | null
  unitPrice: number // centavos
  unitCost?: number // centavos (custo congelado na venda)
  quantity: number
  pricingSnapshot?: {
    pricingVersion: 'order-item-price/v1'
    listUnitPrice: number
    unitPrice: number
  } | null
  compositionSnapshot?: {
    templateId: string
    versionId: string
    version: number
    lines: Array<{
      inventoryItemId: string
      quantity: number
      unit: string
      expectedWastePercent: number
      required: boolean
      flexibleGroup: string | null
    }>
  } | null
}

export interface DeliveryAddress {
  recipientName: string
  street: string
  number: string
  complement?: string
  neighborhood: string
  city: string
  state: string
  zipCode: string
  deliveryNotes?: string
}

export const DELIVERY_METHODS = ['entrega', 'retirada'] as const
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number]

export const DELIVERY_TIME_WINDOWS = ['manha', 'tarde', 'noite'] as const
export type DeliveryTimeWindow = (typeof DELIVERY_TIME_WINDOWS)[number]
/*
 * Os rótulos destes enums vivem no catálogo (`orders.deliveryWindow.*`,
 * `orders.status.*`, `orders.payment.*`) e NÃO aqui. Os valores continuam
 * sendo os identificadores persistidos — são chaves opacas, não texto, e
 * renomeá-los exigiria migrar os pedidos de todas as lojas para ganho zero.
 *
 * Vocabulário compartilhado entre painel, vitrine e recibo: "Em preparo"
 * significa o mesmo para o lojista e para quem comprou.
 */

export interface PickupSnapshot {
  pointId: string
  name: string
  address: string
}

export interface GiftCard {
  message: string
  from?: string
  to?: string
  /** Cópia do modelo escolhido no checkout. Ausente = cartão só com texto. */
  template?: GiftCardTemplateSnapshot | null
}

export const ORDER_STATUSES = [
  'pendente',
  'confirmado',
  'em_preparo',
  'em_entrega',
  'entregue',
  'cancelado',
] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const PAYMENT_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]
export type PaymentRail = 'mercadopago' | 'pix_offline'
export type PaymentInitializationStatus =
  | 'pending'
  | 'processing'
  | 'ready'
  | 'failed'
export const REFUND_STATUSES = [
  'not_required',
  'processing',
  'refunded',
  'failed',
] as const
export type RefundStatus = (typeof REFUND_STATUSES)[number]
export type PaymentReconciliationIssue =
  | 'approved_after_order_cancelled'
  | 'payment_failed_after_fulfillment_started'
  | 'refund_failed'
  | 'refund_completed_order_not_cancelled'
  | 'payment_initialization_failed'

export const ORDER_ORIGINS = ['online', 'pdv'] as const
export type OrderOrigin = (typeof ORDER_ORIGINS)[number]

export const POS_PAYMENT_METHODS = [
  'dinheiro',
  'pix',
  'cartao_debito',
  'cartao_credito',
  'outro',
] as const
export type PosPaymentMethod = (typeof POS_PAYMENT_METHODS)[number]

export interface OrderPayment {
  method: PosPaymentMethod
  amount: number
}

export const RESOLUTION_TYPES = ['refund', 'substitution'] as const
export type ResolutionType = (typeof RESOLUTION_TYPES)[number]
export type RefundMethod = 'gateway' | 'manual'

/** Item afetado por uma resolução (devolvido, ou o substituto que entrou). */
export interface ResolutionItem {
  productId: string
  name: string
  quantity: number
}

/** Um ajuste pós-venda registrado no pedido (devolução ou substituição). */
export interface OrderResolution {
  type: ResolutionType
  reason: string
  amount: number
  method?: RefundMethod | null
  gatewayRefundId?: string | null
  items: ResolutionItem[]
  substitute?: ResolutionItem | null
  restocked: boolean
  createdBy?: string
  createdAt: string
}

export const BOUQUET_PREVIEW_STATES = [
  'awaiting',
  'approved',
  'changes_requested',
  'expired',
  'released',
  'replaced',
] as const
export type BouquetPreviewState = (typeof BOUQUET_PREVIEW_STATES)[number]
export type BouquetTimeoutAction = 'ship' | 'hold'

/**
 * Uma rodada de aprovação do buquê pronto: a foto que a loja manda antes de
 * despachar. A última do array é a vigente (ver `bouquet-approval.rules` na API).
 */
export interface BouquetPreview {
  id?: string
  _id?: string
  photoUrl: string
  storeNote: string
  state: BouquetPreviewState
  sentAt: string
  expiresAt: string
  onTimeout: BouquetTimeoutAction
  customerComment: string
  decidedAt?: string | null
  decidedBy?: string
}

/** Frete nacional do pedido (Melhor Envio ou "a combinar"). Valores em centavos. */
export interface OrderShipping {
  /** `melhor_envio` ou `fallback` (frete a combinar). */
  provider: string
  serviceId: string
  serviceName: string
  carrier: string
  price: number
  carrierDays: number
  estimatedDays: number
  /** Texto pronto para exibir ("Melhor Envio · PAC" / "Frete a combinar"). */
  label: string
  /** Vazio = sem etiqueta; `carted`, `purchased`, `generated` ou `cancelled`. */
  labelStatus: string
  trackingCode: string
  /** Só no painel (tem o endereço do destinatário): página de impressão da etiqueta. */
  labelUrl?: string
}

export interface Order {
  id: string
  snapshotVersion?: 'legacy' | 'order-snapshot/v1'
  promiseSnapshotVersion?: string | null
  items: OrderItem[]
  subtotal: number
  discount: number
  total: number
  customerName: string
  customerPhone: string
  deliveryMethod: DeliveryMethod
  /** Presente quando `deliveryMethod === 'entrega'`. */
  address?: DeliveryAddress | null
  /** Presente quando `deliveryMethod === 'retirada'`. */
  pickupPoint?: PickupSnapshot | null
  giftCard?: GiftCard | null
  giftCardFee?: number
  /**
   * Respostas dos campos extras que a loja pedia NO MOMENTO da venda, com o
   * rótulo congelado — ver `types/order-fields.ts`.
   */
  extraFields?: OrderExtraField[]
  deliveryFee?: number
  /** Presente quando o cliente escolheu frete nacional no checkout. */
  shipping?: OrderShipping | null
  customerEmail?: string | null
  deliveryDate?: string | null
  deliveryTimeWindow?: DeliveryTimeWindow | null
  paymentMethod: 'pix' | 'cartao'
  /** BR Code PIX ("copia e cola") com o valor já embutido. */
  pixCode?: string
  /** ID do pagamento no gateway externo (ex: Mercado Pago). */
  gatewayPaymentId?: string | null
  /** Estado financeiro, independente do andamento da entrega. */
  paymentStatus?: PaymentStatus
  paymentRail?: PaymentRail | null
  paymentInitializationStatus?: PaymentInitializationStatus
  paymentInitializationAttempts?: number
  paymentInitializationNextAttemptAt?: string | null
  paymentInitializationLastError?: string
  paymentFallbackUsed?: boolean
  refundStatus?: RefundStatus
  gatewayRefundId?: string | null
  refundAttempts?: number
  refundRequestedAt?: string | null
  refundCompletedAt?: string | null
  refundNextAttemptAt?: string | null
  refundLastError?: string
  paymentReconciliationIssue?: PaymentReconciliationIssue | null
  /** Total já reembolsado (parcial + integral), em centavos. */
  refundedAmount?: number
  /** Histórico de devoluções e substituições pós-venda. */
  resolutions?: OrderResolution[]
  /** Rodadas de aprovação do buquê pronto; a última é a vigente. */
  bouquetPreviews?: BouquetPreview[]
  /** Canal de origem: vitrine online ou PDV de balcão. */
  origin?: OrderOrigin
  /** Operador que registrou a venda no PDV. */
  operatorId?: string | null
  /** Formas de pagamento do PDV (pagamento dividido). */
  payments?: OrderPayment[]
  fiscal?: {
    docType: 'nfce' | 'nfe'
    buyerCnpj?: string
    status: 'nao_fiscal' | 'pendente' | 'autorizada' | 'rejeitada' | 'cancelada'
    chave?: string
    numero?: string
    serie?: string
    protocolo?: string
    danfeUrl?: string
    /** O XML autorizado já está guardado e pode ser baixado. */
    hasXml?: boolean
    providerId?: string
    lastError?: string
    requestedAt?: string | null
    authorizedAt?: string | null
  }
  status: OrderStatus
  accessToken?: string
  createdAt: string
}

export type OrderInput = Omit<Order, 'id' | 'status' | 'createdAt'>
