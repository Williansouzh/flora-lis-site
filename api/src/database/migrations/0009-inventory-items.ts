import type { Types } from 'mongoose';
import type { Migration } from './types';

interface LegacyVariant {
  id?: unknown;
}

interface LegacyProduct {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  name?: unknown;
  variants?: LegacyVariant[];
}

function sourceKey(productId: Types.ObjectId): string {
  return `legacy-product:${String(productId)}`;
}

function inventoryCode(productId: Types.ObjectId): string {
  return `FG-${String(productId).toUpperCase()}`;
}

const migration: Migration = {
  id: '0009-inventory-items',
  description:
    'Cria InventoryItem e vínculos de variants sem alterar o saldo legado.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const items = db.collection('inventoryitems');
    const links = db.collection('variantinventorylinks');

    await items.createIndex(
      { tenantId: 1, code: 1 },
      { unique: true, name: 'tenantId_1_code_1' },
    );
    await items.createIndex(
      { tenantId: 1, sourceKey: 1 },
      {
        unique: true,
        name: 'tenantId_1_sourceKey_1',
        partialFilterExpression: { sourceKey: { $type: 'string' } },
      },
    );
    await items.createIndex({ tenantId: 1, type: 1, isActive: 1 });
    await links.createIndex(
      { tenantId: 1, variantId: 1 },
      { unique: true, name: 'tenantId_1_variantId_1' },
    );
    await links.createIndex({ tenantId: 1, inventoryItemId: 1, isActive: 1 });

    let createdItems = 0;
    let createdLinks = 0;
    const products = db.collection<LegacyProduct>('products');
    for await (const product of products.find({})) {
      const key = sourceKey(product._id);
      const now = new Date();
      const itemResult = await items.updateOne(
        { tenantId: product.tenantId, sourceKey: key },
        {
          $setOnInsert: {
            tenantId: product.tenantId,
            code: inventoryCode(product._id),
            name:
              typeof product.name === 'string' && product.name.trim()
                ? product.name.trim()
                : `Produto ${String(product._id)}`,
            type: 'finished_good',
            unit: 'unit',
            lotTracked: true,
            defaultShelfLifeDays: null,
            // Product ativo/inativo é estado editorial; Inventory é separado.
            isActive: true,
            sourceKey: key,
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true },
      );
      if (itemResult.upsertedCount) createdItems += 1;

      const item = await items.findOne(
        { tenantId: product.tenantId, sourceKey: key },
        { projection: { _id: 1 } },
      );
      if (!item) {
        throw new Error(`InventoryItem não criado para Product ${product._id}.`);
      }

      for (const variant of product.variants ?? []) {
        if (typeof variant.id !== 'string' || !variant.id) {
          throw new Error(
            `Product ${product._id} possui variant sem identidade; execute 0008 primeiro.`,
          );
        }
        const linkResult = await links.updateOne(
          { tenantId: product.tenantId, variantId: variant.id },
          {
            $setOnInsert: {
              tenantId: product.tenantId,
              productId: product._id,
              variantId: variant.id,
              inventoryItemId: item._id,
              // O vínculo é configuração estrutural, não espelho do catálogo.
              isActive: true,
              createdAt: now,
              updatedAt: now,
            },
          },
          { upsert: true },
        );
        if (linkResult.upsertedCount) createdLinks += 1;
      }
    }

    log(
      `${createdItems} InventoryItem(s) e ${createdLinks} vínculo(s) ` +
        'criados sem alterar Product.stock.',
    );
  },
};

export default migration;
