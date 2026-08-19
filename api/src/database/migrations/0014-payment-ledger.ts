import { Types } from 'mongoose';
import type { Migration } from './types';

interface LegacyOrder {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  total?: unknown;
  origin?: unknown;
  paymentRail?: unknown;
  paymentStatus?: unknown;
  gatewayPaymentId?: unknown;
  pixCode?: unknown;
  refundStatus?: unknown;
  refundedAmount?: unknown;
  createdAt?: Date;
}

type IntentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'refunded';

/**
 * Trilho comprovável a partir da própria projeção: referência do gateway ou
 * instrução Pix da loja. Sem nenhuma das duas, o pedido não entra no backfill.
 */
function railOf(order: LegacyOrder): 'mercadopago' | 'pix_offline' | null {
  if (order.paymentRail === 'mercadopago' || order.paymentRail === 'pix_offline') {
    return order.paymentRail;
  }
  if (typeof order.gatewayPaymentId === 'string' && order.gatewayPaymentId) {
    return 'mercadopago';
  }
  if (typeof order.pixCode === 'string' && order.pixCode) return 'pix_offline';
  return null;
}

/** O trilho já garante que existe instrução de cobrança emitida. */
function statusOf(order: LegacyOrder): IntentStatus {
  if (order.refundStatus === 'refunded') return 'refunded';
  if (order.paymentStatus === 'approved') return 'paid';
  if (order.paymentStatus === 'rejected') return 'failed';
  if (order.paymentStatus === 'cancelled') return 'cancelled';
  return 'pending';
}

const migration: Migration = {
  id: '0014-payment-ledger',
  description:
    'Cria os índices do ledger financeiro e importa intents sintéticos dos pedidos com gateway/PIX.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const intents = db.collection('paymentintents');
    await intents.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true },
    );
    await intents.createIndex({ tenantId: 1, orderId: 1 });
    await intents.createIndex({ tenantId: 1, providerPaymentId: 1 });
    await intents.createIndex({ tenantId: 1, status: 1, createdAt: -1 });

    const transactions = db.collection('paymenttransactions');
    await transactions.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true },
    );
    await transactions.createIndex({ tenantId: 1, intentId: 1, createdAt: 1 });
    await transactions.createIndex({ tenantId: 1, orderId: 1, createdAt: 1 });

    const refunds = db.collection('refunds');
    await refunds.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true },
    );
    await refunds.createIndex({ tenantId: 1, orderId: 1, createdAt: 1 });
    await refunds.createIndex({ tenantId: 1, status: 1, createdAt: 1 });

    /*
     * Backfill conservador: cria a intenção que faltava e NADA além dela.
     * Nenhuma transaction ou refund é fabricada — os valores do agregado vêm
     * da projeção do pedido e ficam marcados com `legacyImported`, para que a
     * reconciliação saiba que não existe fato de provedor por trás deles.
     */
    const orders = db.collection<LegacyOrder>('orders');
    let imported = 0;
    let skipped = 0;

    for await (const order of orders.find({ origin: { $ne: 'pdv' } })) {
      const rail = railOf(order);
      if (!rail) {
        skipped += 1;
        continue;
      }
      const orderId = order._id.toString();
      const total = typeof order.total === 'number' ? order.total : 0;
      const providerPaymentId =
        typeof order.gatewayPaymentId === 'string' && order.gatewayPaymentId
          ? order.gatewayPaymentId
          : null;
      const status = statusOf(order);
      const paidAmount = status === 'paid' || status === 'refunded' ? total : 0;
      const refundedAmount =
        typeof order.refundedAmount === 'number'
          ? Math.min(order.refundedAmount, paidAmount)
          : 0;

      const result = await intents.updateOne(
        { tenantId: order.tenantId, idempotencyKey: `order:${orderId}` },
        {
          $setOnInsert: {
            contractVersion: 'payment-intent/v1',
            orderId,
            status,
            rail,
            providerPaymentId,
            amount: total,
            currency: 'BRL',
            paidAmount,
            refundedAmount:
              status === 'refunded' ? Math.max(refundedAmount, paidAmount) : refundedAmount,
            paidAt: paidAmount > 0 ? (order.createdAt ?? new Date()) : null,
            legacyImported: true,
            createdAt: order.createdAt ?? new Date(),
            updatedAt: new Date(),
          },
        },
        { upsert: true },
      );
      if (result.upsertedCount > 0) imported += 1;
    }

    log(
      `paymentintents: ${imported} intenção(ões) importada(s); ${skipped} pedido(s) sem trilho comprovável.`,
    );
  },
};

export default migration;
