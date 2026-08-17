import type { Types } from 'mongoose';
import type { Migration } from './types';

const CATEGORY_NAMES: Record<string, string> = {
  romance: 'Romance',
  buques: 'Buquês',
  eventos: 'Eventos',
  presentes: 'Presentes',
  cartoes: 'Cartões',
};

interface LegacyProduct {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  category?: unknown;
}

const migration: Migration = {
  id: '0011-category-collections',
  description:
    'Cria taxonomia e coleções, vinculando Product.category sem removê-lo.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const categories = db.collection('categories');
    const collections = db.collection('collections');
    const memberships = db.collection('collectionproducts');
    const products = db.collection<LegacyProduct>('products');

    await categories.createIndex(
      { tenantId: 1, slug: 1 },
      { unique: true, name: 'tenantId_1_slug_1' },
    );
    await categories.createIndex(
      { tenantId: 1, sourceKey: 1 },
      {
        unique: true,
        name: 'tenantId_1_sourceKey_1',
        partialFilterExpression: { sourceKey: { $type: 'string' } },
      },
    );
    await categories.createIndex({ tenantId: 1, isActive: 1, name: 1 });
    await collections.createIndex(
      { tenantId: 1, slug: 1 },
      { unique: true, name: 'tenantId_1_slug_1' },
    );
    await collections.createIndex({
      tenantId: 1,
      isActive: 1,
      startsAt: 1,
      endsAt: 1,
    });
    await memberships.createIndex(
      { tenantId: 1, collectionId: 1, productId: 1 },
      {
        unique: true,
        name: 'tenantId_1_collectionId_1_productId_1',
      },
    );
    await memberships.createIndex({
      tenantId: 1,
      collectionId: 1,
      position: 1,
      _id: 1,
    });
    await products.createIndex({ tenantId: 1, categoryIds: 1, isActive: 1 });

    let createdCategories = 0;
    let linkedProducts = 0;
    for await (const product of products.find({})) {
      if (
        typeof product.category !== 'string' ||
        !CATEGORY_NAMES[product.category]
      ) {
        continue;
      }
      const sourceKey = `legacy-category:${product.category}`;
      const now = new Date();
      const result = await categories.updateOne(
        { tenantId: product.tenantId, sourceKey },
        {
          $setOnInsert: {
            tenantId: product.tenantId,
            name: CATEGORY_NAMES[product.category],
            slug: product.category,
            description: '',
            isActive: true,
            sourceKey,
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true },
      );
      createdCategories += result.upsertedCount;
      const category = await categories.findOne(
        { tenantId: product.tenantId, sourceKey },
        { projection: { _id: 1 } },
      );
      if (!category) throw new Error('Categoria legada não foi criada.');
      const linked = await products.updateOne(
        { _id: product._id, categoryIds: { $ne: category._id } },
        { $addToSet: { categoryIds: category._id } },
      );
      linkedProducts += linked.modifiedCount;
    }

    log(
      `${createdCategories} categoria(s) criada(s) e ${linkedProducts} ` +
        'Product(s) vinculados; Product.category foi preservado.',
    );
  },
};

export default migration;
