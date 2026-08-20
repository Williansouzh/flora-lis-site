import type { Migration } from './types';

/**
 * Índices da fila de montagem e a flag por loja.
 *
 * **Nenhum job retroativo**: pedido antigo já foi montado (ou não), e criar
 * trabalho de bancada para o passado encheria a fila de tarefas que ninguém
 * vai executar. A loja passa a ter fila quando ligar o painel.
 */
const migration: Migration = {
  id: '0025-assembly-jobs',
  description:
    'Cria índices da fila de montagem e desliga a fila em todas as lojas.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const jobs = db.collection('assemblyjobs');
    await jobs.createIndex(
      { tenantId: 1, orderId: 1, orderItemIndex: 1 },
      { unique: true, name: 'tenantId_1_orderId_1_orderItemIndex_1' },
    );
    await jobs.createIndex({ tenantId: 1, state: 1, dueDate: 1 });

    const allocations = db.collection('materialallocations');
    await allocations.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true, name: 'tenantId_1_idempotencyKey_1' },
    );
    await allocations.createIndex({ tenantId: 1, jobId: 1, state: 1 });

    const settings = db.collection('settings');
    const result = await settings.updateMany(
      { assemblyQueueEnabled: { $exists: false } },
      { $set: { assemblyQueueEnabled: false } },
    );

    log(
      `assemblyjobs: índices garantidos; ${result.modifiedCount} loja(s) com a fila de montagem desligada. Nenhum job retroativo.`,
    );
  },
};

export default migration;
