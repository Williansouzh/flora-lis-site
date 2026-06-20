export interface OrderItem {
  productId: string
  name: string
  unitPrice: number // centavos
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
  address: DeliveryAddress
  deliveryDate?: string
  paymentMethod: 'pix'
  status: OrderStatus
  createdAt: string
}

export type OrderInput = Omit<Order, 'id' | 'status' | 'createdAt'>
