import type { Migration } from './types';

const migration: Migration = {
  id: '0013-state-transition-kernel',
  description:
    'Cria a trilha append-only e os índices idempotentes de transições.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');
    const transitions = db.collection('statetransitions');

    await transitions.createIndex(
      { tenantId: 1, aggregateType: 1, aggregateId: 1, idempotencyKey: 1 },
      { unique: true },
    );
    await transitions.createIndex({
      tenantId: 1,
      aggregateType: 1,
      aggregateId: 1,
      createdAt: 1,
    });
    log('statetransitions: índices de idempotência e histórico garantidos.');
  },
};

export default migration;
