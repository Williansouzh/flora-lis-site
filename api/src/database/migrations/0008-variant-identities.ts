import { createHash } from 'node:crypto';
import type { Types } from 'mongoose';
import type { Migration } from './types';

type ObjectId = Types.ObjectId;

interface LegacyVariant {
  id?: unknown;
  sku?: unknown;
  label?: unknown;
  price?: unknown;
  isActive?: unknown;
  inventoryPolicy?: unknown;
  [key: string]: unknown;
}

interface ProductWithVariants {
  _id: ObjectId;
  variants?: LegacyVariant[];
}

function deterministicVariantId(productId: ObjectId, position: number): string {
  const digest = createHash('sha256')
    .update(`${String(productId)}:${position}`)
    .digest('hex')
    .slice(0, 24);
  return `var_${digest}`;
}

function normalizedVariant(
  productId: ObjectId,
  variant: LegacyVariant,
  position: number,
): LegacyVariant {
  const next: LegacyVariant = {
    ...variant,
    id:
      typeof variant.id === 'string' && variant.id.length > 0
        ? variant.id
        : deterministicVariantId(productId, position),
    isActive:
      typeof variant.isActive === 'boolean' ? variant.isActive : true,
    inventoryPolicy:
      variant.inventoryPolicy === 'shared_product'
        ? variant.inventoryPolicy
        : 'shared_product',
  };
  const sku = typeof variant.sku === 'string'
    ? variant.sku.trim().toUpperCase()
    : '';
  if (sku) next.sku = sku;
  else delete next.sku;
  return next;
}

const migration: Migration = {
  id: '0008-variant-identities',
  description:
    'Adiciona identidade, SKU e política estáveis às variantes de produto.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');
    const products = db.collection<ProductWithVariants>('products');

    let changedProducts = 0;
    const cursor = products.find({ 'variants.0': { $exists: true } });
    for await (const product of cursor) {
      const before = product.variants ?? [];
      const variants = before.map((variant, position) =>
        normalizedVariant(product._id, variant, position),
      );
      if (JSON.stringify(before) === JSON.stringify(variants)) continue;
      await products.updateOne(
        { _id: product._id },
        { $set: { variants } },
      );
      changedProducts += 1;
    }

    const duplicateIds = await products
      .aggregate([
        { $unwind: '$variants' },
        { $match: { 'variants.id': { $type: 'string' } } },
        {
          $group: {
            _id: { tenantId: '$tenantId', id: '$variants.id' },
            count: { $sum: 1 },
          },
        },
        { $match: { count: { $gt: 1 } } },
        { $limit: 1 },
      ])
      .next();
    if (duplicateIds) {
      throw new Error(
        `ID de variação duplicado no tenant: ${String(duplicateIds._id.id)}.`,
      );
    }

    const duplicateSkus = await products
      .aggregate([
        { $unwind: '$variants' },
        { $match: { 'variants.sku': { $type: 'string', $ne: '' } } },
        {
          $group: {
            _id: { tenantId: '$tenantId', sku: '$variants.sku' },
            count: { $sum: 1 },
          },
        },
        { $match: { count: { $gt: 1 } } },
        { $limit: 1 },
      ])
      .next();
    if (duplicateSkus) {
      throw new Error(
        `SKU de variação duplicado no tenant: ${String(duplicateSkus._id.sku)}.`,
      );
    }

    await products.createIndex(
      { tenantId: 1, 'variants.id': 1 },
      {
        unique: true,
        name: 'tenantId_1_variants_id_1',
        partialFilterExpression: { 'variants.id': { $type: 'string' } },
      },
    );
    await products.createIndex(
      { tenantId: 1, 'variants.sku': 1 },
      {
        unique: true,
        name: 'tenantId_1_variants_sku_1',
        partialFilterExpression: { 'variants.sku': { $type: 'string' } },
      },
    );

    log(`${changedProducts} produto(s) receberam identidade de variantes.`);
  },
};

export default migration;
