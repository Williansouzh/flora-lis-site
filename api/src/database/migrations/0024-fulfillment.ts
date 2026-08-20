import { Types } from 'mongoose';
import type { Migration } from './types';

interface LegacyOrder {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  status?: unknown;
  deliveryMethod?: unknown;
  deliveryDate?: unknown;
  deliveryTimeWindow?: unknown;
  deliveryFee?: unknown;
  origin?: unknown;
  items?: { productId?: unknown; name?: unknown; quantity?: unknown }[];
}

/** O status atual do pedido diz em que ponto a execução já está. */
const STATE_BY_STATUS: Record<string, string> = {
  pendente: 'unassigned',
  confirmado: 'unassigned',
  em_preparo: 'scheduled',
  em_entrega: 'out_for_delivery',
  entregue: 'delivered',
  cancelado: 'cancelled',
};

/**
 * Cria a execução dos pedidos existentes a partir do que o `Order` já dizia.
 *
 * Nenhum campo do pedido é alterado: o backfill só materializa o eixo que
 * estava implícito no status. Pedido de balcão fica de fora — venda de PDV não
 * tem execução a acompanhar.
 */
const migration: Migration = {
  id: '0024-fulfillment',
  description:
    'Cria fulfillment para pedidos existentes mapeando o status, sem alterar o Order.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const fulfillments = db.collection('fulfillments');
    await fulfillments.createIndex(
      { tenantId: 1, orderId: 1 },
      { unique: true, name: 'tenantId_1_orderId_1' },
    );
    await fulfillments.createIndex({ tenantId: 1, state: 1, scheduledFor: 1 });

    const tasks = db.collection('deliverytasks');
    await tasks.createIndex({ tenantId: 1, fulfillmentId: 1, createdAt: -1 });
    await tasks.createIndex({ tenantId: 1, state: 1, createdAt: -1 });

    const orders = db.collection<LegacyOrder>('orders');
    let created = 0;
    for await (const order of orders.find({ origin: { $ne: 'pdv' } })) {
      const status = typeof order.status === 'string' ? order.status : 'pendente';
      const state = STATE_BY_STATUS[status] ?? 'unassigned';
      const method =
        order.deliveryMethod === 'retirada' ? 'retirada' : 'entrega';
      const date =
        typeof order.deliveryDate === 'string' ? order.deliveryDate : null;
      const now = new Date();

      const result = await fulfillments.updateOne(
        { tenantId: order.tenantId, orderId: order._id },
        {
          $setOnInsert: {
            tenantId: order.tenantId,
            orderId: order._id,
            method,
            state,
            version: 0,
            lines: (order.items ?? []).map((item) => ({
              productId: String(item.productId ?? ''),
              name: typeof item.name === 'string' ? item.name : 'Item',
              quantity:
                typeof item.quantity === 'number' && item.quantity > 0
                  ? item.quantity
                  : 1,
            })),
            promise: {
              date,
              window:
                typeof order.deliveryTimeWindow === 'string'
                  ? order.deliveryTimeWindow
                  : null,
              zoneName: null,
              fee: typeof order.deliveryFee === 'number' ? order.deliveryFee : 0,
            },
            scheduledFor: date ? new Date(`${date}T00:00:00.000Z`) : null,
            // Sem inventar carimbo: só a data que o pedido já registrava.
            dispatchedAt: null,
            deliveredAt: null,
            failureReason: '',
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true },
      );
      if (result.upsertedCount) created += 1;
    }

    log(
      `fulfillments: ${created} execução(ões) criada(s) a partir do status atual; Order não foi alterado.`,
    );
  },
};

export default migration;
