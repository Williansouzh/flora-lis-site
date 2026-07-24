import { ORDER_STATUSES, type Order, type OrderStatus } from '@/types/order'

/*
 * Cor por status, e não por estética. O lojista escaneia esta lista dezenas de
 * vezes por dia: o que exige AÇÃO dele (pendente, em preparo) puxa atenção; o
 * que já terminou (entregue) recua; cancelado usa o tom de erro.
 */
export const STATUS_VARIANT: Record<
  OrderStatus,
  'rosa' | 'dourado' | 'vinho' | 'neutral' | 'esgotado' | 'sucesso' | 'alerta' | 'perigo'
> = {
  pendente: 'alerta',
  confirmado: 'rosa',
  em_preparo: 'vinho',
  em_entrega: 'dourado',
  entregue: 'sucesso',
  cancelado: 'perigo',
}

/**
 * Próximo passo natural de cada status. É o que vira o botão PRIMÁRIO do card.
 *
 * Antes havia um <select> de status solto ao lado de cada pedido: um clique
 * torto mudava o estado de um pedido real, sem confirmação e sem desfazer.
 * Agora o caminho comum é um botão explícito ("Marcar em preparo"), e mudar
 * para qualquer outro estado exige abrir o pedido.
 */
export const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  pendente: 'confirmado',
  confirmado: 'em_preparo',
  em_preparo: 'em_entrega',
  em_entrega: 'entregue',
}

export const NEXT_LABEL: Partial<Record<OrderStatus, string>> = {
  pendente: 'Confirmar',
  confirmado: 'Marcar em preparo',
  em_preparo: 'Saiu para entrega',
  em_entrega: 'Marcar entregue',
}

export function allowedManualStatuses(current: OrderStatus): OrderStatus[] {
  if (current === 'cancelado' || current === 'entregue') return [current]
  const currentIndex = ORDER_STATUSES.indexOf(current)
  return ORDER_STATUSES.filter(
    (status, index) =>
      status === 'cancelado' ||
      status === current ||
      (status !== 'pendente' && index > currentIndex),
  )
}

export function cancelConfirmation(order: Order): string {
  if (
    order.paymentStatus === 'approved' &&
    order.refundStatus !== 'refunded'
  ) {
    return `Cancelar o pedido de ${order.customerName}? O reembolso integral será solicitado ao Mercado Pago. O estoque só voltará depois da confirmação do gateway.`
  }
  return `Cancelar o pedido de ${order.customerName}? O estoque dos itens volta para o catálogo.`
}

/**
 * Data de entrega em dd/mm.
 *
 * `deliveryDate` chega como ISO completo do banco, mas o DTO aceita também
 * "AAAA-MM-DD" do checkout — concatenar hora numa string que já tem hora
 * produzia Invalid Date. Aqui a string é normalizada antes do parse, e um
 * valor irreconhecível vira "sem data" em vez de quebrar o card.
 */
export function formatDeliveryDate(raw?: string | null): string {
  if (!raw) return 'sem data'
  // Data pura (sem hora) é lida ao meio-dia para não escorregar de fuso.
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00` : raw
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'sem data'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/** Só dígitos, para o link do WhatsApp. */
export const waLink = (phone: string) =>
  `https://wa.me/${phone.replace(/\D/g, '').replace(/^(?!55)/, '55')}`
