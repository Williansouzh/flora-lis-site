import { randomBytes } from 'node:crypto';
import type { Migration } from './types';

const migration: Migration = {
  id: '0004-competitive-foundation',
  description: 'SKU/barcode, indicações, CRM, integrações, assinaturas e propostas.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');
    const products = db.collection('products');
    await products.updateMany({}, [
      { $set: {
        sku: { $ifNull: ['$sku', ''] },
        barcode: { $ifNull: ['$barcode', ''] },
      } },
    ]);
    await products.createIndex(
      { tenantId: 1, sku: 1 },
      { unique: true, name: 'tenantId_1_sku_1', partialFilterExpression: { sku: { $gt: '' } } },
    );
    await products.createIndex(
      { tenantId: 1, barcode: 1 },
      { unique: true, name: 'tenantId_1_barcode_1', partialFilterExpression: { barcode: { $gt: '' } } },
    );
    const tenants = db.collection('tenants');
    const missing = await tenants.find({
      $or: [{ referralCode: { $exists: false } }, { referralCode: '' }],
    }).project({ _id: 1 }).toArray();
    for (const tenant of missing) {
      await tenants.updateOne(
        { _id: tenant._id },
        { $set: {
          referralCode: `FLORA-${randomBytes(6).toString('hex').toUpperCase()}`,
          referredByTenantId: null,
        } },
      );
    }
    await tenants.createIndex(
      { referralCode: 1 },
      { unique: true, name: 'referralCode_1', partialFilterExpression: { referralCode: { $gt: '' } } },
    );
    await db.collection('customerreminders').createIndex({ tenantId: 1, nextDate: 1, active: 1 });
    await db.collection('integrationconfigs').createIndex({ tenantId: 1 }, { unique: true });
    await db.collection('flowersubscriptionplans').createIndex({ tenantId: 1, active: 1 });
    await db.collection('flowersubscriptions').createIndex({ tenantId: 1, status: 1 });
    await db.collection('eventproposals').createIndex({ tenantId: 1, status: 1, eventDate: 1 });
    log('Fundação competitiva inicializada.');
  },
};
export default migration;
