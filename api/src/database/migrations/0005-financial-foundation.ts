import type { Migration } from './types';

const migration: Migration = {
  id: '0005-financial-foundation',
  description: 'Cria a fundação do financeiro operacional.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');
    await db.collection('suppliers').createIndex({ tenantId: 1, name: 1 });
    await db.collection('suppliers').createIndex(
      { tenantId: 1, document: 1 },
      { unique: true, partialFilterExpression: { document: { $gt: '' } } },
    );
    await db.collection('financialcategories').createIndex(
      { tenantId: 1, systemKey: 1 },
      { unique: true, partialFilterExpression: { systemKey: { $gt: '' } } },
    );
    await db.collection('cashaccounts').createIndex(
      { tenantId: 1, systemKey: 1 },
      { unique: true, partialFilterExpression: { systemKey: { $gt: '' } } },
    );
    await db.collection('financialentries').createIndex(
      { tenantId: 1, direction: 1, status: 1, dueDate: 1 },
    );
    await db.collection('financialentries').createIndex(
      { tenantId: 1, 'origin.sourceKey': 1 },
      { unique: true },
    );
    await db.collection('financialsettlements').createIndex(
      { tenantId: 1, sourceKey: 1 },
      { unique: true },
    );
    await db.collection('financialsettlements').createIndex(
      { tenantId: 1, cashAccountId: 1, occurredAt: 1 },
    );
    await db.collection('purchaseorders').createIndex(
      { tenantId: 1, number: 1 },
      { unique: true },
    );
    log('Coleções e índices financeiros criados sem backfill de pedidos antigos.');
  },
};
export default migration;
