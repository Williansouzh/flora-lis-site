import type { FulfillmentState } from './schemas/fulfillment.schema';

/**
 * Tradução entre os dois eixos enquanto o `Order` continua sendo a leitura
 * oficial (D-006). Fica aqui, e não em cada lado, para que venda e execução
 * não passem a discordar por causa de dois mapas parecidos.
 */
export const FULFILLMENT_STATE_BY_ORDER_STATUS: Record<
  string,
  FulfillmentState | undefined
> = {
  em_preparo: 'scheduled',
  em_entrega: 'out_for_delivery',
  entregue: 'delivered',
  cancelado: 'cancelled',
};

/** O caminho inverso: o que a execução significa para o pedido. */
export const ORDER_STATUS_BY_FULFILLMENT_STATE: Record<
  string,
  'em_entrega' | 'entregue' | undefined
> = {
  out_for_delivery: 'em_entrega',
  delivered: 'entregue',
};
