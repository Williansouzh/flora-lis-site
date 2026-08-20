import type { Migration } from './types';

/**
 * Índices do consumo e da perda de produção.
 *
 * Os movimentos de `perda` que já existiam **não** são reescritos: eles não
 * têm job, causa nem custo, e inventar esses campos transformaria dado velho
 * em fato falso. Ficam como estão, distinguíveis por não terem
 * `inventoryItemId` de material.
 */
const migration: Migration = {
  id: '0026-material-consumption',
  description:
    'Cria índices de consumo e perda de produção; movimentos antigos ficam intocados.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const consumptions = db.collection('materialconsumptions');
    await consumptions.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true, name: 'tenantId_1_idempotencyKey_1' },
    );
    await consumptions.createIndex({ tenantId: 1, jobId: 1, createdAt: 1 });
    await consumptions.createIndex({
      tenantId: 1,
      inventoryItemId: 1,
      createdAt: -1,
    });

    const wastes = db.collection('wasterecords');
    await wastes.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true, name: 'tenantId_1_idempotencyKey_1' },
    );
    await wastes.createIndex({ tenantId: 1, reason: 1, createdAt: -1 });
    await wastes.createIndex({ tenantId: 1, jobId: 1, createdAt: 1 });

    const legacyLosses = await db
      .collection('stockmovements')
      .countDocuments({ type: 'perda', inventoryItemId: null });

    log(
      `materialconsumptions/wasterecords: índices garantidos; ${legacyLosses} perda(s) antiga(s) preservada(s) sem job nem causa.`,
    );
  },
};

export default migration;
