import type { OrderStatus } from './schemas/order.schema';

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pendente: 'Pendente',
  confirmado: 'Confirmado',
  em_preparo: 'Em preparo',
  em_entrega: 'Em entrega',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

const ORDER_STATUS_RANK: Partial<Record<OrderStatus, number>> = {
  pendente: 0,
  confirmado: 1,
  em_preparo: 2,
  em_entrega: 3,
  entregue: 4,
};

/**
 * Fontes permitidas para uma transição. Avanços podem pular etapas (a operação
 * real nem sempre registra cada clique), mas nunca voltam no tempo.
 */
export function allowedSourcesFor(target: OrderStatus): OrderStatus[] {
  if (target === 'cancelado') {
    return ['pendente', 'confirmado', 'em_preparo', 'em_entrega'];
  }
  const targetRank = ORDER_STATUS_RANK[target];
  if (targetRank == null) return [];
  return (Object.entries(ORDER_STATUS_RANK) as [OrderStatus, number][])
    .filter(([, rank]) => rank < targetRank)
    .map(([status]) => status);
}
