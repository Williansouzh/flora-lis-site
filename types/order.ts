export interface OrderItem {
  productId: string
  name: string
  unitPrice: number // centavos
  unitCost?: number // centavos (custo congelado na venda)
  quantity: number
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

export interface PickupSnapshot {
  pointId: string
  name: string
  address: string
}

export interface GiftCard {
  message: string
  from?: string
  to?: string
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

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pendente: 'Pendente',
  confirmado: 'Confirmado',
  em_preparo: 'Em preparo',
  em_entrega: 'Em entrega',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
}

export interface Order {
  id: string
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
  deliveryFee?: number
  customerEmail?: string | null
  deliveryDate?: string
  paymentMethod: 'pix'
  /** BR Code PIX ("copia e cola") com o valor já embutido. */
  pixCode?: string
  status: OrderStatus
  createdAt: string
}

export type OrderInput = Omit<Order, 'id' | 'status' | 'createdAt'>
