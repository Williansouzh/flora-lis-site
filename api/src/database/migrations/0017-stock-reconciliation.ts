import type { Migration } from './types';

/**
 * Índices e retenção da conferência de estoque. Nenhum dado é criado ou
 * corrigido: o primeiro run é quem estabelece a baseline de divergências.
 */
const migration: Migration = {
  id: '0017-stock-reconciliation',
  description:
    'Cria índices e TTL das conferências de estoque e das diferenças registradas.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const runs = db.collection('stockreconciliationruns');
    await runs.createIndex({ tenantId: 1, createdAt: -1 });
    await runs.createIndex({ tenantId: 1, state: 1, leaseUntil: 1 });
    await runs.createIndex(
      { finishedAt: 1 },
      {
        expireAfterSeconds: 90 * 24 * 60 * 60,
        partialFilterExpression: { finishedAt: { $type: 'date' } },
      },
    );

    const discrepancies = db.collection('stockdiscrepancies');
    await discrepancies.createIndex({ tenantId: 1, runId: 1, createdAt: 1 });
    await discrepancies.createIndex({
      tenantId: 1,
      inventoryItemId: 1,
      createdAt: -1,
    });
    await discrepancies.createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: 90 * 24 * 60 * 60 },
    );

    log(
      'stockreconciliationruns/stockdiscrepancies: índices e retenção de 90 dias garantidos.',
    );
  },
};

export default migration;
