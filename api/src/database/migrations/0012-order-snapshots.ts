import { Types } from 'mongoose';
import type { Migration } from './types';

interface LegacyOrderItem {
  productId?: unknown;
  variantLabel?: unknown;
  variantId?: unknown;
  sku?: unknown;
  [key: string]: unknown;
}

interface LegacyOrder {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  items?: LegacyOrderItem[];
  snapshotVersion?: unknown;
}

interface LegacyProduct {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  sku?: unknown;
  variants?: Array<{ id?: unknown; label?: unknown; sku?: unknown }>;
}

const migration: Migration = {
  id: '0012-order-snapshots',
  description:
    'Marca pedidos legados e vincula variants somente quando product+label é inequívoco.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');
    const orders = db.collection<LegacyOrder>('orders');
    const products = db.collection<LegacyProduct>('products');
    let marked = 0;
    let linked = 0;

    for await (const order of orders.find({})) {
      const needsLegacy = order.snapshotVersion !== 'legacy' &&
        order.snapshotVersion !== 'order-snapshot/v1';
      let changed = needsLegacy;
      const items = (order.items ?? []).map((item) => ({ ...item }));
      for (const item of items) {
        if (typeof item.variantId === 'string' ||
          typeof item.variantLabel !== 'string' ||
          typeof item.productId !== 'string') continue;
        let productId: Types.ObjectId;
        try {
          productId = new Types.ObjectId(item.productId);
        } catch {
          continue;
        }
        const product = await products.findOne({
          _id: productId,
          tenantId: order.tenantId,
        });
        const candidates = (product?.variants ?? []).filter(
          (variant) => variant.label === item.variantLabel &&
            typeof variant.id === 'string',
        );
        if (candidates.length !== 1) continue;
        item.variantId = candidates[0].id;
        const sku = candidates[0].sku ?? product?.sku;
        if (typeof sku === 'string' && sku) item.sku = sku;
        linked += 1;
        changed = true;
      }
      if (!changed) continue;
      const update: Record<string, unknown> = { items };
      if (needsLegacy) {
        update.snapshotVersion = 'legacy';
        marked += 1;
      }
      await orders.updateOne({ _id: order._id }, { $set: update });
    }
    log(`${marked} pedido(s) marcados como legacy; ${linked} variant(s) vinculadas.`);
  },
};

export default migration;
