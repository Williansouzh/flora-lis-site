import { ORDER_STATUSES, type Order, type OrderStatus } from '@/types/order'
import {
  FALLBACK_FORMAT_CONTEXT,
  type FormatContext,
} from '@/lib/i18n/format-context'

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

/*
 * O RÓTULO da próxima ação vive no catálogo (`admin.orders.actions.<status>`).
 * Aqui fica só a regra de qual status vem depois (NEXT_STATUS acima) — a
 * decisão de negócio, que não muda com o idioma.
 */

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

/**
 * QUAL aviso de cancelamento se aplica — não o texto dele.
 *
 * A distinção é de negócio: um pedido já pago dispara reembolso no gateway e
 * o estoque só volta depois da confirmação, o que o lojista precisa saber
 * ANTES de confirmar. Devolver a chave em vez da frase mantém essa regra aqui
 * e o texto no catálogo, onde ele pode ser traduzido e revisado.
 */
export function cancelConfirmationKey(
  order: Order,
): 'withRefund' | 'plain' {
  return order.paymentStatus === 'approved' && order.refundStatus !== 'refunded'
    ? 'withRefund'
    : 'plain'
}

/**
 * Data de entrega em dd/mm.
 *
 * `deliveryDate` chega como ISO completo do banco, mas o DTO aceita também
 * "AAAA-MM-DD" do checkout — concatenar hora numa string que já tem hora
 * produzia Invalid Date. Aqui a string é normalizada antes do parse, e um
 * valor irreconhecível vira "sem data" em vez de quebrar o card.
 */
export function formatDeliveryDate(
  raw: string | null | undefined,
  ctx: FormatContext = FALLBACK_FORMAT_CONTEXT,
): string | null {
  if (!raw) return null
  // Data pura (sem hora) é lida ao meio-dia para não escorregar de fuso.
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00` : raw
  const d = new Date(iso)
  // `null` em vez de "sem data": quem chama decide como dizer isso no idioma
  // do leitor. Antes a frase em português vinha embutida no formatador.
  if (Number.isNaN(d.getTime())) return null
  return new Intl.DateTimeFormat(ctx.locale, {
    day: '2-digit',
    month: '2-digit',
    timeZone: ctx.timeZone,
  }).format(d)
}

/** Só dígitos, para o link do WhatsApp. */
export const waLink = (phone: string) =>
  `https://wa.me/${phone.replace(/\D/g, '').replace(/^(?!55)/, '55')}`
